// Persistencia. GitHub es la fuente de verdad del histórico; localStorage solo caché offline.
// Ningún token vive aquí: el commit lo hace la función /api/github-save.

import { API } from './config.js';
import { isoWeek } from './capacity.js';

const CACHE_KEY = 'lifeos:current';
const SNAP_KEY = 'lifeos:last-snapshot';

export function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}
export function writeCache(current) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(current)); } catch (e) { console.warn(e); }
}
export function readLastSnapshot() {
  try { return JSON.parse(localStorage.getItem(SNAP_KEY) || 'null'); } catch { return null; }
}
export function writeLastSnapshot(current) {
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(current)); } catch (e) { console.warn(e); }
}

/** Carga el estado vigente: repo público → función → caché offline. */
export async function loadCurrent() {
  try {
    const r = await fetch(`/data/current.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) {
      const data = await r.json();
      if (data && data.meta) { writeCache(data); return { data, offline: false }; }
    }
  } catch (e) { console.warn('sin /data/current.json', e.message); }

  // Respaldo: repo privado o archivo no publicado todavía.
  try {
    const r = await fetch(`${API}/data?file=current.json`, { cache: 'no-store' });
    if (r.ok) {
      const data = await r.json();
      if (data && data.meta) { writeCache(data); return { data, offline: false }; }
    }
  } catch (e) { console.warn('sin /api/data', e.message); }

  const cached = readCache();
  return { data: cached, offline: true };
}

export async function loadJson(path) {
  const r = await fetch(`${path}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) return null;
  return r.json();
}

function stamp(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Escribe current + snapshot + rollup semanal/mensual en GitHub. */
export async function persist(current, { message } = {}) {
  const now = new Date();
  const week = isoWeek(now);
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const files = [
    { path: 'data/current.json', content: current },
    { path: `data/snapshots/${stamp(now)}.json`, content: current },
    { path: `data/weekly/${week}.json`, content: weeklyRollup(current, week) },
    { path: `data/monthly/${month}.json`, content: monthlyRollup(current, month) }
  ];
  const res = await fetch(`${API}/github-save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files, message: message || `lifeos: manual refresh ${stamp(now).replace(/-(\d{4})$/, ' $1')}` })
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`No se pudo guardar en GitHub: ${detail}`);
  }
  writeLastSnapshot(current);
  return res.json();
}

export function weeklyRollup(current, week) {
  return {
    week,
    generated_at: current.meta?.generated_at,
    status: current.capacity?.status || current.weekly?.status,
    theme: current.weekly?.theme || '',
    critical_outcomes: current.critical_outcomes,
    decisions: current.decisions,
    my_actions: current.my_actions,
    delegated_actions: current.delegated_actions,
    risks: current.risks,
    capacity: current.capacity,
    evolution: current.evolution
  };
}

export function monthlyRollup(current, month) {
  const done = (current.critical_outcomes || []).filter(o => o.status === 'DONE').length;
  const total = (current.critical_outcomes || []).length || 1;
  return {
    month,
    generated_at: current.meta?.generated_at,
    month_score: Math.round((done / total) * 100),
    monthly_objectives: current.monthly?.objectives || [],
    achieved: (current.critical_outcomes || []).filter(o => o.status === 'DONE'),
    delayed: (current.critical_outcomes || []).filter(o => o.status === 'OFF_TRACK'),
    off_track_objectives: (current.annual?.objectives || []).filter(o => o.status === 'OFF_TRACK'),
    deferred_decisions: (current.decisions || []).filter(d => d.incomplete),
    recurring_risks: (current.risks || []).filter(r => r.probability === 'HIGH' || r.impact === 'HIGH'),
    capacity: current.capacity
  };
}
