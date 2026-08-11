// Render de vistas. Sin framework: HTML por plantillas + delegación de eventos en app.js.

import {
  esc, fmtDate, fmtDateTime, companyTag, priorityTag, statusPill,
  incompleteTag, sourcesLine, empty, bar, COMPANY_LABEL
} from './components.js';
import { evolutionSummary } from '../evolution.js';

const $ = id => document.getElementById(id);

/* ---------------- HOME ---------------- */

export function renderHome(c) {
  $('weekLabel').textContent = `Semana ${c.meta?.week || '—'} · ${COMPANY_LABEL.ALLUP} / Teky / Sports Crowd`;
  const cap = c.capacity || {};
  const statusText = { FOCUSED: 'Semana con foco', AT_RISK: 'Semana en riesgo', OVERLOADED: 'Semana sobrecargada' };
  $('weekStatusText').textContent = statusText[cap.status] || 'Estado sin calcular';
  $('weekSummary').textContent = summaryLine(c);

  // Medidor de carga
  const total = Math.max(cap.capacity_hours || 0, (cap.meeting_hours || 0) + (cap.ceo_work_hours || 0));
  const pct = h => total > 0 ? Math.max(0, (h / total) * 100) : 0;
  const gauge = $('loadGauge');
  gauge.querySelector('.seg-meet').style.width = `${pct(cap.meeting_hours || 0)}%`;
  gauge.querySelector('.seg-work').style.width = `${pct(cap.ceo_work_hours || 0)}%`;
  gauge.querySelector('.seg-buffer').style.width = `${pct(Math.max(0, cap.buffer_hours || 0))}%`;
  const loadStatusEl = $('loadStatus');
  loadStatusEl.outerHTML = `<span id="loadStatus" class="pill ${cap.status === 'FOCUSED' ? 'ok' : cap.status === 'AT_RISK' ? 'warn' : cap.status === 'OVERLOADED' ? 'bad' : ''}">${esc(cap.status || '—')}</span>`;
  $('loadLegend').innerHTML = `
    <span><i class="key" style="background:#2C3A4E"></i>Reuniones <b>${fmtH(cap.meeting_hours)}</b></span>
    <span><i class="key" style="background:var(--brass)"></i>Trabajo CEO <b>${fmtH(cap.ceo_work_hours)}</b></span>
    <span><i class="key" style="background:rgba(51,180,146,.4)"></i>Buffer <b>${fmtH(cap.buffer_hours)}</b> / meta ${fmtH(cap.target_buffer_hours)}</span>
    <span>Capacidad restante <b>${fmtH(cap.capacity_hours)}</b> · uso <b>${cap.used_pct ?? '—'}%</b></span>`;

  const outs = c.critical_outcomes || [];
  $('outcomeCount').textContent = `${outs.length}/5`;
  $('criticalOutcomes').innerHTML = outs.length ? outs.map(outcomeRow).join('') : empty('Sin resultados críticos. Actualiza para generarlos.');

  $('companyCards').innerHTML = ['ALLUP', 'TEKY', 'SPORTS_CROWD', 'PERSONAL'].map(k => companyCard(k, c)).join('');

  const dec = (c.decisions || [])[0];
  $('nextDecision').innerHTML = dec ? decisionRow(dec) : empty('Sin decisiones pendientes registradas.');

  $('sourceHealth').innerHTML = Object.entries(c.source_health || {}).map(([k, v]) => {
    const ok = v.status === 'OK';
    return `<span class="pill ${ok ? 'ok' : 'bad'}">${esc(k)} · ${ok ? `${v.items ?? 0}` : 'ERROR'}</span>`;
  }).join('') + (c.meta?.partial_sync ? '<span class="pill warn">PARTIAL SYNC</span>' : '');
}

