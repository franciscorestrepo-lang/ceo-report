# CEO LifeOS

Sistema operativo ejecutivo para un CEO multicompañía. No es un gestor de tareas: es un sistema de
**claridad, decisión y delegación**. Responde en menos de dos minutos qué hay que lograr este año, este
mes y esta semana, qué le toca a Francisco personalmente y qué debe salir de sus manos.

Compañías tratadas por separado, sin mezclar clientes ni métricas: **AllUp** (CEO/CCO), **Teky**
(CPO/CTO), **Sports Crowd** (COO/CTO) y **Personal**.

---

## 1. Arquitectura

```
Navegador (PWA, sin build)                Netlify Functions (secretos)        Servicios
─────────────────────────                 ────────────────────────────        ─────────
index.html / app.js                       /api/config                         Microsoft Graph
  ├── MSAL PKCE ──────── token delegado ──────────────────────────────────►   (mail, calendario,
  ├── src/js/graph.js    lee Outlook/Teams directo con el token del usuario     Teams, escrituras)
  ├── src/js/normalize   arma el bundle
  ├── src/js/sync.js ──► /api/read-ai ────────────────────────────────────►   Read AI
  │                 └──► /api/analyze ────────────────────────────────────►   OpenAI | Anthropic
  ├── src/js/dedupe      deduplicación semántica
  ├── src/js/capacity    carga ejecutiva y buffer
  ├── src/js/evolution   NEW / IMPROVED / WORSENED / UNCHANGED / CLOSED
  └── src/js/store  ───► /api/github-save ────────────────────────────────►   GitHub (histórico)

Lunes 08:00 Bogotá:  scheduled-refresh ──► sync.mjs ──► Graph app-only + Read AI + IA + GitHub
```

Decisiones de diseño:

- **Sin bundler, sin framework.** ES Modules nativos. Lo que ves en el repo es lo que corre en el
  navegador. Menos superficie de mantenimiento y cero build que se rompa.
- **El token de Microsoft vive solo en el navegador** (MSAL, PKCE). Ninguna clave de OpenAI, Anthropic,
  Read AI o GitHub llega al cliente: viven en Netlify.
- **Software y datos separados.** El código no se regenera cada semana; `data/` sí.
- **Nada se ejecuta sin aprobación.** Crear eventos y enviar correos exigen clic explícito, y enviar
  exige además una confirmación secundaria.

### Archivos

```
index.html  styles.css  app.js  sw.js  manifest.webmanifest  netlify.toml  package.json
src/js/       config auth graph normalize dedupe schema capacity evolution store sync
src/js/ui/    components render approvals
netlify/functions/        config  read-ai  analyze  github-save  data  sync  scheduled-refresh
netlify/functions/lib/    providers  prompt  github  readai  graph-app  redact  http
schemas/      current.schema.json
data/         current.json  demo.json  annual/  monthly/  weekly/  snapshots/
scripts/      build-check  test  validate-data  ui-smoke
icons/        icon-192  icon-512  icon-512-maskable
```

---

## 2. Puesta en marcha rápida

```bash
git clone https://github.com/franciscorestrepo-lang/ceo-report.git
cd ceo-lifeos
npm test              # 29 pruebas, sin dependencias
npm run build         # verifica que todo compile
npx netlify dev       # http://localhost:8888
```

Para ver la interfaz sin conectar nada: **`http://localhost:8888/?demo=1`** (datos ficticios).

---

## 3. Microsoft Entra ID

Portal: **Azure Portal → Microsoft Entra ID → App registrations → New registration**.

1. **Name:** `CEO LifeOS`
2. **Supported account types:** *Accounts in this organizational directory only (single tenant)*
3. **Redirect URI:** plataforma **Single-page application (SPA)** →
   `https://<tu-sitio>.netlify.app`
   Agrega también `http://localhost:8888` para desarrollo.
   ⚠️ Debe ser SPA, no Web. En "Web" el flujo PKCE falla con `AADSTS9002326`.
4. Copia **Application (client) ID** → `MICROSOFT_CLIENT_ID`
   y **Directory (tenant) ID** → `MICROSOFT_TENANT_ID`.

### 3.1 Permisos delegados (sesión del navegador)

