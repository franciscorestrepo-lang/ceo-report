// Contrato de datos de current.json. Sin dependencias: valida, completa y marca INCOMPLETO.

export const EMPTY_CURRENT = {
  meta: { generated_at: null, week: null, month: null, year: null, provider: null, model: null, partial_sync: false },
  annual: { objectives: [] },
  monthly: { objectives: [] },
  weekly: { theme: '', status: 'FOCUSED' },
  companies: {},
  critical_outcomes: [],
  decisions: [],
  my_actions: [],
  delegated_actions: [],
  calendar_proposals: [],
  email_proposals: [],
  risks: [],
  flagged: [],
  capacity: {},
  source_health: {},
  evolution: {}
};

const ARRAYS = ['critical_outcomes', 'decisions', 'my_actions', 'delegated_actions', 'calendar_proposals', 'email_proposals', 'risks', 'flagged'];
const VALID_COMPANY = ['ALLUP', 'TEKY', 'SPORTS_CROWD', 'PERSONAL'];
const VALID_PRIORITY = ['P0', 'P1', 'P2', 'P3'];
const VALID_STATUS = ['ON_TRACK', 'AT_RISK', 'OFF_TRACK', 'DONE'];

function isBlank(v) { return v === undefined || v === null || String(v).trim() === '' || String(v).trim().toUpperCase() === 'TBD'; }

/** Marca INCOMPLETO cuando falta dueño, fecha o métrica. */
export function flagIncomplete(item, { requireOwner = true, requireDeadline = true, requireMetric = true } = {}) {
  const missing = [];
  if (requireOwner && isBlank(item.owner) && isBlank(item.responsible)) missing.push('dueño');
  if (requireDeadline && isBlank(item.deadline)) missing.push('fecha');
  if (requireMetric && isBlank(item.metric) && isBlank(item.expected_result)) missing.push('métrica');
  return { ...item, incomplete: missing.length > 0, incomplete_fields: missing };
}

