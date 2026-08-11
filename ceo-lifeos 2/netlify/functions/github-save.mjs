import { json, fail, readBody } from './lib/http.mjs';
import { putMany, isDataPath, isConfigured } from './lib/github.mjs';
import { maybeRedact, isEnabled as redactEnabled } from './lib/redact.mjs';

export default async (req) => {
  if (req.method !== 'POST') return fail('Usa POST', 405);
  if (!isConfigured()) return fail('GitHub no está configurado.', 503);

  const { files, message } = await readBody(req);
  if (!Array.isArray(files) || !files.length) return fail('Nada que guardar', 400);

  const invalid = files.filter(f => !isDataPath(f.path)).map(f => f.path);
  if (invalid.length) return fail(`Rutas no permitidas: ${invalid.join(', ')}. Solo se escribe bajo data/.`, 403);
  if (files.length > 8) return fail('Demasiados archivos en un solo commit', 400);

  try {
    const safe = files.map(f => ({ path: f.path, content: maybeRedact(f.content) }));
    const results = await putMany(safe, message || `lifeos: manual refresh ${new Date().toISOString()}`);
    return json({ saved: results.map(r => r.path), redacted: redactEnabled() });
  } catch (e) {
    return fail(e.message, 502);
  }
};

export const config = { path: '/api/github-save' };