function summaryLine(c) {
  const p0 = (c.risks || []).filter(r => r.priority === 'P0' || r.priority === 'P1').length;
  return `${(c.critical_outcomes || []).length} resultados · ${(c.decisions || []).length} decisiones · ` +
    `${(c.my_actions || []).length} acciones CEO · ${(c.delegated_actions || []).length} delegadas · ${p0} riesgos P0/P1`;
}

function fmtH(h) { return (h === undefined || h === null) ? '—' : `${h}h`; }

function outcomeRow(o) {
  return `<div class="row">
    <div class="row-top">
      <p class="row-title">${esc(o.title)}</p>
      ${statusPill(o.status)}
    </div>
    <p class="row-note">${esc(o.expected_result || 'Resultado esperado sin definir')}</p>
    <div class="row-meta">
      ${companyTag(o.company)} ${priorityTag(o.priority)} ${incompleteTag(o)}
      <span>Métrica: ${esc(o.metric || '—')}</span>
      <span>Fecha: ${fmtDate(o.deadline)}</span>
      <span>Dueño: ${esc(o.owner || '—')}</span>
      ${sourcesLine(o.sources)}
    </div>
    ${bar(o.confidence, o.status === 'OFF_TRACK' ? 'bad' : o.status === 'AT_RISK' ? 'warn' : 'ok')}
  </div>`;
}

function companyCard(key, c) {
  const co = (c.companies || {})[key] || {};
  return `<div class="row">
    <div class="row-top">
      <p class="row-title">${esc(COMPANY_LABEL[key])}</p>
      ${statusPill(co.status)}
    </div>
    <div class="row-meta">
      <span>Objetivo: ${esc(co.main_objective || '—')}</span>
      <span>Riesgo: ${esc(co.main_risk || '—')}</span>
      <span>Semana: ${esc(co.weekly_result || '—')}</span>
    </div>
    ${bar(co.progress ?? 0)}
  </div>`;
}

function decisionRow(d) {
  return `<div class="row">
    <div class="row-top">
      <p class="row-title">${esc(d.decision)}</p>
      ${incompleteTag(d)}
    </div>
    <p class="row-note">Impacto: ${esc(d.impact || '—')}</p>
    ${d.options?.length ? `<p class="row-note">Opciones: ${d.options.map(esc).join(' · ')}</p>` : ''}
    <p class="row-note"><b>Recomendación:</b> ${esc(d.recommendation || 'sin recomendación')}</p>
    ${d.information_missing?.length ? `<p class="row-note">Falta información: ${d.information_missing.map(esc).join(' · ')}</p>` : ''}
    <div class="row-meta">
      ${companyTag(d.company)}
      <span>Fecha límite: ${fmtDate(d.deadline)}</span>
      <span>Palanca: ${esc(d.lever || '—')}</span>
      ${sourcesLine(d.sources)}
    </div>
  </div>`;
}

/* ---------------- OBJETIVOS ---------------- */

export function renderObjectives(c, tab = 'year') {
  const body = $('objectivesBody');
  if (tab === 'year') {
    const list = c.annual?.objectives || [];
    body.innerHTML = list.length ? list.map(objectiveRow).join('') : empty('Sin objetivos anuales. Cárgalos en data/annual/YYYY.json.');
  } else if (tab === 'month') {
    const list = c.monthly?.objectives || [];
    body.innerHTML = list.length ? list.map(monthlyRow).join('') : empty('Sin objetivos mensuales cargados.');
  } else {
    const list = c.critical_outcomes || [];
    body.innerHTML = list.length ? list.map(outcomeRow).join('') : empty('Sin resultados semanales.');
  }
}

