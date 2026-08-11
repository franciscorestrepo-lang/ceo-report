// Lectura del estado a través de función.
// Hoy el repo es PÚBLICO, así que el navegador lee /data/current.json directo y esta función
// es solo respaldo. Si algún día el repo pasa a privado, basta con DATA_VISIBILITY=private:
// el frontend ya sabe caer aquí y esta función lee con el GITHUB_TOKEN del servidor.

import { json, fail } from './lib/http.mjs';

const API = 'https://api.github.com';

export default async (req) => {
  const url = new URL(req.url);
  const file = url.searchParams.get('file') || 'current.json';

  if (!/^[A-Za-z0-9._\-/]+\.json$/.test(file) || file.includes('..')) {
    return fail('Ruta inválida', 400);
  }

  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO } = process.env;
  const branch = process.env.GITHUB_BRANCH || 'main';
  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO) return fail('GitHub no está configurado', 503);

  try {
    const res = await fetch(`${API}/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/data/${file}?ref=${branch}`, {
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: 'application/vnd.github.raw+json',
        'User-Agent': 'ceo-lifeos'
      }
    });
    if (res.status === 404) return fail('No existe todavía', 404);
    const text = await res.text();
    if (!res.ok) return fail(`GitHub ${res.status}: ${text.slice(0, 200)}`, 502);
    return json(JSON.parse(text));
  } catch (e) {
    return fail(e.message, 502);
  }
};

export const config = { path: '/api/data' };
