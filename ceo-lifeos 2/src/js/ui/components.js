// Piezas de interfaz reutilizables.

export const COMPANY_LABEL = { ALLUP: 'AllUp', TEKY: 'Teky', SPORTS_CROWD: 'Sports Crowd', PERSONAL: 'Personal' };
const COMPANY_CLASS = { ALLUP: 'allup', TEKY: 'teky', SPORTS_CROWD: 'sports', PERSONAL: '' };

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fmtDate(d) {
  if (!d) return 'sin fecha';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return esc(d);
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
}

export function fmtDateTime(d) {
  if (!d) return '—';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return esc(d);
  return date.toLocaleString('es-CO', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function companyTag(c) {
  return `<span class="tag ${COMPANY_CLASS[c] || ''}">${esc(COMPANY_LABEL[c] || c || '—')}</span>`;
}

export function priorityTag(p) {
  const cls = p === 'P0' ? 'p0' : p === 'P1' ? 'p1' : '';
  return `<span class="tag ${cls}">${esc(p || 'P2')}</span>`;
}

export function statusPill(status) {
  const map = { ON_TRACK: 'ok', DONE: 'ok', AT_RISK: 'warn', OFF_TRACK: 'bad', FOCUSED: 'ok', OVERLOADED: 'bad' };
  const label = { ON_TRACK: 'En ruta', AT_RISK: 'En riesgo', OFF_TRACK: 'Fuera de ruta', DONE: 'Listo', FOCUSED: 'Con foco', OVERLOADED: 'Sobrecargado' };
  return `<span class="pill ${map[status] || ''}">${esc(label[status] || status || '—')}</span>`;
}

export function incompleteTag(item) {
  if (!item?.incomplete) return '';
  return `<span class="tag incomplete" title="Falta ${esc((item.incomplete_fields || []).join(', '))}">INCOMPLETO</span>`;
}

export function sourcesLine(sources = []) {
  if (!sources.length) return '';
  const labels = { email: 'correo', read: 'Read AI', teams: 'Teams', calendar: 'calendario', manual: 'manual' };
  const links = sources.slice(0, 4).map(s => s.url
    ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(labels[s.type] || s.type)}</a>`
    : esc(labels[s.type] || s.type));
  return `<span>Fuentes: ${links.join(' · ')}</span>`;
}

export function empty(text) {
  return `<div class="empty">${esc(text)}</div>`;
}

export function bar(pct, tone = '') {
  const v = Math.max(0, Math.min(100, Number(pct) || 0));
  return `<div class="bar ${tone}"><i style="width:${v}%"></i></div>`;
}

let toastTimer = null;
export function toast(msg, bad = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast${bad ? ' bad' : ''}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
}

export function openModal(title, bodyHtml, footButtons = []) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  const foot = document.getElementById('modalFoot');
  foot.innerHTML = '';
  for (const b of footButtons) {
    const btn = document.createElement('button');
    btn.className = `btn ${b.variant || 'btn-ghost'}`;
    btn.textContent = b.label;
    btn.onclick = () => b.onClick(closeModal);
    foot.appendChild(btn);
  }
  document.getElementById('modal').hidden = false;
}

export function closeModal() {
  document.getElementById('modal').hidden = true;
}

export function confirmModal(title, text, onYes, yesLabel = 'Confirmar') {
  openModal(title, `<p class="row-note">${esc(text)}</p>`, [
    { label: 'Cancelar', onClick: close => close() },
    { label: yesLabel, variant: 'btn-primary', onClick: close => { close(); onYes(); } }
  ]);
}