function objectiveRow(o) {
  const progress = o.progress ?? pct(o.current, o.target);
  const tone = o.status === 'OFF_TRACK' ? 'bad' : o.status === 'AT_RISK' ? 'warn' : 'ok';
  return `<div class="row">
    <div class="row-top"><p class="row-title">${esc(o.title)}</p>${statusPill(o.status)}</div>
    <div class="row-meta">
      ${companyTag(o.company)}
      <span>Meta: ${fmtNum(o.target)} ${esc(o.unit || '')}</span>
      <span>Actual: ${fmtNum(o.current)}</span>
      <span>Avance: ${progress ?? '—'}%</span>
      <span>Dueño: ${esc(o.owner || '—')}</span>
      <span>Corte: ${fmtDate(o.deadline)}</span>
    </div>
    ${bar(progress, tone)}
    ${o.notes ? `<p class="row-note">${esc(o.notes)}</p>` : ''}
  </div>`;
}

function monthlyRow(o) {
  return `<div class="row">
    <div class="row-top"><p class="row-title">${esc(o.title || o.expected_result || 'Objetivo mensual')}</p>${statusPill(o.status)}</div>
    <div class="row-meta">
      ${companyTag(o.company)}
      <span>Mes: ${esc(o.month || '—')}</span>
      <span>Meta: ${fmtNum(o.target)}</span>
      <span>Actual: ${fmtNum(o.current)}</span>
      <span>Dueño: ${esc(o.owner || '—')}</span>
      <span>Anual: ${esc(o.annual_objective_id || 'sin vincular')}</span>
    </div>
    ${o.risk ? `<p class="row-note">Riesgo: ${esc(o.risk)}</p>` : ''}
    ${bar(pct(o.current, o.target))}
  </div>`;
}

function pct(cur, tgt) {
  const c = Number(cur), t = Number(tgt);
  if (!t || Number.isNaN(c) || Number.isNaN(t)) return null;
  return Math.round((c / t) * 100);
}
function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '—';
  const v = Number(n);
  return Number.isNaN(v) ? esc(n) : v.toLocaleString('es-CO');
}

/* ---------------- FOCO ---------------- */

export function renderFocus(c) {
  const acts = c.my_actions || [];
  $('myActionCount').textContent = `${acts.length}/7`;
  $('myActions').innerHTML = acts.length ? acts.map(actionRow).join('') : empty('Sin acciones personales. Todo lo demás debería estar delegado.');

  const week = (c.week_calendar || []).length ? c.week_calendar : [];
  $('weekCalendar').innerHTML = week.length
    ? week.map(e => `<div class="row"><div class="row-top"><p class="row-title">${esc(e.subject)}</p><span class="tag">${esc(e.type || 'MEETING')}</span></div>
        <div class="row-meta"><span>${fmtDateTime(e.start)}</span><span>${e.hours ?? '—'}h</span><span>${e.attendeeCount ?? 0} asistentes</span></div></div>`).join('')
    : empty('El detalle del calendario se llena en la próxima sincronización.');

  const props = c.calendar_proposals || [];
  $('calendarProposals').innerHTML = props.length ? props.map(calProposalRow).join('') : empty('Sin bloques propuestos.');
}

function actionRow(a) {
  return `<div class="row">
    <div class="row-top"><p class="row-title">${esc(a.action)}</p>${priorityTag(a.priority)}</div>
    <p class="row-note">${esc(a.expected_result || 'Resultado esperado sin definir')}</p>
    <div class="row-meta">
      ${companyTag(a.company)} ${incompleteTag(a)}
      <span>${esc(a.type || 'DECIDIR')}</span>
      <span>Fecha: ${fmtDate(a.deadline)}</span>
      <span>Tiempo: ${a.estimated_hours}h</span>
      <span>Palanca: ${esc(a.lever || '—')}</span>
      ${sourcesLine(a.sources)}
    </div>
  </div>`;
}

function calProposalRow(p) {
  return `<div class="row">
    <label class="check">
      <input type="checkbox" data-cal-id="${esc(p.id)}" />
      <span>
        <b>${esc(p.subject)}</b>
        <div class="row-meta">
          ${companyTag(p.company)}<span class="tag">${esc(p.type)}</span>
          <span>${fmtDateTime(p.start)} → ${fmtDateTime(p.end)}</span>
        </div>
        ${p.reason ? `<p class="row-note">${esc(p.reason)}</p>` : ''}
      </span>
    </label>
  </div>`;
}

