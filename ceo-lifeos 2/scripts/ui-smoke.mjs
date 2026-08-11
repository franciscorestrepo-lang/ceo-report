// Prueba de humo del render: monta index.html en jsdom y pinta data/demo.json.
// Requiere jsdom:  npm i -D jsdom   (no es dependencia de producción)
//   node scripts/ui-smoke.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const { JSDOM } = await import('jsdom');

const html = readFileSync(join(root, 'index.html'), 'utf8');
const dom = new JSDOM(html, { url: 'https://lifeos.local/' });
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;

const { normalizeCurrent } = await import('../src/js/schema.js');
const { renderHome, renderObjectives, renderFocus, renderDelegate, renderMore, renderYearView, renderSearch } = await import('../src/js/ui/render.js');

const demo = normalizeCurrent(JSON.parse(readFileSync(join(root, 'data/demo.json'), 'utf8')));
const annual = JSON.parse(readFileSync(join(root, 'data/annual/2026.json'), 'utf8'));

let fail = 0;
const step = (name, fn) => {
  try { fn(); console.log(`  ✓ ${name}`); }
  catch (e) { console.error(`  ✕ ${name}: ${e.message}`); fail++; }
};

console.log('\nRender');
step('home', () => renderHome(demo));
step('objetivos (semana)', () => renderObjectives(demo, 'week'));
step('foco', () => renderFocus(demo));
step('delegar', () => renderDelegate(demo));
step('riesgos', () => renderMore(demo, 'risks'));
step('banderas', () => renderMore(demo, 'flagged'));
step('histórico', () => renderMore(demo, 'history'));
step('ajustes', () => renderMore(demo, 'settings'));
step('scorecard anual', () => { const h = renderYearView(annual); if (!h.includes('Facturación')) throw new Error('no pintó objetivos'); });
step('búsqueda', () => { const h = renderSearch(demo, 'caja'); if (!h.includes('Riesgos')) throw new Error('no encontró el riesgo de caja'); });

console.log('\nContenido');
step('el medidor refleja las horas', () => {
  const w = document.querySelector('.seg-work').style.width;
  if (!w || w === '0%') throw new Error('el segmento de trabajo CEO quedó vacío');
});
step('los ítems sin dueño se marcan INCOMPLETO', () => {
  if (!document.getElementById('criticalOutcomes').innerHTML.includes('INCOMPLETO')) {
    throw new Error('no se marcó el resultado incompleto');
  }
});
step('el responsable ausente aparece como POR DEFINIR', () => {
  if (!document.getElementById('delegatedActions').innerHTML.includes('RESPONSABLE POR DEFINIR')) {
    throw new Error('no apareció el marcador de responsable');
  }
});
step('no hay HTML crudo sin escapar', () => {
  const injected = normalizeCurrent({ risks: [{ title: '<img src=x onerror=alert(1)>', company: 'ALLUP' }] });
  renderMore(injected, 'risks');
  const body = document.getElementById('moreBody');
  if (body.querySelector('img')) throw new Error('la inyección creó un elemento real');
  if (!body.innerHTML.includes('&lt;img')) throw new Error('el texto no quedó escapado');
});

console.log(fail ? `\n${fail} problema(s) de render.` : '\nRender sin errores.');
process.exit(fail ? 1 : 0);
