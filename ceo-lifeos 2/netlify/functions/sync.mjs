// Orquestación server-side. La usa el refresh programado y sirve como respaldo manual.
// Nunca envía correos ni crea eventos: solo actualiza el estado.

import { json, fail } from './lib/http.mjs';
import { completeJson } from './lib/providers.mjs';
import { SYSTEM_PROMPT, buildUserPrompt } from './lib/prompt.mjs';
import * as readai from './lib/readai.mjs';
import * as graphApp from './lib/graph-app.mjs';
import { putMany } from './lib/github.mjs';
import { maybeRedact } from './lib/redact.mjs';
import { buildBundle, trimBundle } from '../../src/js/normalize.js';
import { normalizeCurrent } from '../../src/js/schema.js';
import { dedupeCurrent } from '../../src/js/dedupe.js';
import { computeCapacity, isoWeek } from '../../src/js/capacity.js';
import { computeEvolution } from '../../src/js/evolution.js';

export async function runServerSync({ save = true } = {}) {
  const errors = {};
  let sources = { me: null, mail: { inbox: [], sent: [] }, flagged: [], events: [], teams: [] };

  if (graphApp.isConfigured()) {
    try { sources = await graphApp.fetchAppSources({ days: 30 }); }
    catch (e) { errors.mail = errors.calendar = e.message; }
  } else {
    errors.mail = errors.calendar = errors.teams = 'Graph app-only no configurado: se requiere sesión del navegador.';
  }

  let read = [];
  try { read = await readai.getMeetings({ days: 30 }); }
  catch (e) { errors.read = e.message; }

  const bundle = trimBundle(buildBundle({ ...sources, read, errors }));

  const { provider, model, data } = await completeJson({
    system: SYSTEM_PROMPT,
    user: buildUserPrompt(bundle)
  });

  let current = dedupeCurrent(normalizeCurrent(data));
  current.capacity = computeCapacity({ events: bundle.events, myActions: current.my_actions });
  current.weekly = { ...(current.weekly || {}), status: current.capacity.status };
  current.source_health = bundle.source_health;
  current.evolution = computeEvolution(current, null);
  current.meta = {
    ...current.meta,
    provider, model,
    generated_at: new Date().toISOString(),
    week: isoWeek(),
    month: new Date().toISOString().slice(0, 7),
    year: new Date().getFullYear(),
    counts: bundle.counts,
    partial_sync: Object.keys(errors).length > 0,
    errors,
    trigger: 'scheduled'
  };

  if (save) {
    const week = current.meta.week;
    const month = current.meta.month;
    const safe = maybeRedact(current);
    await putMany([
      { path: 'data/current.json', content: safe },
      { path: `data/snapshots/${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`, content: safe },
      { path: `data/weekly/${week}.json`, content: safe },
      { path: `data/monthly/${month}.json`, content: safe }
    ], `lifeos: weekly refresh ${week}`);
  }

  return current;
}

export default async (req) => {
  if (req.method !== 'POST') return fail('Usa POST', 405);
  try {
    const current = await runServerSync({ save: true });
    return json({ ok: true, generated_at: current.meta.generated_at, partial_sync: current.meta.partial_sync });
  } catch (e) {
    return fail(e.message, 502);
  }
};

export const config = { path: '/api/sync' };
