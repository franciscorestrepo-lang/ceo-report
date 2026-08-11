export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}

export function fail(message, status = 500, extra = {}) {
  return json({ error: message, ...extra }, status);
}

export function requireEnv(names) {
  const missing = names.filter(n => !process.env[n]);
  if (missing.length) throw new Error(`Faltan variables de entorno: ${missing.join(', ')}`);
}

export async function readBody(req) {
  try { return await req.json(); } catch { return {}; }
}