**API permissions → Add a permission → Microsoft Graph → Delegated permissions**:

| Permiso | Para qué |
|---|---|
| `User.Read` | identidad del usuario |
| `Mail.Read` | bandeja y enviados de 30 días |
| `Mail.ReadWrite` | crear borradores y cerrar banderas |
| `Mail.Send` | enviar el borrador aprobado |
| `Calendars.Read` | calendario ±30 días |
| `Calendars.ReadWrite` | crear los bloques aprobados |
| `Chat.Read` | chats de Teams |
| `ChannelMessage.Read.All` | mensajes de canales |
| `Team.ReadBasic.All` | listar equipos |
| `Channel.ReadBasic.All` | listar canales |

`ChannelMessage.Read.All`, `Team.ReadBasic.All` y `Channel.ReadBasic.All` requieren
**Grant admin consent** desde la misma pantalla.

### 3.2 Permisos de aplicación — refresh de los lunes (HABILITADO)

El refresh programado corre sin navegador, así que no hay token delegado. Requiere app-only:

1. **Certificates & secrets → New client secret** → copia el *Value* (no el Secret ID) →
   `MICROSOFT_CLIENT_SECRET`. Anota la fecha de vencimiento: **cuando expire, el refresh de los lunes
   se cae en silencio.**
2. **API permissions → Add a permission → Microsoft Graph → Application permissions**:
   `Mail.Read`, `Calendars.Read`, `User.Read.All`.
3. **Grant admin consent** (obligatorio).
4. `MICROSOFT_USER_ID` = el UPN de Francisco (`francisco@dominio.com`) o su objectId.

**Recomendado:** limita el alcance con una *Application Access Policy* en Exchange Online para que la
app solo pueda leer ese buzón y no toda la organización:

```powershell
New-ApplicationAccessPolicy -AppId <MICROSOFT_CLIENT_ID> `
  -PolicyScopeGroupId lifeos-scope@tudominio.com `
  -AccessRight RestrictAccess -Description "CEO LifeOS solo buzón del CEO"
```

**Limitación conocida:** los mensajes de Teams en modo app-only caen bajo *Protected APIs* de Microsoft
y exigen una solicitud de acceso aparte. El refresh de los lunes trae correo, banderas, calendario y
Read AI; **Teams solo entra cuando Francisco pulsa Actualizar.** El dashboard lo reporta como
`PARTIAL SYNC` sin fallar.

---

## 4. Read AI

1. Genera la API key en la consola de Read AI → `READ_AI_API_KEY`.
2. **Verifica el endpoint contra tu tenant.** El valor por defecto es
   `https://api.read.ai/v1/meetings`; si tu cuenta expone otra ruta, cámbiala en
   `READ_AI_BASE_URL` / `READ_AI_MEETINGS_PATH` sin tocar código.
3. Prueba: `curl https://<tu-sitio>.netlify.app/api/read-ai?days=7`

El mapeo tolera varias formas de respuesta (`meetings`, `data`, `results`, `items`) y extrae summary,
action items, key questions, topics, participantes y `report_url`.

---

## 5. Motor de análisis

`AI_PROVIDER` decide el proveedor. **Por defecto queda `anthropic`** — cambiar a OpenAI es una sola
variable de entorno, sin tocar el frontend ni la lógica.

| Variable | Valor |
|---|---|
| `AI_PROVIDER` | `anthropic` \| `openai` |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | por defecto `claude-sonnet-5` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | por defecto `gpt-4o` |

El criterio del Chief of Staff vive en `netlify/functions/lib/prompt.mjs`. **Ese archivo es el cerebro:**
cambiarlo cambia cómo se prioriza toda la semana. Reglas duras que ya impone:

- Máximo 5 resultados críticos, 5 decisiones, 7 acciones personales.
- Acciones personales solo: decidir, aprobar, negociar, relacionarse, desbloquear, dirigir.
  Todo lo demás va a delegación.
- Toda iniciativa debe mover caja, margen, cliente, producto, riesgo, ejecución o tiempo futuro.
  Si no, se cuestiona.
- No inventa responsables: escribe `RESPONSABLE POR DEFINIR`.
- Lo que no tiene dueño, fecha o métrica se marca **INCOMPLETO** en la interfaz.

---