/* ---------------- DELEGAR ---------------- */

export function renderDelegate(c) {
  const dels = c.delegated_actions || [];
  $('delegatedCount').textContent = String(dels.length);
  $('delegatedActions').innerHTML = dels.length ? dels.map(delegationRow).join('') : empty('Nada delegado esta semana. Revisa qué de tu lista puede salir de tus manos.');

  const mails = c.email_proposals || [];
  $('emailProposals').innerHTML = mails.length ? mails.map(emailRow).join('') : empty('Sin correos propuestos.');
}

function delegationRow(d) {
  const undefinedOwner = d.responsible === 'RESPONSABLE POR DEFINIR';
  return `<div class="row">
    <div class="row-top"><p class="row-title">${esc(d.activity)}</p>${priorityTag(d.priority)}</div>
    <div class="row-meta">
      ${companyTag(d.company)} ${incompleteTag(d)}
      <span class="${undefinedOwner ? 'tag incomplete' : ''}">${esc(d.responsible)}</span>
      <span>Fecha: ${fmtDate(d.deadline)}</span>
      <span>Métrica: ${esc(d.metric || '—')}</span>
      ${sourcesLine(d.sources)}
    </div>
    <p class="row-note"><b>DoD:</b> ${esc(d.definition_of_done || 'sin definir')}</p>
    ${d.reason ? `<p class="row-note">Por qué se delega: ${esc(d.reason)}</p>` : ''}
    <div class="row-actions">
      <button class="btn btn-sm btn-ghost" data-gen-email="${esc(d.id)}">Generar correo</button>
    </div>
  </div>`;
}

function emailRow(p) {
  return `<div class="row">
    <div class="row-top"><p class="row-title">${esc(p.subject || '(sin asunto)')}</p><span class="pill">${esc(p.status)}</span></div>
    <div class="row-meta">${companyTag(p.company)}<span>Para: ${esc(p.to || 'POR DEFINIR')}</span>${p.cc ? `<span>CC: ${esc(p.cc)}</span>` : ''}</div>
    <p class="row-note">${esc(String(p.body || '').slice(0, 220))}${(p.body || '').length > 220 ? '…' : ''}</p>
    <div class="row-actions">
      <button class="btn btn-sm btn-ghost" data-edit-mail="${esc(p.id)}">Revisar</button>
      <button class="btn btn-sm btn-primary" data-draft-mail="${esc(p.id)}">Crear borrador</button>
      <button class="btn btn-sm btn-danger" data-send-mail="${esc(p.id)}">Enviar</button>
    </div>
  </div>`;
}

/* ---------------- MÁS ---------------- */

export function renderMore(c, tab = 'risks') {
  const body = $('moreBody');
  if (tab === 'risks') body.innerHTML = riskHeatmap(c.risks || []) + ((c.risks || []).length ? c.risks.map(riskRow).join('') : empty('Sin riesgos registrados.'));
  else if (tab === 'flagged') body.innerHTML = (c.flagged || []).length ? c.flagged.map(flaggedRow).join('') : empty('Sin correos con bandera pendientes.');
  else if (tab === 'history') body.innerHTML = historyBlock(c);
  else body.innerHTML = settingsBlock(c);
}

function riskHeatmap(risks) {
  const levels = ['HIGH', 'MEDIUM', 'LOW'];
  const cellCls = { HIGH: 'h', MEDIUM: 'm', LOW: 'l' };
  let html = '<div class="heat"><div class="axis">P / I</div>' + levels.map(l => `<div class="axis">${l}</div>`).join('');
  for (const p of levels) {
    html += `<div class="axis">${p}</div>`;
    for (const i of levels) {
      const n = risks.filter(r => r.probability === p && r.impact === i).length;
      const sev = (p === 'HIGH' && i !== 'LOW') || (i === 'HIGH' && p !== 'LOW') ? 'h' : (p === 'LOW' && i === 'LOW') ? 'l' : 'm';
      html += `<div class="cell ${n ? sev : ''}">${n || '·'}</div>`;
    }
  }
  return html + '</div>';
}

