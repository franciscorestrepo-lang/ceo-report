// Cliente Microsoft Graph (v1.0) con paginación acotada y tolerancia a fallos por fuente.

import { WINDOWS } from './config.js';

const GRAPH = 'https://graph.microsoft.com/v1.0';

function iso(d) { return new Date(d).toISOString(); }
export function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return d; }
export function daysAhead(n) { const d = new Date(); d.setDate(d.getDate() + n); return d; }

async function gfetch(url, token, opts = {}) {
  const res = await fetch(url.startsWith('http') ? url : `${GRAPH}${url}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'outlook.timezone="America/Bogota"',
      ...(opts.headers || {})
    }
  });
  if (res.status === 204) return null;
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* respuesta no JSON */ }
  if (!res.ok) {
    const msg = json?.error?.message || text || res.statusText;
    const err = new Error(`Graph ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/** Recorre @odata.nextLink hasta maxPages. */
async function pagedList(url, token, maxPages = 3) {
  const out = [];
  let next = url;
  let page = 0;
  while (next && page < maxPages) {
    const data = await gfetch(next, token);
    if (data?.value) out.push(...data.value);
    next = data?.['@odata.nextLink'] || null;
    page++;
  }
  return out;
}

const MAIL_SELECT = 'id,subject,bodyPreview,receivedDateTime,sentDateTime,from,toRecipients,ccRecipients,conversationId,isRead,flag,importance,webLink,hasAttachments';

export async function getMail(token, { days = WINDOWS.mailDays } = {}) {
  const since = iso(daysAgo(days));
  const [inbox, sent] = await Promise.all([
    pagedList(`${GRAPH}/me/mailFolders/inbox/messages?$select=${MAIL_SELECT}&$filter=receivedDateTime ge ${since}&$orderby=receivedDateTime desc&$top=50`, token, 3),
    pagedList(`${GRAPH}/me/mailFolders/sentitems/messages?$select=${MAIL_SELECT}&$filter=sentDateTime ge ${since}&$orderby=sentDateTime desc&$top=50`, token, 2)
  ]);
  return { inbox, sent };
}

/** Correos con bandera de TODA la casilla, sin límite de fecha. Prioridad superior. */
export async function getFlagged(token) {
  return pagedList(
    `${GRAPH}/me/messages?$select=${MAIL_SELECT}&$filter=flag/flagStatus eq 'flagged'&$orderby=receivedDateTime desc&$top=50`,
    token, 3
  );
}

/** Cuerpo completo de una conversación (para no decidir solo con subject/snippet). */
export async function getConversation(token, conversationId, take = 8) {
  if (!conversationId) return [];
  const data = await gfetch(
    `/me/messages?$filter=conversationId eq '${conversationId}'&$select=id,subject,from,receivedDateTime,body&$top=${take}`,
    token
  );
  return (data?.value || []).map(m => ({
    id: m.id,
    subject: m.subject,
    from: m.from?.emailAddress?.address || '',
    date: m.receivedDateTime,
    text: stripHtml(m.body?.content || '').slice(0, 4000)
  }));
}

export function stripHtml(html) {
  return String(html).replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getEvents(token, { pastDays = WINDOWS.calendarPastDays, futureDays = WINDOWS.calendarFutureDays } = {}) {
  const url = `${GRAPH}/me/calendarView?startDateTime=${iso(daysAgo(pastDays))}&endDateTime=${iso(daysAhead(futureDays))}` +
    `&$select=id,subject,start,end,isAllDay,organizer,attendees,location,categories,showAs,isCancelled,onlineMeeting,webLink,bodyPreview` +
    `&$orderby=start/dateTime&$top=100`;
  return pagedList(url, token, 3);
}

/** Teams: chats recientes + canales de equipos. Acotado para no saturar la cuota. */
export async function getTeams(token, { days = WINDOWS.teamsDays, maxChats = 15, msgsPerChat = 15 } = {}) {
  const since = new Date(daysAgo(days)).getTime();
  const out = [];
  const chats = await pagedList(`${GRAPH}/me/chats?$select=id,topic,chatType,lastUpdatedDateTime&$orderby=lastUpdatedDateTime desc&$top=${maxChats}`, token, 1);
  for (const chat of chats.slice(0, maxChats)) {
    try {
      const msgs = await pagedList(`${GRAPH}/me/chats/${chat.id}/messages?$top=${msgsPerChat}`, token, 1);
      for (const m of msgs) {
        if (new Date(m.createdDateTime).getTime() < since) continue;
        if (m.messageType && m.messageType !== 'message') continue;
        const text = stripHtml(m.body?.content || '');
        if (!text) continue;
        out.push({
          id: m.id,
          channel: chat.topic || chat.chatType || 'chat',
          from: m.from?.user?.displayName || 'desconocido',
          date: m.createdDateTime,
          text: text.slice(0, 1500),
          webUrl: m.webUrl || ''
        });
      }
    } catch (e) { console.warn('chat omitido', chat.id, e.message); }
  }
  return out;
}

// ---------- escrituras (requieren aprobación explícita en la UI) ----------

/** Verifica choques antes de crear un bloque. */
export async function hasConflict(token, startISO, endISO) {
  const data = await gfetch(
    `/me/calendarView?startDateTime=${startISO}&endDateTime=${endISO}&$select=id,subject,showAs,isCancelled&$top=20`,
    token
  );
  return (data?.value || []).some(e => !e.isCancelled && e.showAs !== 'free');
}

export async function createEvent(token, ev) {
  return gfetch('/me/events', token, {
    method: 'POST',
    body: JSON.stringify({
      subject: ev.subject,
      body: { contentType: 'text', content: ev.body || '' },
      start: { dateTime: ev.start, timeZone: ev.timeZone || 'America/Bogota' },
      end: { dateTime: ev.end, timeZone: ev.timeZone || 'America/Bogota' },
      categories: ev.categories || [],
      showAs: ev.showAs || 'busy',
      isReminderOn: true,
      reminderMinutesBeforeStart: 10
    })
  });
}

export async function createDraft(token, msg) {
  return gfetch('/me/messages', token, {
    method: 'POST',
    body: JSON.stringify({
      subject: msg.subject,
      body: { contentType: 'text', content: msg.body },
      toRecipients: toRec(msg.to),
      ccRecipients: toRec(msg.cc)
    })
  });
}

export async function sendDraft(token, draftId) {
  await gfetch(`/me/messages/${draftId}/send`, token, { method: 'POST' });
  return true;
}

/** Marca una bandera como resuelta en Outlook. */
export async function completeFlag(token, messageId) {
  return gfetch(`/me/messages/${messageId}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ flag: { flagStatus: 'complete' } })
  });
}

export async function getMe(token) {
  return gfetch('/me?$select=displayName,mail,userPrincipalName,jobTitle', token);
}

function toRec(list) {
  if (!list) return [];
  const arr = Array.isArray(list) ? list : String(list).split(/[;,]/);
  return arr.map(s => String(s).trim()).filter(Boolean).map(address => ({ emailAddress: { address } }));
}
