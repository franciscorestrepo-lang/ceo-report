import { json, fail, readBody } from './lib/http.mjs';
import { completeJson } from './lib/providers.mjs';
import { SYSTEM_PROMPT, buildUserPrompt } from './lib/prompt.mjs';
import { normalizeCurrent, validateCurrent } from '../../src/js/schema.js';
import { dedupeCurrent } from '../../src/js/dedupe.js';

export default async (req) => {
  if (req.method !== 'POST') return fail('Usa POST', 405);
  const body = await readBody(req);
  const bundle = body.bundle;
  if (!bundle || !bundle.meta) return fail('Falta el bundle normalizado', 400);

  try {
    const { provider, model, data } = await completeJson({
      system: SYSTEM_PROMPT,
      user: buildUserPrompt(bundle)
    });

    let current = normalizeCurrent(data);
    current = dedupeCurrent(current);
    current.meta = {
      ...current.meta,
      provider,
      model,
      generated_at: new Date().toISOString(),
      counts: bundle.counts
    };
    current.source_health = bundle.source_health || {};

    const errors = validateCurrent(current);
    if (errors.length) current.meta.schema_warnings = errors;

    return json(current);
  } catch (e) {
    return fail(e.message, 502);
  }
};

export const config = { path: '/api/analyze' };
