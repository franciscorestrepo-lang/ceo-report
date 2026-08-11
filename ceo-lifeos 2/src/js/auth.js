// Autenticación Microsoft Entra ID con MSAL Browser (Authorization Code + PKCE).
// No hay client secret en el navegador. Los tokens los administra MSAL.

import { GRAPH_SCOPES, loadRuntimeConfig } from './config.js';

let pca = null;
let account = null;

export async function initAuth() {
  const cfg = await loadRuntimeConfig();
  if (!cfg.microsoftClientId) {
    throw new Error('Falta MICROSOFT_CLIENT_ID en las variables de Netlify.');
  }
  if (!window.msal) throw new Error('MSAL no cargó (revisa la CSP o la red).');

  pca = new window.msal.PublicClientApplication({
    auth: {
      clientId: cfg.microsoftClientId,
      authority: `https://login.microsoftonline.com/${cfg.microsoftTenantId || 'common'}`,
      redirectUri: window.location.origin
    },
    cache: { cacheLocation: 'localStorage', storeAuthStateInCookie: false },
    system: { allowNativeBroker: false }
  });

  await pca.initialize();
  const result = await pca.handleRedirectPromise();
  if (result && result.account) account = result.account;
  if (!account) account = pca.getAllAccounts()[0] || null;
  if (account) pca.setActiveAccount(account);
  return account;
}

export function currentAccount() {
  return account;
}

export function isSignedIn() {
  return !!account;
}

export async function signIn() {
  if (!pca) await initAuth();
  // Redirect funciona mejor que popup dentro de una PWA standalone en iOS.
  await pca.loginRedirect({ scopes: GRAPH_SCOPES, prompt: 'select_account' });
}

export async function signOut() {
  if (!pca) return;
  await pca.logoutRedirect({ account });
}

/** Devuelve un access token válido para Graph. Silencioso cuando es posible. */
export async function getToken(scopes = GRAPH_SCOPES) {
  if (!pca) await initAuth();
  if (!account) {
    await signIn();
    throw new Error('Redirigiendo a inicio de sesión…');
  }
  try {
    const r = await pca.acquireTokenSilent({ scopes, account });
    return r.accessToken;
  } catch (e) {
    if (e instanceof window.msal.InteractionRequiredAuthError || /interaction_required|consent_required|login_required/i.test(String(e))) {
      await pca.acquireTokenRedirect({ scopes, account });
      throw new Error('Se requiere consentimiento. Redirigiendo…');
    }
    throw e;
  }
}
