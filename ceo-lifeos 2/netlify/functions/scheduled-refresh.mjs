// Refresh programado: lunes 08:00 America/Bogota = 13:00 UTC.
// Solo actualiza LifeOS. No envía correos. No crea eventos.

import { runServerSync } from './sync.mjs';

export default async () => {
  try {
    const current = await runServerSync({ save: true });
    console.log(`lifeos: weekly refresh ${current.meta.week} ok (partial=${current.meta.partial_sync})`);
  } catch (e) {
    console.error('lifeos: weekly refresh falló', e.message);
  }
  return new Response('ok');
};

export const config = { schedule: '0 13 * * 1' };
