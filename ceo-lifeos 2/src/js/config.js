// Configuración pública. Los secretos NUNCA llegan aquí:
// solo client id / tenant id de Entra y flags de operación.

export const API = '/api';

export const GRAPH_SCOPES = [
  'User.Read',
  'Mail.Read',
  'Mail.ReadWrite',
  'Mail.Send',
  'Calendars.Read',
  'Calendars.ReadWrite',
  'Chat.Read',
  'ChannelMessage.Read.All',
  'Team.ReadBasic.All',
  'Channel.ReadBasic.All'
];

export const COMPANIES = ['ALLUP', 'TEKY', 'SPORTS_CROWD', 'PERSONAL'];

export const LIMITS = {
  criticalOutcomes: 5,
  decisions: 5,
  myActions: 7,
  maxCapacityUse: 0.7,   // 70% máximo comprometido
  bufferTarget: 0.3      // 30% de buffer ejecutivo
};

export const WINDOWS = {
  mailDays: 30,
  calendarPastDays: 30,
  calendarFutureDays: 30,
  teamsDays: 30,
  readDays: 30
};

let cached = null;

export async function loadRuntimeConfig() {
  if (cached) return cached;
  try {
    const r = await fetch(`${API}/config`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`config ${r.status}`);
    cached = await r.json();
  } catch (e) {
    console.warn('No se pudo leer /api/config', e);
    cached = { microsoftClientId: '', microsoftTenantId: 'common', aiProvider: 'unknown', readAiConfigured: false, githubConfigured: false };
  }
  return cached;
}
