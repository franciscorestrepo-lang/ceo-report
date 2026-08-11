# data/ — histórico ejecutivo

**Este repositorio es PÚBLICO.** Todo lo que quede commiteado en esta carpeta es legible por cualquiera,
y el historial de commits guarda incluso lo que se borre después. Antes de subir cualquier archivo aquí,
asume que lo está leyendo un competidor.

Protecciones activas:

- `REDACT_PII=true` enmascara correos, teléfonos y tokens en URL antes de cada commit
  (`netlify/functions/lib/redact.mjs`). No enmascara nombres de clientes, cifras ni contenido de decisiones.
- Solo las Netlify Functions escriben aquí, y únicamente bajo `data/**.json` (`isDataPath`).
  El código de la aplicación nunca se modifica de forma automática.

Si en algún momento quieres cerrar el acceso: cambia el repo a privado en GitHub y pon
`DATA_VISIBILITY=private`. El frontend ya cae automáticamente a `/api/data`, que lee con el token del
servidor. No hay que tocar código.

## Estructura

| Ruta | Contenido |
|---|---|
| `current.json` | Estado vigente. Siempre representa la foto actual. |
| `demo.json` | Datos ficticios para previsualizar la interfaz en `/?demo=1`. No se sobrescribe. |
| `annual/YYYY.json` | Scorecard anual por compañía. |
| `monthly/YYYY-MM.json` | Objetivos y cierre mensual. |
| `weekly/YYYY-Www.json` | Cierre semanal. |
| `snapshots/YYYY-MM-DD-HHmm.json` | Fotos completas para comparar evolución. |
