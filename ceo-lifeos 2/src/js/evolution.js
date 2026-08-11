// Evolución: NEW / IMPROVED / WORSENED / UNCHANGED / CLOSED
// comparando current.json contra el snapshot semanal anterior.

import { similarity } from './dedupe.js';

const SEV = { LOW: 1, MEDIUM: 2, HIGH: 3 };
const STATUS_SCORE = { OFF_TRACK: 0, AT_RISK: 1, ON_TRACK: 2, DONE: 3 };

function match(list, item) {
  let best = null, bestScore = 0;
  for (const c of list) {
    const s = similarity(
      { title: c.title || c.decision || c.activity || c.action, expected_result: c.expected_result, company: c.company },
      { title: item.title || item.decision || item.activity || item.action, expected_result: item.expected_result, company: item.company }
    );
    if (s > bestScore) { bestScore = s; best = c; }
  }
  return bestScore >= 0.6 ? best : null;
}

function classify(prev, curr, kind) {
  if (!prev) return 'NEW';
  if (kind === 'risks') {
    const p = SEV[prev.probability] * SEV[prev.impact];
    const c = SEV[curr.probability] * SEV[curr.impact];
    if (c < p) return 'IMPROVED';
    if (c > p) return 'WORSENED';
    return 'UNCHANGED';
  }
  const p = STATUS_SCORE[prev.status] ?? 1;
  const c = STATUS_SCORE[curr.status] ?? 1;
  if (c > p) return 'IMPROVED';
  if (c < p) return 'WORSENED';
  return 'UNCHANGED';
}

/**
 * @param {object} current
 * @param {object|null} previous snapshot anterior
 */
export function computeEvolution(current, previous) {
  const kinds = ['risks', 'decisions', 'critical_outcomes', 'delegated_actions'];
  const out = {};
  if (!previous) {
    for (const k of kinds) out[k] = (current[k] || []).map(i => ({ id: i.id, title: label(i), change: 'NEW' }));
    out.compared_with = null;
    return out;
  }
  for (const k of kinds) {
    const curr = current[k] || [];
    const prev = previous[k] || [];
    const rows = curr.map(item => {
      const m = match(prev, item);
      return { id: item.id, title: label(item), change: classify(m, item, k) };
    });
    // lo que estaba antes y ya no aparece se considera cerrado
    for (const p of prev) {
      if (!match(curr, p)) rows.push({ id: p.id, title: label(p), change: 'CLOSED' });
    }
    out[k] = rows;
  }
  out.compared_with = previous?.meta?.generated_at || null;
  return out;
}

function label(i) {
  return i.title || i.decision || i.activity || i.action || i.id;
}

export function evolutionSummary(evo = {}) {
  const counts = { NEW: 0, IMPROVED: 0, WORSENED: 0, UNCHANGED: 0, CLOSED: 0 };
  for (const [k, v] of Object.entries(evo)) {
    if (!Array.isArray(v)) continue;
    for (const r of v) if (counts[r.change] !== undefined) counts[r.change]++;
  }
  return counts;
}
