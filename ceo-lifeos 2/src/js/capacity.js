// Capacidad ejecutiva: horas disponibles vs reuniones vs trabajo propio propuesto.
// Regla dura: máximo 70% comprometido, 30% de buffer.

import { LIMITS } from './config.js';

const WORK_START = 8;   // 8:00
const WORK_END = 18;    // 18:00
const LUNCH = 1;        // 1 hora
const HOURS_PER_DAY = (WORK_END - WORK_START) - LUNCH; // 9h

export function weekBounds(ref = new Date()) {
  const d = new Date(ref);
  const day = (d.getDay() + 6) % 7; // lunes = 0
  const monday = new Date(d); monday.setDate(d.getDate() - day); monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 7);
  return { start: monday, end: sunday };
}

export function isoWeek(ref = new Date()) {
  const d = new Date(Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Horas laborales restantes de la semana desde ahora. */
export function remainingCapacityHours(now = new Date()) {
  const { end } = weekBounds(now);
  let hours = 0;
  const cursor = new Date(now);
  while (cursor < end) {
    const dow = cursor.getDay();
    if (dow >= 1 && dow <= 5) {
      const dayStart = new Date(cursor); dayStart.setHours(WORK_START, 0, 0, 0);
      const dayEnd = new Date(cursor); dayEnd.setHours(WORK_END, 0, 0, 0);
      const from = cursor > dayStart ? cursor : dayStart;
      if (from < dayEnd) hours += Math.max(0, (dayEnd - from) / 36e5 - LUNCH * (from <= dayStart ? 1 : 0));
    }
    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(0, 0, 0, 0);
  }
  return Math.round(hours * 10) / 10;
}

export function meetingHoursThisWeek(events = [], now = new Date()) {
  const { start, end } = weekBounds(now);
  return Math.round(
    events
      .filter(e => e.start && !e.isAllDay)
      .filter(e => { const s = new Date(e.start); return s >= now && s >= start && s < end; })
      .reduce((sum, e) => sum + (e.hours || 0), 0) * 10
  ) / 10;
}

export function proposedWorkHours(myActions = []) {
  return Math.round(myActions.reduce((s, a) => s + (Number(a.estimated_hours) || 1), 0) * 10) / 10;
}

/**
 * @returns {{capacity_hours, meeting_hours, ceo_work_hours, buffer_hours, used_pct, status}}
 */
export function computeCapacity({ events = [], myActions = [], now = new Date() } = {}) {
  const capacity = remainingCapacityHours(now);
  const meetings = meetingHoursThisWeek(events, now);
  const work = proposedWorkHours(myActions);
  const buffer = Math.round((capacity - meetings - work) * 10) / 10;
  const used = capacity > 0 ? (meetings + work) / capacity : 1;

  let status = 'FOCUSED';
  if (used > 0.9 || buffer < 0) status = 'OVERLOADED';
  else if (used > LIMITS.maxCapacityUse) status = 'AT_RISK';

  return {
    capacity_hours: capacity,
    meeting_hours: meetings,
    ceo_work_hours: work,
    buffer_hours: buffer,
    used_pct: Math.round(used * 1000) / 10,
    target_buffer_hours: Math.round(capacity * LIMITS.bufferTarget * 10) / 10,
    status
  };
}

export { HOURS_PER_DAY };