## 6. GitHub

Repositorio **público** por decisión de Francisco. Lee la sección 11 antes de la primera sincronización.

1. **Settings → Developer settings → Personal access tokens → Fine-grained tokens**
2. Repository access: solo `ceo-lifeos`. Permissions: **Contents: Read and write**.
3. `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_BRANCH=main`.

La función `github-save` **solo acepta rutas que cumplan `data/**.json`**. Un intento de escribir
`app.js` o `netlify/functions/*` se rechaza con 403. El código nunca se modifica automáticamente.

Formato de commit:

```
lifeos: weekly refresh 2026-W33
lifeos: manual refresh 2026-08-10 18:30
```

---

## 7. Netlify

1. **Add new site → Import an existing project** → conecta el repo.
2. Build command `npm run build`, publish directory `.`, functions `netlify/functions` (ya está en
   `netlify.toml`).
3. **Site settings → Environment variables**: carga todo lo de `.env.example`.
4. Deploy. Cada push a `main` despliega solo.

Funciones publicadas:

| Ruta | Qué hace |
|---|---|
| `/api/config` | configuración pública (client id, tenant, flags) |
| `/api/read-ai` | proxy de Read AI, oculta la key |
| `/api/analyze` | ejecuta el análisis ejecutivo |
| `/api/github-save` | commitea el histórico, solo bajo `data/` |
| `/api/data` | lee el estado por servidor (respaldo si el repo pasa a privado) |
| `/api/sync` | orquestación server-side |
| `scheduled-refresh` | lunes 08:00 Bogotá (`0 13 * * 1` UTC) |

El build **falla el deploy** si algún módulo no compila o si `data/current.json` rompe el contrato.

---

## 8. Uso diario

**Actualizar** ejecuta, mostrando cada paso: Outlook → banderas → calendario → Teams → Read AI →
normalización y deduplicación → análisis → histórico. Si una fuente falla, **no aborta**: marca
`PARTIAL SYNC` y sigue con el resto.

Navegación inferior: **Home · Objetivos · Foco · Delegar · Más**.

- **Home** — estado de la semana, medidor de carga ejecutiva, 5 resultados críticos, tarjetas por
  compañía, siguiente decisión, salud de fuentes.
- **Objetivos** — Año / Mes / Semana, con meta, actual, esperado a hoy y variación.
- **Foco** — solo acciones del CEO, calendario de la semana y bloques propuestos. Antes de crear un
  bloque se **revalida la disponibilidad** contra Graph: no se pisa ninguna reunión.
- **Delegar** — actividad, responsable, DoD, métrica, fecha y por qué se delega. *Generar correo* arma
  el borrador con todos esos campos. **Crear borrador** es la acción por defecto; **Enviar** pide
  confirmación secundaria.
- **Más** — riesgos con heatmap probabilidad × impacto, banderas clasificadas
  (`CEO_DECISION`, `DELEGATE`, `WAITING`, `FOLLOW_UP`, `CLOSE_FLAG`), evolución vs. snapshot anterior,
  ajustes y salud de fuentes.

Búsqueda global (⌕) sobre objetivos, resultados, decisiones, acciones, delegaciones, riesgos y banderas.

### Carga ejecutiva

Semana laboral 8:00–18:00 menos almuerzo, solo días hábiles, contando desde ahora.

| Estado | Cuándo |
|---|---|
| `FOCUSED` | ≤ 70% comprometido |
| `AT_RISK` | > 70% |
| `OVERLOADED` | > 90% o buffer negativo |

---

## 9. Instalar como PWA

**iPhone / iPad (Safari):** abre el sitio → **Compartir** → **Añadir a pantalla de inicio**.
Debe ser Safari; desde Chrome iOS no aparece la opción.

**Android (Chrome):** menú **⋮** → **Instalar aplicación**.

**Desktop (Chrome/Edge):** icono de instalar en la barra de direcciones.

Sin conexión muestra el último `current.json` disponible. Al volver la red, avisa.

---

## 10. Seguridad

- CSP estricta, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, HSTS.
- **Nunca** en `localStorage`: claves de OpenAI, Anthropic, Read AI o GitHub. Solo viven en Netlify.
  En `localStorage` hay dos cosas: los tokens que administra MSAL y la caché del último estado.
