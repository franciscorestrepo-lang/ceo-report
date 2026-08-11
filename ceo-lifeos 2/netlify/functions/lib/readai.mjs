// Read AI. El endpoint es configurable por variable de entorno porque su API
// ha cambiado de ruta entre versiones: si tu tenant expone otra, cámbiala sin tocar código.

const BASE = () => process.env.READ_AI_BASE_URL || 'https://api.read.ai';
const PATH = () => process.env.READ_AI_MEETINGS_PATH || '/v1/meetings';

export function isConfigured() {
  return !!process.env.READ_AI_API_KEY;
}

export async function getMeetings({ days = 30 } = {}) {
  if (!isConfigured()) throw new Error('Falta READ_AI_API_KEY');
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const url = `${BASE()}${PATH()}?start_time=${encodeURIComponent(since)}&limit=50`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${process.env.READ_AI_API_KEY}`,
      Accept: 'application/json'
    }
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Read AI ${res.status}: ${text.slice(0, 300)}`);

  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Read AI devolvió una respuesta no JSON'); }

  const list = Array.isArray(data) ? data
    : data.meetings || data.data || data.results || data.items || [];

  return list.map(mapMeeting).filter(m => m.id);
}

function mapMeeting(m) {
  const summary = m.summary?.text || m.summary || m.session_summary || '';
  return {
    id: m.id || m.session_id || m.meeting_id || m.uuid || '',
    title: m.title || m.meeting_title || m.topic || 'Reunión',
    date: m.start_time || m.meeting_date || m.created_at || m.date || null,
    summary,
    action_items: normList(m.action_items || m.actionItems || m.tasks),
    key_questions: normList(m.key_questions || m.keyQuestions || m.questions),
    topics: normList(m.topics),
    participants: normList(m.participants || m.attendees).map(p => p),
    report_url: m.report_url || m.reportUrl || m.url || ''
  };
}

function normList(v) {
  if (!v) return [];
  const arr = Array.isArray(v) ? v : [v];
  return arr.map(x => {
    if (typeof x === 'string') return x;
    return x.text || x.name || x.title || x.email || x.description || '';
  }).filter(Boolean);
}
