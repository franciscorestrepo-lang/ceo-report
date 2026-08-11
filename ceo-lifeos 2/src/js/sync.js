// Orquestador de ACTUALIZAR. Ninguna fuente que falle aborta el proceso: se marca PARTIAL SYNC.

import { API, WINDOWS } from './config.js';
import { getToken } from './auth.js';
import * as graph from './graph.js';
import { buildBundle, trimBundle } from './normalize.js';
import { dedupeCurrent } from './dedupe.js';
import { normalizeCurrent } from './schema.js';
import { computeCapacity, isoWeek } from './capacity.js';
import { computeEvolution } from './evolution.js';
import { readLastSnapshot, writeCache, writeLastSnapshot, persist } from './store.js';

/**
 * @param {(step:string, state:'run'|'done'|'fail', detail?:string)=>void} onStep
 */
export async function runSync(onStep = () => {}, { save = true } = {}) {
  const errors = {};
  const token = await getToken();

  let me = null;
  try { me = await graph.getMe(token); } catch (e) { errors.me = e.message; }

  onStep('Sincronizando Outlook…', 'run');
  let mail = { inbox: [], sent: [] };
  try { mail = await graph.getMail(token, { days: WINDOWS.mailDays }); onStep('Sincronizando Outlook…', 'done', `${mail.inbox.length + mail.sent.length} correos`); }
  catch (e) { errors.mail = e.message; onStep('Sincronizando Outlook…', 'fail', e.message); }

  onStep('Revisando correos con bandera…', 'run');
  let flagged = [];
  try { flagged = await graph.getFlagged(token); onStep('Revisando correos con bandera…', 'done', `${flagged.length} banderas`); }
  catch (e) { errors.flagged = e.message; onStep('Revisando correos con bandera…', 'fail', e.message); }

  // Las banderas mandan: se lee la conversación completa de las 12 más recientes.
  try {
    const top = flagged.slice(0, 12);
    for (const m of top) {
      const thread = await graph.getConversation(token, m.conversationId, 4);
      m.threadText = thread.map(t => `${t.from}: ${t.text}`).join('\n').slice(0, 4000);
    }
  } catch (e) { console.warn('hilos de banderas', e.message); }

  onStep('Analizando calendario…', 'run');
  let events = [];
  try { events = await graph.getEvents(token); onStep('Analizando calendario…', 'done', `${events.length} eventos`); }
  catch (e) { errors.calendar = e.message; onStep('Analizando calendario…', 'fail', e.message); }

  onStep('Analizando Teams…', 'run');
  let teams = [];
  try { teams = await graph.getTeams(token); onStep('Analizando Teams…', 'done', `${teams.length} mensajes`); }
  catch (e) { errors.teams = e.message; onStep('Analizando Teams…', 'fail', e.message); }

  onStep('Analizando reuniones (Read AI)…', 'run');
  let read = [];
  try {
    const r = await fetch(`${API}/read-ai?days=${WINDOWS.readDays}`);
    if (!r.ok) throw new Error(await r.text());
    read = (await r.json()).meetings || [];
    onStep('Analizando reuniones (Read AI)…', 'done', `${read.length} reuniones`);
  } catch (e) { errors.read = e.message; onStep('Analizando reuniones (Read AI)…', 'fail', e.message); }

  onStep('Normalizando y deduplicando…', 'run');
  const bundle = trimBundle(buildBundle({ me, mail, flagged, events, teams, read, errors }));
  onStep('Normalizando y deduplicando…', 'done');

  onStep('Ejecutando análisis ejecutivo…', 'run');
  let analyzed;
  try {
    const r = await fetch(`${API}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bundle })
    });
    if (!r.ok) throw new Error(await r.text());
    analyzed = await r.json();
    onStep('Ejecutando análisis ejecutivo…', 'done', `${analyzed.meta?.provider || ''} ${analyzed.meta?.model || ''}`.trim());
  } catch (e) {
    onStep('Ejecutando análisis ejecutivo…', 'fail', e.message);
    throw new Error(`El análisis falló: ${e.message}`);
  }

  let current = normalizeCurrent(analyzed);
  current = dedupeCurrent(current);
  current.capacity = computeCapacity({ events: bundle.events, myActions: current.my_actions });
  current.weekly = { ...(current.weekly || {}), status: current.capacity.status };
  current.source_health = bundle.source_health;
  current.meta = {
    ...current.meta,
    generated_at: new Date().toISOString(),
    week: isoWeek(),
    month: new Date().toISOString().slice(0, 7),
    year: new Date().getFullYear(),
    counts: bundle.counts,
    partial_sync: Object.keys(errors).length > 0,
    errors
  };
  current.evolution = computeEvolution(current, readLastSnapshot());

  writeCache(current);

  if (save) {
    onStep('Guardando histórico en GitHub…', 'run');
    try {
      await persist(current);
      onStep('Guardando histórico en GitHub…', 'done');
    } catch (e) {
      onStep('Guardando histórico en GitHub…', 'fail', e.message);
      writeLastSnapshot(current); // el histórico local no se pierde
    }
  } else {
    writeLastSnapshot(current);
  }

  return current;
}