- El único secreto que existe en el navegador es el token delegado de Microsoft, y lo rota MSAL.
- Todo el HTML se escapa antes de renderizar (probado contra inyección en `ui-smoke`).
- `github-save` rechaza cualquier ruta fuera de `data/`.

---

## 11. ⚠️ El repositorio es público

Decisión tomada, pero deja constancia de lo que implica:

**`data/current.json` queda legible por cualquiera en internet, y el historial de commits conserva
todo lo que se borre después.** Ahí van nombres de clientes, asuntos de correo, decisiones pendientes,
riesgos de caja y compromisos. Es inteligencia comercial de AllUp, Teky y Sports Crowd en abierto.

Mitigación activa: `REDACT_PII=true` enmascara correos, teléfonos y tokens en URL antes de cada commit
(`j***@c***.com`). **No enmascara nombres de clientes, cifras ni el contenido de las decisiones**, y no
puede: si lo hiciera, el histórico dejaría de servir.

Si quieres cerrarlo después, son dos pasos y cero código:

1. GitHub → Settings → *Change repository visibility* → Private.
2. Netlify → `DATA_VISIBILITY=private`.

El frontend ya cae solo a `/api/data`, que lee con el token del servidor.

---

## 12. Pruebas

```bash
npm test                    # 29 pruebas: dedupe, contrato, capacidad, evolución, redacción, GitHub
npm run build               # sintaxis de 33 módulos + grafo de imports + JSON
npm run validate            # data/ contra el JSON Schema
npm i -D jsdom && node scripts/ui-smoke.mjs   # 14 pruebas de render sobre el HTML real
```

Resultado de la última corrida: **29/29**, **build OK**, **datos válidos**, **render 14/14**.

---

## 13. Troubleshooting

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Falta MICROSOFT_CLIENT_ID` | variable no cargada en Netlify | cárgala y **redeploy**: las variables se leen en build |
| `AADSTS9002326` | el redirect URI quedó como "Web" | recréalo como **Single-page application** |
| `AADSTS65001` | falta consentimiento | *Grant admin consent* en API permissions |
| Teams siempre en 0 | `ChannelMessage.Read.All` sin consentimiento de admin | pídelo; en app-only además requiere Protected APIs |
| El refresh del lunes no corre | secret vencido o `MICROSOFT_USER_ID` mal | revisa *Certificates & secrets* y los logs de la función |
| `Read AI 404` | la ruta cambió | ajusta `READ_AI_MEETINGS_PATH` |
| `El modelo no devolvió JSON válido` | modelo inexistente o key inválida | valida `ANTHROPIC_MODEL` / `OPENAI_MODEL` |
| `Rutas no permitidas` al guardar | se intentó escribir fuera de `data/` | es el guardarraíl funcionando |
| Los cambios no se ven en iOS | service worker cacheado | sube `VERSION` en `sw.js` y recarga |
| El dashboard sale vacío | nunca se ha sincronizado | pulsa **Actualizar**, o entra a `/?demo=1` |

---

## 14. Limitaciones conocidas

1. **Teams no entra en el refresh programado** (Protected APIs de Microsoft). Solo con Actualizar manual.
2. **El endpoint de Read AI está sin verificar** contra el tenant real. Es configurable, pero hay que
   confirmarlo antes de confiar en esa fuente.
3. **La deduplicación es léxica, no por embeddings** (normalización + Jaccard + contención, umbral 0.62).
   Cubre variaciones de redacción; no cubre paráfrasis completas. Subir el umbral genera duplicados;
   bajarlo fusiona cosas distintas.
4. **El costo por sincronización es real**: cada Actualizar manda ~30 días de correo, calendario, Teams y
   Read AI al modelo. `trimBundle` acota el volumen. Mide el gasto la primera semana.
5. **Los objetivos anuales están vacíos a propósito.** Todos los `target` vienen en `null` y marcados
   INCOMPLETO. No se inventó ni una cifra: hay que cargarlas en `data/annual/2026.json`.
6. **Un solo usuario.** No hay multiusuario ni roles.
7. **El secret de Entra vence.** Cuando expire, el refresh de los lunes falla en silencio salvo que
   revises los logs. Ponle recordatorio de calendario.
