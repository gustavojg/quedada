# Arquitectura

Resumen operativo de `docs/ARCHITECTURE.md` (fuente de verdad) y de los ADR de `docs/decisions/`.
Stack `node-hono-next`: un proceso Node 24 con Hono que sirve `/health`, `/api/*`, `/agents/*` (A2A), el SSE
y el export estático de Next (Astryx). SQLite en `DATA_DIR/app.db`. Un componente, un puerto.

## Capas y módulos
- `content/`: datos versionados validados con zod al arrancar: `personas/*.json`, `catalogo/<slug>.json`
  (40-60 planes), `voces/scripted.json`, `demo/ejemplo.json` (lo genera `pnpm demo:grabar`).
- `src/server.ts`, `src/app.ts` (`createApp(deps)`), `src/config.ts` (único que lee `process.env`),
  `src/db.ts` (migraciones), `src/log.ts`, `src/web.ts`, `src/security-headers.ts`.
- `src/shells.ts`: rutas dinámicas (`/mesa/<id>`, `/historial/<id>`, `/aprobar/<id>`, `/agentes/<id>`) →
  `index.html` del export; antes de `mountWeb()` y solo si la ruta no existe en el export (ADR 0006).
- `src/contenido/`: esquemas zod y carga; un fichero roto impide arrancar con «<fichero>: <campo>: <motivo>».
- `src/motor/`: **puro** (sin BD, red ni reloj; recibe `now` y semilla): prng (mulberry32), calendario,
  opciones, filtro, puntuación, combinar, umbral, votación, factibilidad, rechazo.
- `src/agentes/`: cerebro y proveedores (`Proveedor`; solo `scripted` en el MVP).
- `src/a2a/`: mensajes (zod y límites), card, servidor (`/agents/:id/*`), cliente (recibe `fetch`), tokens (HMAC).
- `src/moderador/`: negociación (máquina de rondas), guardia (revalida antes de cerrar), bus (SSE + tabla `evento`).
- `src/quedadas/`: repo, aprobación (enlaces, votos, reaperturas, cierre), `.ics`, texto para WhatsApp.
- `src/routes/` (`agentes`, `quedadas`, `eventos`, `aprobar`): un módulo por recurso `(deps) => Hono`,
  montado en `/api/<recurso>`. (ARCHITECTURE.md los llama `rutas/`; el stack usa `src/routes/`.)
- `web/src/app/`: páginas (`/`, `agentes/`, `agentes/nuevo/`, `agentes/editar/`, `nueva/`, `mesa/`,
  `historial/`, `aprobar/`). `web/src/ui/`: marco y composiciones de Astryx. `web/src/lib/`: código puro
  compartido (`api.ts`, `sse.ts`, `replay.ts`, `site.ts`).

## Límites
- Dependencias permitidas: `routes → quedadas/moderador → motor`, `a2a/servidor → agentes → motor`,
  `moderador → a2a/cliente`.
- **`src/moderador/**` nunca importa `src/agentes/**` ni `src/a2a/servidor.ts`** (test estático de imports).
- `src/motor/**` no importa BD, red, `Date.now()` ni `Math.random()`: el único azar es `prng.ts`.
- El servidor solo importa de `web/src/lib/` (módulos puros), nunca React/Next/Astryx.
- Rutas de API solo bajo `/api` (más `/health` y `/agents`), montadas antes de `mountWeb()`.
- Nada de server actions, route handlers ni middleware de Next: la lógica de servidor va en Hono.

## Contratos
- API REST: tabla de `docs/ARCHITECTURE.md` §5.1. Errores de validación 422 con `{campo, motivo}[]`.
- SSE `GET /api/quedadas/:id/eventos`: `id:` = `seq`; reenvía `seq > Last-Event-ID` (o `?desde=`) y luego en
  directo; el cliente deduplica por `seq` (ADR 0005).
