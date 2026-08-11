import { json } from './lib/http.mjs';
import { activeProvider, activeModel } from './lib/providers.mjs';
import * as readai from './lib/readai.mjs';
import * as github from './lib/github.mjs';
import * as graphApp from './lib/graph-app.mjs';

export default async () => {
  let provider = 'unknown', model = 'unknown';
  try { provider = activeProvider(); model = activeModel(provider); } catch { /* variable mal puesta */ }

  return json({
    microsoftClientId: process.env.MICROSOFT_CLIENT_ID || '',
    microsoftTenantId: process.env.MICROSOFT_TENANT_ID || 'common',
    aiProvider: provider,
    aiModel: model,
    aiKeyConfigured: !!(process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY),
    readAiConfigured: readai.isConfigured(),
    githubConfigured: github.isConfigured(),
    scheduledSyncConfigured: graphApp.isConfigured()
  });
};

export const config = { path: '/api/config' };
