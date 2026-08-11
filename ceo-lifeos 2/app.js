// CEO LifeOS — entrada de la aplicación.

import { initAuth, isSignedIn, signIn, signOut } from './src/js/auth.js';
import { loadCurrent, loadJson, writeCache } from './src/js/store.js';
import { normalizeCurrent } from './src/js/schema.js';
import { runSync } from './src/js/sync.js';
import { renderHome, renderObjectives, renderFocus, renderDelegate, renderMore, renderYearView, renderSearch } from './src/js/ui/render.js';
import { toast, openModal, closeModal, esc } from './src/js/ui/components.js';
import { createSelectedEvents, openEmailEditor, createDraft, sendWithConfirm, closeFlag, delegationToEmail } from './src/js/ui/approvals.js';

const $ = id => document.getElementById(id);
const state = { current: null, view: 'home', otab: 'year', mtab: 'risks', offline: false };

boot();

async function boot() {
  registerServiceWorker();

  const demo = new URLSearchParams(location.search).get('demo') === '1';
  const { data, offline } = demo
    ? { data: await loadJson('/data/demo.json'), offline: false }
    : await loadCurrent();
  state.current = normalizeCurrent(data || {});
  state.offline = offline;
  state.demo = demo;

  try {
    await initAuth();
  } catch (e) {
    console.warn('auth', e.message);
    toast(e.message, true);
  }

  $('boot').hidden = true;
  document.querySelector('.topbar').hidden = false;
  $('app').hidden = false;
  $('tabbar').hidden = false;

  wireEvents();
  paint();

  if (!isSignedIn()) {
    openModal('Conecta Microsoft 365', `
      <p class="row-note">LifeOS lee Outlook, Calendario y Teams con tu propia cuenta. Los permisos son delegados: nada se envía ni se crea sin tu aprobación.</p>
      <p class="row-note">${state.current?.meta?.generated_at ? 'Mientras tanto ves el último estado guardado.' : 'Aún no hay estado guardado.'}</p>
    `, [
      { label: 'Ahora no', onClick: close => close() },
      { label: 'Iniciar sesión', variant: 'btn-primary', onClick: () => signIn() }
    ]);
  }
}

function paint() {
  const c = state.current;
  const m = c.meta || {};
  $('lastSync').textContent = m.generated_at
    ? `${new Date(m.generated_at).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}${m.partial_sync ? ' · parcial' : ''}${state.offline ? ' · offline' : ''}`
    : 'Sin sincronizar';

  renderHome(c);
  renderObjectives(c, state.otab);
  renderFocus(c);
  renderDelegate(c);
  renderMore(c, state.mtab);

  if (state.view === 'objectives' && state.otab === 'year') {
    loadJson(`/data/annual/${new Date().getFullYear()}.json`).then(annual => {
      if (!annual) return;
      state.current.annual = annual;
      $('objectivesBody').innerHTML = renderYearView(annual);
    }).catch(() => {});
  }
}

function show(view) {
  state.view = view;
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.dataset.view !== view; });
  document.querySelectorAll('.tabbar-btn').forEach(b => b.classList.toggle('is-active', b.dataset.nav === view));
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  paint();
}

