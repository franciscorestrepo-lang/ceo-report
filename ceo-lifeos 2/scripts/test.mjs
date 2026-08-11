// Pruebas sin dependencias externas: node scripts/test.mjs

import assert from 'node:assert/strict';
import { dedupe, jaccard, tokenize, similarity } from '../src/js/dedupe.js';
import { normalizeCurrent, validateCurrent, flagIncomplete } from '../src/js/schema.js';
import { computeCapacity, isoWeek, weekBounds, remainingCapacityHours } from '../src/js/capacity.js';
import { computeEvolution, evolutionSummary } from '../src/js/evolution.js';
import { buildBundle, trimBundle } from '../src/js/normalize.js';
import { parseJsonLoose } from '../netlify/functions/lib/providers.mjs';
import { isDataPath } from '../netlify/functions/lib/github.mjs';
import { maskEmail, redactString, redactDeep, maybeRedact } from '../netlify/functions/lib/redact.mjs';

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); pass++; }
  catch (e) { console.error(`  ✕ ${name}\n    ${e.message}`); fail++; }
}
function group(n) { console.log(`\n${n}`); }

/* ---------- dedupe ---------- */
group('Deduplicación');

test('tokenize quita stopwords y acentos', () => {
  const t = tokenize('Revisar la propuesta de Taghleef para renovación');
  assert.ok(t.includes('revisar'));
  assert.ok(t.includes('renovacion'));
  assert.ok(!t.includes('la'));
});

test('jaccard identifica textos iguales', () => {
  assert.equal(jaccard(tokenize('enviar propuesta cliente'), tokenize('enviar propuesta cliente')), 1);
});

test('la misma acción desde correo y Read AI queda en un solo maestro', () => {
  const items = [
    { title: 'Enviar propuesta comercial a Taghleef', company: 'ALLUP', priority: 'P1', deadline: '2026-08-14', sources: [{ type: 'email', id: 'e1' }] },
    { title: 'Enviar la propuesta comercial para Taghleef', company: 'ALLUP', priority: 'P0', deadline: '2026-08-12', sources: [{ type: 'read', id: 'r1' }] }
  ];
  const out = dedupe(items);
  assert.equal(out.length, 1);
  assert.equal(out[0].sources.length, 2);
  assert.equal(out[0].priority, 'P0', 'debe quedar la prioridad más alta');
  assert.equal(out[0].deadline, '2026-08-12', 'debe quedar la fecha más temprana');
});

test('acciones distintas no se fusionan', () => {
  const out = dedupe([
    { title: 'Aprobar presupuesto de infraestructura AWS', company: 'SPORTS_CROWD', sources: [] },
    { title: 'Negociar renovación con el club Deportivo', company: 'SPORTS_CROWD', sources: [] }
  ]);
  assert.equal(out.length, 2);
});

test('no se fusiona entre compañías distintas', () => {
  const out = dedupe([
    { title: 'Definir roadmap del producto', company: 'TEKY', sources: [] },
    { title: 'Definir roadmap del producto', company: 'SPORTS_CROWD', sources: [] }
  ]);
  assert.equal(out.length, 2);
});

test('similarity es simétrica', () => {
  const a = { title: 'cobrar factura pendiente Crystal' };
  const b = { title: 'gestionar el cobro de la factura Crystal' };
  assert.equal(similarity(a, b).toFixed(4), similarity(b, a).toFixed(4));
});

/* ---------- schema ---------- */
group('Contrato de datos');

test('normalizeCurrent completa un objeto vacío', () => {
  const c = normalizeCurrent({});
  for (const k of ['meta', 'critical_outcomes', 'decisions', 'my_actions', 'delegated_actions', 'risks', 'flagged', 'capacity']) {
    assert.ok(k in c, `falta ${k}`);
  }
  assert.equal(validateCurrent(c).length, 0);
});

test('recorta a los límites del CEO: 5 / 5 / 7', () => {
  const c = normalizeCurrent({
    critical_outcomes: Array.from({ length: 9 }, (_, i) => ({ title: `o${i}`, company: 'ALLUP' })),
    decisions: Array.from({ length: 8 }, (_, i) => ({ decision: `d${i}` })),
    my_actions: Array.from({ length: 12 }, (_, i) => ({ action: `a${i}` }))
  });
  assert.equal(c.critical_outcomes.length, 5);
  assert.equal(c.decisions.length, 5);
  assert.equal(c.my_actions.length, 7);
  assert.equal(validateCurrent(c).length, 0);
});

