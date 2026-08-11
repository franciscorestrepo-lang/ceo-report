import { json, fail } from './lib/http.mjs';
import { getMeetings, isConfigured } from './lib/readai.mjs';

export default async (req) => {
  if (!isConfigured()) return fail('Read AI no está configurado (READ_AI_API_KEY).', 503);
  const url = new URL(req.url);
  const days = Math.min(Number(url.searchParams.get('days') || 30), 90);
  try {
    const meetings = await getMeetings({ days });
    return json({ meetings, count: meetings.length, days });
  } catch (e) {
    return fail(e.message, 502);
  }
};

export const config = { path: '/api/read-ai' };
