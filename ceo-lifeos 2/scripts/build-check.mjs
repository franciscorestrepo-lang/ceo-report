// Verificación previa al deploy: sintaxis de todos los módulos, grafo de imports y datos.
// Se ejecuta como comando de build en Netlify: si algo no compila, no se despliega.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['node_modules', '.git', '.netlify', 'icons', 'data']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(root);
const scripts = files.filter(f => ['.js', '.mjs'].includes(extname(f)));
const jsons = files.filter(f => extname(f) === '.json');

let errors = 0;

console.log(`Revisando ${scripts.length} módulos…`);
for (const f of scripts) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (e) {
    console.error(`  ✕ sintaxis: ${f.replace(root, '')}\n${e.stderr?.toString().split('\n').slice(0, 4).join('\n')}`);
    errors++;
  }
}

console.log(`Revisando ${jsons.length} archivos JSON…`);
for (const f of jsons) {
  try { JSON.parse(readFileSync(f, 'utf8')); }
  catch (e) { console.error(`  ✕ JSON inválido: ${f.replace(root, '')} — ${e.message}`); errors++; }
}

console.log('Resolviendo el grafo de imports de los módulos puros…');
const pure = [
  '../src/js/schema.js', '../src/js/dedupe.js', '../src/js/capacity.js',
  '../src/js/evolution.js', '../src/js/normalize.js', '../src/js/store.js',
  '../src/js/config.js', '../src/js/auth.js', '../src/js/graph.js', '../src/js/sync.js',
  '../src/js/ui/components.js', '../src/js/ui/render.js', '../src/js/ui/approvals.js',
  '../netlify/functions/lib/providers.mjs', '../netlify/functions/lib/prompt.mjs',
  '../netlify/functions/lib/github.mjs', '../netlify/functions/lib/readai.mjs',
  '../netlify/functions/lib/graph-app.mjs', '../netlify/functions/lib/http.mjs',
  '../netlify/functions/lib/redact.mjs', '../netlify/functions/data.mjs',
  '../netlify/functions/analyze.mjs', '../netlify/functions/config.mjs',
  '../netlify/functions/read-ai.mjs', '../netlify/functions/github-save.mjs',
  '../netlify/functions/sync.mjs', '../netlify/functions/scheduled-refresh.mjs'
];
for (const m of pure) {
  try { await import(m); }
  catch (e) { console.error(`  ✕ import: ${m} — ${e.message}`); errors++; }
}

// data/current.json debe cumplir el contrato mínimo.
const { validateCurrent, normalizeCurrent } = await import('../src/js/schema.js');
const current = JSON.parse(readFileSync(join(root, 'data/current.json'), 'utf8'));
const dataErrors = validateCurrent(normalizeCurrent(current));
if (dataErrors.length) { console.error(`  ✕ data/current.json: ${dataErrors.join('; ')}`); errors++; }

if (errors) {
  console.error(`\nBuild detenido: ${errors} problema(s).`);
  process.exit(1);
}
console.log('\nTodo compila. Listo para desplegar.');