test('marca INCOMPLETO cuando falta dueño, fecha o métrica', () => {
  const i = flagIncomplete({ title: 'x' });
  assert.equal(i.incomplete, true);
  assert.deepEqual(i.incomplete_fields, ['dueño', 'fecha', 'métrica']);
  const ok = flagIncomplete({ title: 'x', owner: 'Larry', deadline: '2026-08-20', metric: 'COP 50M' });
  assert.equal(ok.incomplete, false);
});

test('no inventa responsables: usa RESPONSABLE POR DEFINIR', () => {
  const c = normalizeCurrent({ delegated_actions: [{ activity: 'preparar reporte' }] });
  assert.equal(c.delegated_actions[0].responsible, 'RESPONSABLE POR DEFINIR');
});

test('rechaza compañías inválidas cayendo a PERSONAL', () => {
  const c = normalizeCurrent({ critical_outcomes: [{ title: 'x', company: 'OTRA_EMPRESA' }] });
  assert.equal(c.critical_outcomes[0].company, 'PERSONAL');
});

/* ---------- capacidad ---------- */
group('Capacidad ejecutiva');

test('isoWeek devuelve formato YYYY-Www', () => {
  assert.match(isoWeek(new Date('2026-08-10T12:00:00')), /^\d{4}-W\d{2}$/);
});

test('la semana empieza en lunes', () => {
  const { start } = weekBounds(new Date('2026-08-13T10:00:00'));
  assert.equal(start.getDay(), 1);
});

test('la capacidad restante nunca es negativa', () => {
  assert.ok(remainingCapacityHours(new Date('2026-08-16T20:00:00')) >= 0);
});

test('status OVERLOADED cuando el buffer se agota', () => {
  const cap = computeCapacity({
    events: [],
    myActions: Array.from({ length: 7 }, () => ({ estimated_hours: 8 })),
    now: new Date('2026-08-10T08:00:00')
  });
  assert.equal(cap.status, 'OVERLOADED');
  assert.ok(cap.buffer_hours < 0);
});

test('status FOCUSED con carga baja', () => {
  const cap = computeCapacity({ events: [], myActions: [{ estimated_hours: 2 }], now: new Date('2026-08-10T08:00:00') });
  assert.equal(cap.status, 'FOCUSED');
  assert.ok(cap.used_pct < 70);
});

/* ---------- evolución ---------- */
group('Evolución semanal');

test('todo es NEW sin snapshot previo', () => {
  const evo = computeEvolution({ risks: [{ id: 'r1', title: 'caja ajustada', probability: 'HIGH', impact: 'HIGH' }] }, null);
  assert.equal(evo.risks[0].change, 'NEW');
});

test('un riesgo que empeora se marca WORSENED', () => {
  const prev = { risks: [{ id: 'r1', title: 'caja ajustada en AllUp', probability: 'LOW', impact: 'MEDIUM', company: 'ALLUP' }] };
  const curr = { risks: [{ id: 'r1', title: 'caja ajustada en AllUp', probability: 'HIGH', impact: 'HIGH', company: 'ALLUP' }] };
  const evo = computeEvolution(curr, prev);
  assert.equal(evo.risks[0].change, 'WORSENED');
});

test('lo que desaparece se marca CLOSED', () => {
  const prev = { decisions: [{ id: 'd1', decision: 'contratar arquitecto senior', company: 'TEKY' }] };
  const evo = computeEvolution({ decisions: [] }, prev);
  assert.equal(evo.decisions[0].change, 'CLOSED');
  assert.equal(evolutionSummary(evo).CLOSED, 1);
});

/* ---------- normalización de fuentes ---------- */
group('Normalización de fuentes');

