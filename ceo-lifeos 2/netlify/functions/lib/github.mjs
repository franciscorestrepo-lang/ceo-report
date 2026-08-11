// Escritura en GitHub vía Contents API. Solo rutas data/**: el código nunca se toca automáticamente.

const API = 'https://api.github.com';

function cfg() {
  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO } = process.env;
  const branch = process.env.GITHUB_BRANCH || 'main';
  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO) {
    throw new Error('GitHub no está configurado (GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO).');
  }
  return { token: GITHUB_TOKEN, owner: GITHUB_OWNER, repo: GITHUB_REPO, branch };
}

export function isDataPath(path) {
  return /^data\/[A-Za-z0-9._\-/]+\.json$/.test(path) && !path.includes('..');
}

async function gh(path, { token }, opts = {}) {
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'ceo-lifeos',
      ...(opts.headers || {})
    }
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${data?.message || text}`);
  return data;
}

async function getSha(c, path) {
  try {
    const data = await gh(`/repos/${c.owner}/${c.repo}/contents/${encodeURI(path)}?ref=${c.branch}`, c);
    return data?.sha || null;
  } catch (e) {
    if (String(e.message).includes('404')) return null;
    throw e;
  }
}

/** Escribe (crea o actualiza) un archivo JSON. */
export async function putJson(path, content, message) {
  const c = cfg();
  if (!isDataPath(path)) throw new Error(`Ruta no permitida: ${path}`);
  const sha = await getSha(c, path);
  const body = {
    message,
    content: Buffer.from(JSON.stringify(content, null, 2), 'utf8').toString('base64'),
    branch: c.branch,
    ...(sha ? { sha } : {})
  };
  return gh(`/repos/${c.owner}/${c.repo}/contents/${encodeURI(path)}`, c, {
    method: 'PUT',
    body: JSON.stringify(body)
  });
}

export async function putMany(files, message) {
  const results = [];
  for (const f of files) {
    results.push({ path: f.path, result: await putJson(f.path, f.content, message) });
  }
  return results;
}

export function isConfigured() {
  return !!(process.env.GITHUB_TOKEN && process.env.GITHUB_OWNER && process.env.GITHUB_REPO);
}
