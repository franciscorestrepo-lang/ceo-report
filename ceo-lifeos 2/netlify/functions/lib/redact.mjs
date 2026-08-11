// Redacción de datos sensibles antes de escribir en GitHub.
// Existe porque el repo de Francisco es PÚBLICO: todo lo que se commitea en data/
// queda visible para cualquiera, incluido el histórico de commits.
// Se activa con REDACT_PII=true.

const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE = /(?:\+?57[\s-]?)?(?:\(?\d{3}\)?[\s-]?)\d{3}[\s-]?\d{4}\b/g;
const URL_TOKEN = /([?&](?:token|key|sig|code|access_token)=)[^&\s"']+/gi;

export function isEnabled() {
  return String(process.env.REDACT_PII || '').toLowerCase() === 'true';
}

/** Enmascara conservando trazabilidad: juan.perez@cliente.com -> j***@c***.com */
export function maskEmail(email) {
  const [user, domain] = String(email).split('@');
  if (!domain) return '***';
  const [host, ...rest] = domain.split('.');
  const tld = rest.length ? `.${rest.join('.')}` : '';
  return `${user[0] || '*'}***@${host[0] || '*'}***${tld}`;
}

export function redactString(s) {
  return String(s)
    .replace(EMAIL, m => maskEmail(m))
    .replace(URL_TOKEN, '$1***')
    .replace(PHONE, '***-****');
}

/** Recorre el objeto completo. No toca claves, solo valores de texto. */
export function redactDeep(value) {
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map(redactDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactDeep(v);
    return out;
  }
  return value;
}

/** Aplica la redacción solo si REDACT_PII está activo. */
export function maybeRedact(content) {
  if (!isEnabled()) return content;
  const out = redactDeep(content);
  if (out && typeof out === 'object' && out.meta) out.meta.redacted = true;
  return out;
}