export function normalizeCurrent(raw = {}) {
  const c = { ...structuredCloneSafe(EMPTY_CURRENT), ...raw };
  c.meta = { ...EMPTY_CURRENT.meta, ...(raw.meta || {}) };

  for (const key of ARRAYS) {
    c[key] = Array.isArray(raw[key]) ? raw[key] : [];
  }

  c.critical_outcomes = c.critical_outcomes.slice(0, 5).map((o, i) => flagIncomplete({
    id: o.id || `out-${i + 1}`,
    company: VALID_COMPANY.includes(o.company) ? o.company : 'PERSONAL',
    priority: VALID_PRIORITY.includes(o.priority) ? o.priority : 'P2',
    title: o.title || 'Sin título',
    expected_result: o.expected_result || '',
    metric: o.metric || '',
    deadline: o.deadline || '',
    owner: o.owner || '',
    status: VALID_STATUS.includes(o.status) ? o.status : 'ON_TRACK',
    confidence: clampPct(o.confidence),
    annual_objective_id: o.annual_objective_id || null,
    monthly_objective_id: o.monthly_objective_id || null,
    sources: o.sources || []
  }));

  c.decisions = c.decisions.slice(0, 5).map((d, i) => flagIncomplete({
    id: d.id || `dec-${i + 1}`,
    company: VALID_COMPANY.includes(d.company) ? d.company : 'PERSONAL',
    decision: d.decision || d.title || 'Decisión sin enunciar',
    title: d.decision || d.title || '',
    deadline: d.deadline || '',
    impact: d.impact || '',
    lever: d.lever || '',
    options: Array.isArray(d.options) ? d.options : [],
    recommendation: d.recommendation || '',
    information_missing: Array.isArray(d.information_missing) ? d.information_missing : [],
    owner: d.owner || 'Francisco',
    sources: d.sources || []
  }, { requireMetric: false }));

  c.my_actions = c.my_actions.slice(0, 7).map((a, i) => flagIncomplete({
    id: a.id || `act-${i + 1}`,
    company: VALID_COMPANY.includes(a.company) ? a.company : 'PERSONAL',
    priority: VALID_PRIORITY.includes(a.priority) ? a.priority : 'P2',
    action: a.action || a.title || 'Acción sin título',
    title: a.action || a.title || '',
    type: a.type || 'DECIDIR',
    expected_result: a.expected_result || '',
    deadline: a.deadline || '',
    estimated_hours: Number(a.estimated_hours) || 1,
    owner: 'Francisco',
    lever: a.lever || '',
    sources: a.sources || []
  }, { requireMetric: false }));

  c.delegated_actions = c.delegated_actions.map((d, i) => flagIncomplete({
    id: d.id || `del-${i + 1}`,
    company: VALID_COMPANY.includes(d.company) ? d.company : 'PERSONAL',
    responsible: d.responsible && String(d.responsible).trim() ? d.responsible : 'RESPONSABLE POR DEFINIR',
    owner: d.responsible || '',
    activity: d.activity || d.title || 'Actividad sin título',
    title: d.activity || d.title || '',
    expected_result: d.expected_result || '',
    definition_of_done: d.definition_of_done || '',
    metric: d.metric || '',
    deadline: d.deadline || '',
    priority: VALID_PRIORITY.includes(d.priority) ? d.priority : 'P2',
    dependency: d.dependency || '',
    reason: d.reason || '',
    sources: d.sources || []
  }));

  c.risks = c.risks.map((r, i) => ({
    id: r.id || `risk-${i + 1}`,
    company: VALID_COMPANY.includes(r.company) ? r.company : 'PERSONAL',
    category: r.category || 'execution',
    title: r.title || 'Riesgo sin título',
    probability: normLevel(r.probability),
    impact: normLevel(r.impact),
    priority: VALID_PRIORITY.includes(r.priority) ? r.priority : 'P2',
    mitigation: r.mitigation || '',
    owner: r.owner || '',
    sources: r.sources || []
  }));

  c.flagged = c.flagged.map((f, i) => ({
    id: f.id || `flag-${i + 1}`,
    message_id: f.message_id || f.id || '',
    subject: f.subject || '',
    from: f.from || '',
    date: f.date || '',
    company: f.company || 'PERSONAL',
    classification: ['CEO_DECISION', 'DELEGATE', 'WAITING', 'FOLLOW_UP', 'CLOSE_FLAG'].includes(f.classification) ? f.classification : 'FOLLOW_UP',
    why: f.why || '',
    suggested_action: f.suggested_action || '',
    url: f.url || ''
  }));

  c.calendar_proposals = c.calendar_proposals.map((p, i) => ({
    id: p.id || `cal-${i + 1}`,
    company: p.company || 'PERSONAL',
    subject: p.subject || 'Bloque ejecutivo',
    type: p.type || 'DEEP_WORK',
    start: p.start || '',
    end: p.end || '',
    body: p.body || '',
    related_action_id: p.related_action_id || null,
    reason: p.reason || ''
  }));

  c.email_proposals = c.email_proposals.map((p, i) => ({
    id: p.id || `mail-${i + 1}`,
    company: p.company || 'PERSONAL',
    to: p.to || '',
    cc: p.cc || '',
    subject: p.subject || '',
    body: p.body || '',
    related_source: p.related_source || null,
    related_delegation_id: p.related_delegation_id || null,
    status: p.status || 'PENDING'
  }));

  c.companies = raw.companies || {};
  c.capacity = raw.capacity || {};
  c.source_health = raw.source_health || {};
  c.evolution = raw.evolution || {};
  c.annual = raw.annual || { objectives: [] };
  c.monthly = raw.monthly || { objectives: [] };
  c.weekly = raw.weekly || { theme: '', status: 'FOCUSED' };
  return c;
}

export function validateCurrent(c) {
  const errors = [];
  if (!c || typeof c !== 'object') return ['current.json no es un objeto'];
  for (const key of Object.keys(EMPTY_CURRENT)) {
    if (!(key in c)) errors.push(`falta la clave "${key}"`);
  }
  if ((c.critical_outcomes || []).length > 5) errors.push('critical_outcomes supera el límite de 5');
  if ((c.decisions || []).length > 5) errors.push('decisions supera el límite de 5');
  if ((c.my_actions || []).length > 7) errors.push('my_actions supera el límite de 7');
  for (const o of c.critical_outcomes || []) {
    if (!VALID_COMPANY.includes(o.company)) errors.push(`compañía inválida en outcome ${o.id}`);
    if (!VALID_PRIORITY.includes(o.priority)) errors.push(`prioridad inválida en outcome ${o.id}`);
  }
  return errors;
}

function normLevel(v) {
  const s = String(v || '').toUpperCase();
  if (['HIGH', 'ALTA', 'ALTO', '3'].includes(s)) return 'HIGH';
  if (['LOW', 'BAJA', 'BAJO', '1'].includes(s)) return 'LOW';
  return 'MEDIUM';
}
function clampPct(v) {
  const n = Number(v);
  if (Number.isNaN(n)) return 50;
  return Math.max(0, Math.min(100, n > 1 ? n : n * 100));
}
function structuredCloneSafe(o) { return JSON.parse(JSON.stringify(o)); }