- A2A (§5.2): card v1.x en `/agents/:id/.well-known/agent-card.json` (sin preferencias ni líneas rojas) y
  JSON-RPC en `POST /agents/:id/a2a` con `Authorization: Bearer <token de agente>`; cuerpo ≤ 16 KB (413),
  ≤ 300 mensajes por negociación. Ruta exacta y versión de `@a2a-js/sdk` las fija el spike.
  El Turno trae `quedada_id` (opcional) y, con él, el servidor responde con `participante.persona_json` (la
  persona congelada), no con la fila viva de `agente`; sin él (clientes antiguos) lee el agente vivo. La card
  pública sigue leyendo el agente vivo y sin preferencias. Un agente borrado a mitad de negociación sigue
  respondiendo en su quedada con el token de versión 1 (solo si la fila de `agente` no existe y hay copia en
  `participante`); sin `quedada_id` con participante, responde 401.
- Mensaje de agente = voz (≤ 3 frases, ≤ 280 car.) + parte estructurada (opción, puntuaciones, decisión),
  validada con zod en la frontera; lo inválido → evento `descartado`.
- Enlace de aprobación `BASE_URL/aprobar/<id>#t=<token>` (32 B aleatorios, SHA-256 en BD, 7 días) (ADR 0004).

## Datos
Migraciones aditivas solo en `MIGRATIONS` de `src/db.ts` (`CREATE TABLE IF NOT EXISTS` / `ALTER TABLE … ADD
COLUMN`, al final, nunca se editan). Nombres en español y snake_case; fechas en texto ISO; JSON en columnas
`*_json`.
- `meta(key PK, value)`: incluye `a2a_secret`.
- `agente(id PK, origen ejemplo|propio, plantilla, personalidad_json, preferencias_json, token_version, creado_el, actualizado_el)`.
- `quedada(id PK, sabado, semilla, max_rondas, estado, version_plan, reaperturas, plan_final_json, motivo_cierre, rapida, creada_el, cerrada_el)`.
  `motivo_cierre` ∈ acuerdo, votacion, sin_plan, sin_plan_reapertura, agente_no_responde, error_interno. Para
  ampliar el CHECK, `openDb` ejecuta tras `MIGRATIONS` el paso idempotente `ampliarCheckMotivoCierre`: reconstruye
  la tabla (foreign_keys OFF, `quedada_nueva`, copia, DROP, RENAME) y comprueba `foreign_key_check`. La
  negociación guarda `plan_final`, `version_plan`, estado y los eventos `plan_final` y `cierre` en una sola
  transacción; la cancelación por error interno guarda `motivo_cierre = 'error_interno'` junto a su `cierre`.
- `participante(PK quedada_id+agente_id, orden, local, persona_json congelada, temporales_json, token_hash, token_emitido_el)`.
  `persona_json` se copia al crear la quedada y la lee el servidor A2A cuando el Turno trae `quedada_id`; editar
  o borrar el agente no altera la transcripción. La reapertura conserva la copia (solo añade temporales F4).
- `evento(PK quedada_id+seq, tipo, ronda, version_plan, agente_id, payload_json, creado_el)`: el log de la
  negociación; la transcripción del historial es este log. Inserciones idempotentes por PK.
- `voto(PK quedada_id+agente_id+version_plan, decision si|no, motivos_json, comentario ≤ 140, via enlace|mesa, creado_el)`.
- Sin tabla de usuarios: una instalación local sin cuentas.

## Rutas críticas (risk: high)
Cambios en estas rutas SIEMPRE requieren aprobación humana (lista completa en `brain/risk-paths.txt`):
- `src/db.ts` (migraciones) y `src/config.ts`.
- Tokens y autorización: `src/a2a/tokens.ts`, `src/a2a/servidor.ts`, `src/quedadas/aprobacion.ts`,
  `src/routes/aprobar.ts`, `web/src/app/aprobar/`.
- Garantías: `src/motor/filtro.ts`, `src/motor/factibilidad.ts`, `src/motor/rechazo.ts`, `src/moderador/`.
- Logs (no deben filtrar tokens): `src/log.ts`. Cabeceras de seguridad: `src/security-headers.ts`.
- `brain/`, `package.json`, lockfile, `.github/`, `perf-budget.json`.