function riskRow(r) {
  return `<div class="row">
    <div class="row-top"><p class="row-title">${esc(r.title)}</p>${priorityTag(r.priority)}</div>
    <div class="row-meta">
      ${companyTag(r.company)}<span class="tag">${esc(r.category)}</span>
      <span>Prob: ${esc(r.probability)}</span><span>Impacto: ${esc(r.impact)}</span>
      <span>Dueño: ${esc(r.owner || '—')}</span>
      ${sourcesLine(r.sources)}
    </div>
    <p class="row-note">Mitigación: ${esc(r.mitigation || 'sin definir')}</p>
  </div>`;
}

function flaggedRow(f) {
  return `<div class="row">
    <div class="row-top"><p class="row-title">${esc(f.subject || '(sin asunto)')}</p><span class="tag">${esc(f.classification)}</span></div>
    <div class="row-meta">${companyTag(f.company)}<span>${esc(f.from)}</span><span>${fmtDate(f.date)}</span>
      ${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">abrir en Outlook</a>` : ''}</div>
    <p class="row-note">${esc(f.why || '')}</p>
    <p class="row-note"><b>Acción sugerida:</b> ${esc(f.suggested_action || '—')}</p>
    <div class="row-actions">
      <button class="btn btn-sm btn-ghost" data-flag-draft="${esc(f.id)}">Crear borrador</button>
      <button class="btn btn-sm btn-ghost" data-flag-action="${esc(f.id)}">Convertir en acción CEO</button>
      <button class="btn btn-sm btn-ghost" data-flag-close="${esc(f.message_id || f.id)}">Cerrar bandera</button>
    </div>
  </div>`;
}

function historyBlock(c) {
  const evo = c.evolution || {};
  const counts = evolutionSummary(evo);
  const chips = Object.entries(counts).map(([k, v]) => `<span class="pill ${k === 'WORSENED' ? 'bad' : k === 'IMPROVED' ? 'ok' : ''}">${k} ${v}</span>`).join('');
  const groups = ['risks', 'decisions', 'critical_outcomes', 'delegated_actions'].map(k => {
    const rows = (evo[k] || []).map(r => `<div class="row-meta"><span class="tag ${r.change === 'WORSENED' ? 'p0' : r.change === 'IMPROVED' ? '' : ''}">${esc(r.change)}</span><span>${esc(r.title)}</span></div>`).join('');
    return `<div class="row"><p class="row-title">${esc(k)}</p>${rows || '<p class="row-note">sin cambios</p>'}</div>`;
  }).join('');
  return `<div class="card"><div class="card-head"><h2>Evolución vs. snapshot anterior</h2></div><div class="chips">${chips}</div></div>${groups}
    <div class="row"><p class="row-title">Snapshots</p>
      <p class="row-note">Comparado con: ${esc(evo.compared_with || 'sin snapshot previo')}</p>
      <p class="row-note">El histórico completo vive en el repo: data/weekly, data/monthly, data/snapshots.</p></div>`;
}

function settingsBlock(c) {
  const m = c.meta || {};
  return `<div class="row">
      <p class="row-title">Estado del sistema</p>
      <div class="row-meta">
        <span>Última actualización: ${fmtDateTime(m.generated_at)}</span>
        <span>Semana: ${esc(m.week || '—')}</span>
        <span>Motor: ${esc(m.provider || '—')} ${esc(m.model || '')}</span>
        <span>${m.partial_sync ? 'PARTIAL SYNC' : 'Sincronización completa'}</span>
      </div>
      <p class="row-note">Correos: ${m.counts?.emails_in ?? 0} recibidos · ${m.counts?.emails_out ?? 0} enviados · ${m.counts?.flagged ?? 0} con bandera ·
      ${m.counts?.events ?? 0} eventos · ${m.counts?.teams_messages ?? 0} mensajes Teams · ${m.counts?.read_meetings ?? 0} reuniones Read AI</p>
    </div>
    <div class="row">
      <p class="row-title">Cuenta</p>
      <div class="row-actions">
        <button class="btn btn-sm btn-ghost" id="btnSignOut">Cerrar sesión Microsoft</button>
        <button class="btn btn-sm btn-ghost" id="btnDryRun">Actualizar sin guardar</button>
      </div>
    </div>`;
}

/* ---------------- MES / AÑO ---------------- */

export function renderYearView(annual) {
  const list = annual?.objectives || [];
  if (!list.length) return empty('Sin scorecard anual.');
  return list.map(o => {
    const expected = expectedProgress(o);
    const actual = o.progress ?? null;
    const variance = (actual !== null && expected !== null) ? Math.round((actual - expected) * 10) / 10 : null;
    return `<div class="row">
      <div class="row-top"><p class="row-title">${esc(o.title)}</p>${statusPill(o.status)}</div>
      <div class="row-meta">
        ${companyTag(o.company)}
        <span>Meta: ${fmtNum(o.target)} ${esc(o.unit || '')}</span>
        <span>Actual: ${fmtNum(o.current)}</span>
        <span>Esperado hoy: ${expected ?? '—'}%</span>
        <span>Variación: ${variance === null ? '—' : `${variance}%`}</span>
      </div>
      ${bar(actual ?? 0, variance !== null && variance < -10 ? 'bad' : variance !== null && variance < 0 ? 'warn' : 'ok')}
    </div>`;
  }).join('');
}

function expectedProgress(o) {
  if (!o.deadline) return null;
  const year = new Date(o.deadline).getFullYear();
  const start = new Date(`${year}-01-01`).getTime();
  const end = new Date(o.deadline).getTime();
  const now = Date.now();
  if (now <= start) return 0;
  if (now >= end) return 100;
  return Math.round(((now - start) / (end - start)) * 1000) / 10;
}

/* ---------------- BÚSQUEDA ---------------- */

export function renderSearch(c, q) {
  const query = String(q || '').toLowerCase().trim();
  if (query.length < 2) return empty('Escribe al menos dos caracteres.');
  const buckets = [
    ['Objetivos', (c.annual?.objectives || []).concat(c.monthly?.objectives || []), o => `${o.title} ${o.notes || ''}`],
    ['Resultados', c.critical_outcomes || [], o => `${o.title} ${o.expected_result}`],
    ['Decisiones', c.decisions || [], d => `${d.decision} ${d.recommendation} ${d.impact}`],
    ['Acciones', c.my_actions || [], a => `${a.action} ${a.expected_result}`],
    ['Delegaciones', c.delegated_actions || [], d => `${d.activity} ${d.responsible} ${d.expected_result}`],
    ['Riesgos', c.risks || [], r => `${r.title} ${r.mitigation}`],
    ['Banderas', c.flagged || [], f => `${f.subject} ${f.from} ${f.why}`]
  ];
  let html = '';
  for (const [label, list, textOf] of buckets) {
    const hits = (list || []).filter(i => textOf(i).toLowerCase().includes(query));
    if (!hits.length) continue;
    html += `<div class="card"><div class="card-head"><h2>${esc(label)}</h2><span class="pill">${hits.length}</span></div>` +
      hits.map(h => `<div class="row"><p class="row-title">${esc(h.title || h.decision || h.activity || h.action || h.subject)}</p>
        <div class="row-meta">${companyTag(h.company)}<span>${fmtDate(h.deadline || h.date)}</span></div></div>`).join('') + '</div>';
  }
  return html || empty('Sin resultados.');
}
