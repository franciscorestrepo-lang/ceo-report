// Deduplicación semántica ligera (sin embeddings): normalización + Jaccard + contención.
// Una misma acción puede llegar por correo, Teams y Read AI: aquí queda una sola,
// con todas sus fuentes en sources[].

const STOP = new Set(`de la el los las un una unos unas y o u en para por con sin al del que se su sus lo le les es son ser estar hay como mas más
the a an of to for and or in on with is are be this that it as at by from we i you they`.split(/\s+/));

export function tokenize(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9áéíóúñ\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOP.has(w));
}

export function jaccard(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

export function containment(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  const [small, big] = A.size <= B.size ? [A, B] : [B, A];
  let inter = 0;
  for (const x of small) if (big.has(x)) inter++;
  return inter / small.size;
}

export function similarity(x, y) {
  const tx = tokenize(`${x.title || ''} ${x.expected_result || ''}`);
  const ty = tokenize(`${y.title || ''} ${y.expected_result || ''}`);
  const j = jaccard(tx, ty);
  const c = containment(tx, ty);
  return Math.max(j, c * 0.9);
}

function sameCompany(a, b) {
  if (!a.company || !b.company) return true;
  return a.company === b.company;
}

function mergeSources(a, b) {
  const seen = new Set();
  const out = [];
  for (const s of [...(a.sources || []), ...(b.sources || [])]) {
    const key = `${s.type}:${s.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

const RANK = { P0: 0, P1: 1, P2: 2, P3: 3 };
function bestPriority(a, b) {
  const ra = RANK[a] ?? 9, rb = RANK[b] ?? 9;
  return ra <= rb ? a : b;
}

/**
 * @param {Array} items actividades con {title, expected_result, company, priority, deadline, sources[]}
 * @param {number} threshold umbral de similitud
 */
export function dedupe(items = [], threshold = 0.62) {
  const master = [];
  for (const item of items) {
    const cand = { ...item, sources: item.sources || [] };
    let merged = false;
    for (const m of master) {
      if (!sameCompany(m, cand)) continue;
      if (similarity(m, cand) >= threshold) {
        m.sources = mergeSources(m, cand);
        m.priority = bestPriority(m.priority, cand.priority);
        // Se conserva el deadline más temprano con fecha válida.
        if (cand.deadline && (!m.deadline || new Date(cand.deadline) < new Date(m.deadline))) m.deadline = cand.deadline;
        if (!m.expected_result && cand.expected_result) m.expected_result = cand.expected_result;
        if (!m.owner && cand.owner) m.owner = cand.owner;
        merged = true;
        break;
      }
    }
    if (!merged) master.push(cand);
  }
  return master;
}

/** Aplica dedupe a las colecciones accionables de un current.json. */
export function dedupeCurrent(current) {
  const c = { ...current };
  for (const key of ['critical_outcomes', 'my_actions', 'delegated_actions', 'decisions', 'risks']) {
    if (Array.isArray(c[key])) c[key] = dedupe(c[key]);
  }
  return c;
}