test('buildBundle cuenta correos, banderas, eventos y reuniones', () => {
  const bundle = buildBundle({
    me: { displayName: 'Francisco', mail: 'f@allup.co' },
    mail: {
      inbox: [{ id: 'm1', subject: 'Factura', bodyPreview: 'adjunto', receivedDateTime: '2026-08-08T10:00:00Z', from: { emailAddress: { address: 'x@y.com' } } }],
      sent: []
    },
    flagged: [{ id: 'm2', subject: 'Renovación', flag: { flagStatus: 'flagged' }, receivedDateTime: '2026-08-07T10:00:00Z' }],
    events: [{ id: 'e1', subject: 'Comité', start: { dateTime: '2026-08-11T14:00:00' }, end: { dateTime: '2026-08-11T15:00:00' }, attendees: [{ emailAddress: { address: 'a@b.com' } }] }],
    teams: [{ id: 't1', channel: 'Delivery', from: 'Jeison', date: '2026-08-09T10:00:00Z', text: 'bloqueo en el ambiente' }],
    read: [{ id: 'r1', title: 'Comité comercial', summary: 'resumen', action_items: [{ text: 'enviar propuesta' }] }]
  });
  assert.equal(bundle.counts.emails_in, 1);
  assert.equal(bundle.counts.flagged, 1);
  assert.equal(bundle.counts.events, 1);
  assert.equal(bundle.counts.teams_messages, 1);
  assert.equal(bundle.counts.read_meetings, 1);
  assert.equal(bundle.events[0].hours, 1);
  assert.equal(bundle.source_health.mail.status, 'OK');
});

test('una fuente caída se reporta como ERROR sin tumbar el bundle', () => {
  const bundle = buildBundle({ me: {}, mail: { inbox: [], sent: [] }, flagged: [], events: [], teams: [], read: [], errors: { read: 'timeout' } });
  assert.equal(bundle.source_health.read_ai.status, 'ERROR');
  assert.equal(bundle.source_health.calendar.status, 'OK');
});

test('trimBundle recorta pero conserva las banderas', () => {
  const many = Array.from({ length: 200 }, (_, i) => ({ id: `m${i}`, subject: `s${i}`, receivedDateTime: '2026-08-01T00:00:00Z' }));
  const bundle = trimBundle(buildBundle({ me: {}, mail: { inbox: many, sent: [] }, flagged: many.slice(0, 40), events: [], teams: [], read: [] }));
  assert.equal(bundle.emails.inbox.length, 90);
  assert.equal(bundle.emails.flagged.length, 40);
});

/* ---------- proveedores y GitHub ---------- */
group('Motor de análisis y persistencia');

test('parseJsonLoose tolera cercos de markdown', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJsonLoose('Aquí va:\n{"a":2}\nfin'), { a: 2 });
});

test('parseJsonLoose falla con basura', () => {
  assert.throws(() => parseJsonLoose('sin json aquí'));
});

test('GitHub solo acepta rutas bajo data/', () => {
  assert.equal(isDataPath('data/current.json'), true);
  assert.equal(isDataPath('data/weekly/2026-W33.json'), true);
  assert.equal(isDataPath('app.js'), false);
  assert.equal(isDataPath('data/../app.js'), false);
  assert.equal(isDataPath('netlify/functions/sync.mjs'), false);
});

/* ---------- redacción (repo público) ---------- */
group('Redacción de PII');

test('maskEmail conserva trazabilidad sin exponer la dirección', () => {
  assert.equal(maskEmail('juan.perez@cliente.com'), 'j***@c***.com');
  assert.equal(maskEmail('a@b.co'), 'a***@b***.co');
});

test('redactString limpia correos, teléfonos y tokens en URL', () => {
  const out = redactString('Escribe a felipe@corona.com o al 3105554444. Link: https://x.co/r?token=abc123&v=1');
  assert.ok(!out.includes('felipe@corona.com'));
  assert.ok(!out.includes('3105554444'));
  assert.ok(!out.includes('abc123'));
  assert.ok(out.includes('token=***'));
});

test('redactDeep recorre objetos y arreglos completos', () => {
  const out = redactDeep({ a: ['x@y.com'], b: { c: 'contacto: z@w.com' }, n: 5, ok: true });
  assert.equal(out.a[0], 'x***@y***.com');
  assert.ok(!out.b.c.includes('z@w.com'));
  assert.equal(out.n, 5);
  assert.equal(out.ok, true);
});

test('maybeRedact respeta el interruptor REDACT_PII', () => {
  const doc = { meta: {}, x: 'ana@allup.co' };
  delete process.env.REDACT_PII;
  assert.equal(maybeRedact(structuredClone(doc)).x, 'ana@allup.co');
  process.env.REDACT_PII = 'true';
  const red = maybeRedact(structuredClone(doc));
  assert.equal(red.x, 'a***@a***.co');
  assert.equal(red.meta.redacted, true);
  delete process.env.REDACT_PII;
});

/* ---------- resumen ---------- */
console.log(`\n${pass} pruebas pasaron, ${fail} fallaron.`);
process.exit(fail ? 1 : 0);
