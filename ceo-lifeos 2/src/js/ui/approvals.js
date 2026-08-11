// Panel de aprobación. Nada se ejecuta sin clic explícito.
// Calendario: se revalida disponibilidad antes de crear. Correo: borrador por defecto.

import { getToken } from '../auth.js';
import * as graph from '../graph.js';
import { esc, toast, openModal, confirmModal } from './components.js';

/** Crea en Outlook los bloques seleccionados, saltando los que choquen. */
export async function createSelectedEvents(current) {
  const ids = [...document.querySelectorAll('[data-cal-id]:checked')].map(i => i.dataset.calId);
  if (!ids.length) return toast('Selecciona al menos un bloque.');

  const token = await getToken();
  const created = [], skipped = [], failed = [];

  for (const id of ids) {
    const p = (current.calendar_proposals || []).find(x => x.id === id);
    if (!p || !p.start || !p.end) { failed.push(id); continue; }
    try {
      const busy = await graph.hasConflict(token, new Date(p.start).toISOString(), new Date(p.end).toISOString());
      if (busy) { skipped.push(p.subject); continue; }
      await graph.createEvent(token, {
        subject: p.subject,
        body: `${p.body || ''}\n\nCreado desde CEO LifeOS · ${p.type}`,
        start: toLocalGraph(p.start),
        end: toLocalGraph(p.end),
        categories: [p.company, p.type].filter(Boolean)
      });
      created.push(p.subject);
      p.status = 'CREATED';
    } catch (e) {
      console.error(e);
      failed.push(p.subject);
    }
  }
  toast(`Creados ${created.length} · omitidos por choque ${skipped.length} · fallidos ${failed.length}`, failed.length > 0);
  return { created, skipped, failed };
}

/** Graph espera hora local sin zona cuando se envía timeZone aparte. */
function toLocalGraph(iso) {
  const d = new Date(iso);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
}

/** Editor de correo antes de crear borrador o enviar. */
export function openEmailEditor(proposal, onSaved) {
  openModal(`Correo · ${proposal.company || ''}`, `
    <label class="field">Para<input id="mailTo" value="${esc(proposal.to || '')}" placeholder="nombre@empresa.com" /></label>
    <label class="field">CC<input id="mailCc" value="${esc(proposal.cc || '')}" /></label>
    <label class="field">Asunto<input id="mailSubject" value="${esc(proposal.subject || '')}" /></label>
    <label class="field">Cuerpo<textarea id="mailBody">${esc(proposal.body || '')}</textarea></label>
  `, [
    { label: 'Cancelar', onClick: close => close() },
    {
      label: 'Guardar cambios', variant: 'btn-ghost', onClick: close => {
        applyEdits(proposal);
        onSaved?.(proposal);
        close();
      }
    },
    {
      label: 'Crear borrador', variant: 'btn-primary', onClick: async close => {
        applyEdits(proposal);
        close();
        await createDraft(proposal, onSaved);
      }
    }
  ]);
}

function applyEdits(p) {
  p.to = document.getElementById('mailTo').value.trim();
  p.cc = document.getElementById('mailCc').value.trim();
  p.subject = document.getElementById('mailSubject').value.trim();
  p.body = document.getElementById('mailBody').value;
}

export async function createDraft(proposal, onSaved) {
  if (!proposal.to) return toast('Falta el destinatario.', true);
  try {
    const token = await getToken();
    const draft = await graph.createDraft(token, proposal);
    proposal.status = 'DRAFTED';
    proposal.draft_id = draft.id;
    onSaved?.(proposal);
    toast('Borrador creado en Outlook.');
  } catch (e) {
    toast(`No se pudo crear el borrador: ${e.message}`, true);
  }
}

/** Enviar exige confirmación secundaria. */
export function sendWithConfirm(proposal, onSaved) {
  if (!proposal.to) return toast('Falta el destinatario.', true);
  confirmModal(
    'Enviar correo',
    `Se enviará a ${proposal.to} con el asunto "${proposal.subject}". Esta acción no se puede deshacer.`,
    async () => {
      try {
        const token = await getToken();
        let draftId = proposal.draft_id;
        if (!draftId) {
          const draft = await graph.createDraft(token, proposal);
          draftId = draft.id;
        }
        await graph.sendDraft(token, draftId);
        proposal.status = 'SENT';
        onSaved?.(proposal);
        toast('Correo enviado. Queda en Elementos enviados.');
      } catch (e) {
        toast(`No se pudo enviar: ${e.message}`, true);
      }
    },
    'Sí, enviar'
  );
}

export async function closeFlag(messageId) {
  try {
    const token = await getToken();
    await graph.completeFlag(token, messageId);
    toast('Bandera marcada como resuelta en Outlook.');
    return true;
  } catch (e) {
    toast(`No se pudo cerrar la bandera: ${e.message}`, true);
    return false;
  }
}

/** Convierte una delegación en un borrador de correo con DoD y fecha. */
export function delegationToEmail(d) {
  const body =
`Hola ${d.responsible},

Te delego esta actividad de ${d.company}:

Actividad: ${d.activity}
Resultado esperado: ${d.expected_result || 'por definir'}
Definición de terminado: ${d.definition_of_done || 'por definir'}
Métrica: ${d.metric || 'por definir'}
Fecha límite: ${d.deadline || 'por definir'}
${d.dependency ? `Dependencia: ${d.dependency}\n` : ''}
Si algo bloquea el avance, avísame antes de la fecha límite, no después.

Gracias,
Francisco`;
  return {
    id: `mail-${d.id}`,
    company: d.company,
    to: '',
    cc: '',
    subject: `[${d.company}] ${d.activity}`,
    body,
    related_delegation_id: d.id,
    status: 'PENDING'
  };
}
