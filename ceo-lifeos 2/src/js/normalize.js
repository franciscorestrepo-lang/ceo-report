// Normaliza Outlook Mail / Calendar / Teams / Read AI a un formato único.
// Puro: sin dependencias del navegador (lo reutilizan las Netlify Functions).

function txt(s, n = 900) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, n); }
function addr(x) { return x?.emailAddress?.address || x?.address || ''; }
function nameOf(x) { return x?.emailAddress?.name || x?.name || addr(x); }

export function normalizeEmails(list = [], dir = 'in') {
  return list.map(m => ({
    id: m.id,
    source: 'email',
    direction: dir,
    subject: txt(m.subject, 220),
    from: addr(m.from),
    fromName: nameOf(m.from),
    to: (m.toRecipients || []).map(addr).filter(Boolean).slice(0, 8),
    cc: (m.ccRecipients || []).map(addr).filter(Boolean).slice(0, 8),
    date: m.receivedDateTime || m.sentDateTime,
    preview: txt(m.bodyPreview, 700),
    isRead: !!m.isRead,
    flagged: m.flag?.flagStatus === 'flagged',
    importance: m.importance || 'normal',
    conversationId: m.conversationId,
    url: m.webLink || ''
  }));
}

export function normalizeEvents(list = []) {
  const now = Date.now();
  return list
    .filter(e => !e.isCancelled)
    .map(e => {
      const start = e.start?.dateTime ? new Date(e.start.dateTime + (e.start.timeZone === 'UTC' ? 'Z' : '')) : null;
      const end = e.end?.dateTime ? new Date(e.end.dateTime + (e.end.timeZone === 'UTC' ? 'Z' : '')) : null;
      const hours = start && end ? Math.max(0, (end - start) / 36e5) : 0;
      return {
        id: e.id,
        source: 'calendar',
        subject: txt(e.subject, 220),
        start: start ? start.toISOString() : null,
        end: end ? end.toISOString() : null,
        hours: Number(hours.toFixed(2)),
        isAllDay: !!e.isAllDay,
        organizer: addr(e.organizer),
        attendees: (e.attendees || []).map(addr).filter(Boolean).slice(0, 12),
        attendeeCount: (e.attendees || []).length,
        categories: e.categories || [],
        online: !!e.onlineMeeting,
        isPast: start ? start.getTime() < now : false,
        preview: txt(e.bodyPreview, 300),
        url: e.webLink || ''
      };
    });
}

export function normalizeTeams(list = []) {
  return list.map(m => ({
    id: m.id,
    source: 'teams',
    channel: txt(m.channel, 120),
    from: txt(m.from, 80),
    date: m.date,
    text: txt(m.text, 900),
    url: m.webUrl || ''
  }));
}

export function normalizeRead(list = []) {
  return list.map(r => ({
    id: r.id || r.session_id || r.meeting_id,
    source: 'read',
    title: txt(r.title || r.meeting_title, 200),
    date: r.start_time || r.date || r.meeting_date,
    summary: txt(r.summary?.text || r.summary, 1200),
    action_items: (r.action_items || []).map(a => txt(a.text || a, 240)).slice(0, 25),
    key_questions: (r.key_questions || []).map(a => txt(a.text || a, 240)).slice(0, 15),
    topics: (r.topics || []).map(t => txt(t.text || t, 120)).slice(0, 15),
    participants: (r.participants || []).map(p => txt(p.name || p.email || p, 80)).slice(0, 20),
    url: r.report_url || r.url || ''
  }));
}

/** Arma el bundle que recibe el modelo. */
export function buildBundle({ me, mail, flagged, events, teams, read, errors = {} }) {
  const inbox = normalizeEmails(mail?.inbox || [], 'in');
  const sent = normalizeEmails(mail?.sent || [], 'out');
  const flaggedN = normalizeEmails(flagged || [], 'flagged').map(x => ({ ...x, flagged: true }));
  const ev = normalizeEvents(events || []);
  const tm = normalizeTeams(teams || []);
  const rd = normalizeRead(read || []);

  return {
    meta: {
      generated_at: new Date().toISOString(),
      timezone: 'America/Bogota',
      me: { name: me?.displayName || '', email: me?.mail || me?.userPrincipalName || '' }
    },
    counts: {
      emails_in: inbox.length,
      emails_out: sent.length,
      flagged: flaggedN.length,
      events: ev.length,
      teams_messages: tm.length,
      read_meetings: rd.length
    },
    source_health: {
      mail: errors.mail ? { status: 'ERROR', detail: errors.mail } : { status: 'OK', items: inbox.length + sent.length },
      flagged: errors.flagged ? { status: 'ERROR', detail: errors.flagged } : { status: 'OK', items: flaggedN.length },
      calendar: errors.calendar ? { status: 'ERROR', detail: errors.calendar } : { status: 'OK', items: ev.length },
      teams: errors.teams ? { status: 'ERROR', detail: errors.teams } : { status: 'OK', items: tm.length },
      read_ai: errors.read ? { status: 'ERROR', detail: errors.read } : { status: 'OK', items: rd.length }
    },
    emails: { inbox, sent, flagged: flaggedN },
    events: ev,
    teams: tm,
    read: rd
  };
}

/** Recorta el bundle para no reventar la ventana de contexto del modelo. */
export function trimBundle(bundle, { maxEmails = 90, maxSent = 40, maxEvents = 80, maxTeams = 80, maxRead = 30 } = {}) {
  const b = JSON.parse(JSON.stringify(bundle));
  b.emails.flagged = b.emails.flagged.slice(0, 60);                    // banderas primero, nunca se recortan agresivo
  b.emails.inbox = b.emails.inbox.slice(0, maxEmails);
  b.emails.sent = b.emails.sent.slice(0, maxSent);
  b.events = b.events.slice(0, maxEvents);
  b.teams = b.teams.slice(0, maxTeams);
  b.read = b.read.slice(0, maxRead);
  return b;
}