function wireEvents() {
  document.querySelectorAll('.tabbar-btn').forEach(b => b.onclick = () => show(b.dataset.nav));

  document.querySelectorAll('[data-otab]').forEach(t => t.onclick = () => {
    state.otab = t.dataset.otab;
    document.querySelectorAll('[data-otab]').forEach(x => x.classList.toggle('is-active', x === t));
    if (state.otab === 'year') { $('objectivesBody').innerHTML = renderYearView(state.current.annual); }
    else renderObjectives(state.current, state.otab);
  });

  document.querySelectorAll('[data-mtab]').forEach(t => t.onclick = () => {
    state.mtab = t.dataset.mtab;
    document.querySelectorAll('[data-mtab]').forEach(x => x.classList.toggle('is-active', x === t));
    renderMore(state.current, state.mtab);
    wireSettings();
  });

  $('btnRefresh').onclick = () => refresh({ save: true });
  $('btnCloseModal').onclick = closeModal;
  $('btnCloseSync').onclick = () => { $('syncOverlay').hidden = true; };
  $('btnAccount').onclick = () => { show('more'); state.mtab = 'settings'; document.querySelectorAll('[data-mtab]').forEach(x => x.classList.toggle('is-active', x.dataset.mtab === 'settings')); renderMore(state.current, 'settings'); wireSettings(); };

  $('btnSearch').onclick = () => {
    $('searchOverlay').hidden = false;
    $('searchInput').value = '';
    $('searchResults').innerHTML = '';
    $('searchInput').focus();
  };
  $('searchOverlay').onclick = e => { if (e.target.id === 'searchOverlay') $('searchOverlay').hidden = true; };
  $('searchInput').oninput = e => { $('searchResults').innerHTML = renderSearch(state.current, e.target.value); };

  $('btnCreateEvents').onclick = async () => {
    await createSelectedEvents(state.current);
    persistLocal();
  };

  // Delegación de eventos para filas renderizadas dinámicamente.
  document.addEventListener('click', async e => {
    const t = e.target.closest('button');
    if (!t) return;

    if (t.dataset.genEmail) {
      const d = (state.current.delegated_actions || []).find(x => x.id === t.dataset.genEmail);
      if (!d) return;
      const proposal = delegationToEmail(d);
      state.current.email_proposals = [...(state.current.email_proposals || []).filter(p => p.id !== proposal.id), proposal];
      persistLocal();
      openEmailEditor(proposal, () => { persistLocal(); renderDelegate(state.current); });
      show('delegate');
    }

    if (t.dataset.editMail) {
      const p = findMail(t.dataset.editMail);
      if (p) openEmailEditor(p, () => { persistLocal(); renderDelegate(state.current); });
    }
    if (t.dataset.draftMail) {
      const p = findMail(t.dataset.draftMail);
      if (p) await createDraft(p, () => { persistLocal(); renderDelegate(state.current); });
    }
    if (t.dataset.sendMail) {
      const p = findMail(t.dataset.sendMail);
      if (p) sendWithConfirm(p, () => { persistLocal(); renderDelegate(state.current); });
    }

    if (t.dataset.flagDraft) {
      const f = (state.current.flagged || []).find(x => x.id === t.dataset.flagDraft);
      if (!f) return;
      const proposal = {
        id: `mail-${f.id}`, company: f.company, to: f.from, cc: '',
        subject: `RE: ${f.subject}`, body: `${f.suggested_action || ''}\n\n`, status: 'PENDING', related_source: { type: 'email', id: f.message_id, url: f.url }
      };
      state.current.email_proposals = [...(state.current.email_proposals || []).filter(p => p.id !== proposal.id), proposal];
      persistLocal();
      openEmailEditor(proposal, () => { persistLocal(); renderDelegate(state.current); });
    }

    if (t.dataset.flagAction) {
      const f = (state.current.flagged || []).find(x => x.id === t.dataset.flagAction);
      if (!f) return;
      if ((state.current.my_actions || []).length >= 7) return toast('Ya tienes 7 acciones personales. Cierra o delega una antes.', true);
      state.current.my_actions.push({
        id: `act-${Date.now()}`, company: f.company, priority: 'P1', action: f.suggested_action || f.subject,
        type: 'DECIDIR', expected_result: '', deadline: '', estimated_hours: 1, owner: 'Francisco',
        sources: [{ type: 'email', id: f.message_id, url: f.url }], incomplete: true, incomplete_fields: ['fecha', 'métrica']
      });
      persistLocal();
      toast('Acción CEO creada. Falta fecha y métrica.');
      renderFocus(state.current);
    }

    if (t.dataset.flagClose) {
      const ok = await closeFlag(t.dataset.flagClose);
      if (ok) {
        state.current.flagged = (state.current.flagged || []).filter(f => (f.message_id || f.id) !== t.dataset.flagClose);
        persistLocal();
        renderMore(state.current, 'flagged');
      }
    }
  });

  window.addEventListener('online', () => toast('Conexión restablecida.'));
  window.addEventListener('offline', () => toast('Sin conexión: se muestra el último estado guardado.', true));
}

function wireSettings() {
  const out = $('btnSignOut');
  if (out) out.onclick = () => signOut();
  const dry = $('btnDryRun');
  if (dry) dry.onclick = () => refresh({ save: false });
}

function findMail(id) {
  return (state.current.email_proposals || []).find(p => p.id === id);
}

function persistLocal() {
  writeCache(state.current);
}

/* ---------------- ACTUALIZAR ---------------- */

async function refresh({ save }) {
  if (!isSignedIn()) { await signIn(); return; }
  const overlay = $('syncOverlay');
  const list = $('syncSteps');
  list.innerHTML = '';
  $('syncStatus').textContent = 'Ejecutando…';
  $('btnCloseSync').hidden = true;
  overlay.hidden = false;

  const nodes = new Map();
  const onStep = (label, state_, detail) => {
    let li = nodes.get(label);
    if (!li) {
      li = document.createElement('li');
      li.innerHTML = `<b>›</b><span></span>`;
      list.appendChild(li);
      nodes.set(label, li);
    }
    li.className = state_ === 'done' ? 'done' : state_ === 'fail' ? 'fail' : '';
    li.querySelector('b').textContent = state_ === 'done' ? '✓' : state_ === 'fail' ? '✕' : '›';
    li.querySelector('span').textContent = detail ? `${label} ${detail}` : label;
  };

  try {
    const current = await runSync(onStep, { save });
    state.current = current;
    state.offline = false;
    paint();
    $('syncStatus').textContent = current.meta?.partial_sync
      ? 'PARTIAL SYNC: algunas fuentes fallaron. Revisa Ajustes.'
      : 'Listo. Estado actualizado.';
  } catch (e) {
    console.error(e);
    $('syncStatus').textContent = e.message;
  } finally {
    $('btnCloseSync').hidden = false;
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(e => console.warn('SW', e));
}

// Expuesto para depuración manual desde la consola.
window.LifeOS = { state, refresh, esc };
