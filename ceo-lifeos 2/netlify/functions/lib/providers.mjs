// Abstracción AI_PROVIDER: openai | anthropic.
// El frontend nunca sabe cuál se usa; cambiar de proveedor es una variable de entorno.

const DEFAULTS = {
  openai: 'gpt-4o',
  anthropic: 'claude-sonnet-5'
};

export function activeProvider() {
  const p = (process.env.AI_PROVIDER || 'anthropic').toLowerCase();
  if (!['openai', 'anthropic'].includes(p)) throw new Error(`AI_PROVIDER inválido: ${p}`);
  return p;
}

export function activeModel(provider = activeProvider()) {
  return provider === 'openai'
    ? (process.env.OPENAI_MODEL || DEFAULTS.openai)
    : (process.env.ANTHROPIC_MODEL || DEFAULTS.anthropic);
}

/**
 * Ejecuta el análisis y devuelve JSON ya parseado.
 * @param {{system:string, user:string, maxTokens?:number}} args
 */
export async function completeJson({ system, user, maxTokens = 8000 }) {
  const provider = activeProvider();
  const model = activeModel(provider);
  const raw = provider === 'openai'
    ? await callOpenAI({ system, user, model, maxTokens })
    : await callAnthropic({ system, user, model, maxTokens });

  return { provider, model, data: parseJsonLoose(raw), raw };
}

async function callOpenAI({ system, user, model, maxTokens }) {
  if (!process.env.OPENAI_API_KEY) throw new Error('Falta OPENAI_API_KEY');
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ]
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${data?.error?.message || 'error'}`);
  return data.choices?.[0]?.message?.content || '';
}

async function callAnthropic({ system, user, model, maxTokens }) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('Falta ANTHROPIC_API_KEY');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature: 0.2,
      system,
      messages: [{ role: 'user', content: user }]
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${data?.error?.message || 'error'}`);
  return (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
}

/** Tolera ```json ... ``` y texto alrededor del objeto. */
export function parseJsonLoose(text) {
  if (!text) throw new Error('El modelo devolvió una respuesta vacía');
  let t = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { /* sigue */ }
  const first = t.indexOf('{');
  const last = t.lastIndexOf('}');
  if (first >= 0 && last > first) {
    return JSON.parse(t.slice(first, last + 1));
  }
  throw new Error('El modelo no devolvió JSON válido');
}
