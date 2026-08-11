// Graph app-only (client credentials). SOLO se usa en el refresh programado de los lunes,
// porque en ese momento no hay sesión de navegador ni token delegado.
// Es opcional: si no está configurado, el refresh programado corre sin Microsoft
// y la app lo reporta como PARTIAL SYNC hasta que Francisco pulse Actualizar.

const GRAPH = 'https://graph.microsoft.com/v1.0';

export function isConfigured() {
  return !!(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET &&
            process.env.MICROSOFT_TENANT_ID && process.env.MICROSOFT_USER_ID);
}

export async function getAppToken() {
  const tenant = process.env.MICROSOFT_TENANT_ID;
  const body = new URLSearchParams({
    client_id: process.env.MICROSOFT_CLIENT_ID,
    client_secret: process.env.MICROSOFT_CLIENT_SECRET,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials'
  });
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Entra ${res.status}: ${data.error_description || data.error}`);
  return data.access_token;
}

async function g(path, token) {
  const res = await fetch(`${GRAPH}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Prefer: 'outlook.timezone="America/Bogota"' }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Graph ${res.status}: ${data?.error?.message || 'error'}`);
  return data;
}

const SELECT = 'id,subject,bodyPreview,receivedDateTime,sentDateTime,from,toRecipients,ccRecipients,conversationId,isRead,flag,importance,webLink';

export async function fetchAppSources({ days = 30 } = {}) {
  const uid = process.env.MICROSOFT_USER_ID;
  const token = await getAppToken();
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const ahead = new Date(Date.now() + days * 86400000).toISOString();

  const [inbox, sent, flagged, events] = await Promise.all([
    g(`/users/${uid}/mailFolders/inbox/messages?$select=${SELECT}&$filter=receivedDateTime ge ${since}&$top=50`, token),
    g(`/users/${uid}/mailFolders/sentitems/messages?$select=${SELECT}&$filter=sentDateTime ge ${since}&$top=50`, token),
    g(`/users/${uid}/messages?$select=${SELECT}&$filter=flag/flagStatus eq 'flagged'&$top=50`, token),
    g(`/users/${uid}/calendarView?startDateTime=${since}&endDateTime=${ahead}&$top=100`, token)
  ]);

  return {
    me: { displayName: 'Francisco', mail: uid },
    mail: { inbox: inbox.value || [], sent: sent.value || [] },
    flagged: flagged.value || [],
    events: events.value || [],
    teams: [] // los mensajes de Teams app-only exigen consentimiento adicional (Protected APIs)
  };
}
