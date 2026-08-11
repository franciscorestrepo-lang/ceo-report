// Valida data/**.json contra schemas/current.schema.json (subconjunto de JSON Schema, sin dependencias).
// node scripts/validate-data.mjs

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const schema = JSON.parse(readFileSync(join(root, 'schemas/current.schema.json'), 'utf8'));

function resolveRef(ref) {
  const path = ref.replace(/^#\//, '').split('/');
  return path.reduce((acc, k) => acc?.[k], schema);
}

function validate(value, node, path = '$', errors = []) {
  if (!node) return errors;
  if (node.$ref) return validate(value, resolveRef(node.$ref), path, errors);

  const types = node.type ? (Array.isArray(node.type) ? node.type : [node.type]) : null;
  if (types && value !== undefined) {
    const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    const ok = types.some(t => t === actual || (t === 'integer' && Number.isInteger(value)) || (t === 'number' && actual === 'number'));
    if (!ok) { errors.push(`${path}: se esperaba ${types.join('|')} y llegó ${actual}`); return errors; }
  }
  if (node.enum && value !== undefined && !node.enum.includes(value)) {
    errors.push(`${path}: "${value}" no está en [${node.enum.join(', ')}]`);
  }
  if (node.type === 'object' && value && typeof value === 'object') {
    for (const req of node.required || []) {
      if (!(req in value)) errors.push(`${path}: falta la propiedad requerida "${req}"`);
    }
    for (const [k, sub] of Object.entries(node.properties || {})) {
      if (value[k] !== undefined) validate(value[k], sub, `${path}.${k}`, errors);
    }
  }
  if (node.type === 'array' && Array.isArray(value)) {
    if (node.maxItems !== undefined && value.length > node.maxItems) {
      errors.push(`${path}: ${value.length} elementos supera el máximo de ${node.maxItems}`);
    }
    value.forEach((v, i) => validate(v, node.items, `${path}[${i}]`, errors));
  }
  return errors;
}

function files(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) files(p, out);
    else if (p.endsWith('.json')) out.push(p);
  }
  return out;
}

let bad = 0;
for (const f of files(join(root, 'data'))) {
  const rel = f.replace(root, '');
  const data = JSON.parse(readFileSync(f, 'utf8'));
  // Solo current.json y snapshots siguen el contrato completo.
  const isCurrent = /current\.json$/.test(f) || /snapshots\//.test(f) || /weekly\//.test(f);
  if (!isCurrent) { console.log(`  · ${rel} (sin contrato estricto)`); continue; }
  const errs = validate(data, schema, '$');
  if (errs.length) { console.error(`  ✕ ${rel}`); errs.slice(0, 10).forEach(e => console.error(`      ${e}`)); bad++; }
  else console.log(`  ✓ ${rel}`);
}

if (bad) { console.error(`\n${bad} archivo(s) fuera de contrato.`); process.exit(1); }
console.log('\nDatos válidos.');
