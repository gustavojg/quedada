# Spike A2A sobre Hono (paso 0 del PRD, ADR 0002)

Fecha: 2026-11-28. Resultado: **funciona con el SDK oficial**, sin Express y sin cambiar Hono.

## Decisión

- SDK: **`@a2a-js/sdk` 1.3.0**, fijado sin `^` en `package.json` (licencia Apache-2.0; única dependencia
  propia: `jose`; `express`, `pg`, `grpc`… son *peer* opcionales y no se instalan).
- Se usa el **núcleo del SDK**, que no depende de Express: `DefaultRequestHandler` + `InMemoryTaskStore` +
  un `AgentExecutor` propio, y los transportes `JsonRpcTransportHandler` (v1.0) y
  `LegacyJsonRpcTransportHandler` (`@a2a-js/sdk/compat/v0_3/server`, v0.3). El adaptador
  `@a2a-js/sdk/server/express` no se importa.
- Hono solo hace de transporte en `src/a2a/servidor.ts`: comprueba `Authorization: Bearer`, limita el cuerpo
  a 16 KB (`hono/body-limit`), parsea el JSON y entrega el objeto al transporte del SDK. Es lo mismo que hace
  el adaptador Express del SDK (`jsonRpcHandler`), reescrito en ~40 líneas.
- No ha hecho falta el binding JSON-RPC mínimo propio.

## Rutas

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/agents/:id/.well-known/agent-card.json` | card v1.x (404 JSON si el agente no está en `agente`) |
| POST | `/agents/:id/a2a` | JSON-RPC 2.0 con `Authorization: Bearer <token de agente>` |
| * | `/agents/*` | 404 JSON (nunca cae en la web estática) |

Versión del protocolo, igual que el adaptador Express del SDK: cabecera `A2A-Version` ausente o `0.3` →
v0.3 (`message/send`); `1.0` → v1.0 (`SendMessage`). **El SDK 1.x llama `SendMessage` al método que en
v0.3 era `message/send`**; el servidor acepta los dos y el cliente del moderador (`src/a2a/cliente.ts`) habla
v1.0 (`SendMessage` + `A2A-Version: 1.0`), que es la versión que anuncia la card.

Errores: sin cabecera, esquema distinto de Bearer, token de otro agente, token alterado o agente inexistente
→ **401** `{"jsonrpc":"2.0","id":null,"error":{"code":-32001,"message":"No autorizado"}}` y
`WWW-Authenticate: Bearer`; cuerpo > 16 KB → **413** con error JSON-RPC; JSON ilegible → `-32700`; método
desconocido → `-32601` (lo genera el SDK). La autenticación va antes de leer el cuerpo. No se registran
cabeceras, cuerpos ni tokens; al contexto del SDK solo llega la versión pedida, no las cabeceras.

El ejecutor del spike responde a cada turno con un mensaje fijo de texto (`RESPUESTA_FIJA`); la voz y la
decisión (`scripted`) llegan en el corte 1.

## Lo demostrado y el test que lo prueba

1. **Card v1.x sin datos personales** — `src/a2a/card.test.ts`: para las 4 personas, `name`, `version`,
   `supportedInterfaces[0].url = BASE_URL/agents/<id>/a2a`, skill `negociar-quedada`, esquema bearer; el JSON
   no tiene claves `preferencias`, `lineas_rojas`, `presupuesto`, `franjas`, `intereses`, `terquedad`,
   `muletillas` ni `color`, ni el presupuesto, las muletillas o los intereses de la persona; la
   `description` es una frase fija por tono.
2. **Dos agentes bajo `/agents/<id>/` en un puerto y un tercero en otro, resueltos por URL base con
   prefijo** — `src/a2a/integracion.test.ts`: la app real en el puerto 0 (lucia, marcos…) y otro Hono en
   otro puerto 0 con `a2aRoutes` montado bajo `/ext/agents`; el cliente resuelve las 3 cards por URL base
   (`http://127.0.0.1:<p>`, con `/` final y `http://127.0.0.1:<q>/ext/`). También sin sockets con
   `fetch = (req) => app.fetch(req)`.
3. **Tarea con token válido responde; sin token o con token malo, 401** — `src/a2a/servidor.test.ts`
   (v1.0 y v0.3, 401 en todos los casos, 413, -32700, -32601) y `src/a2a/integracion.test.ts` (el cliente
   lanza `NoAutorizado`; un `fetch` espía comprueba que el token va solo en `Authorization`, nunca en la URL
   ni en el cuerpo).
4. **Un fichero de persona roto impide arrancar con fichero y campo** — `src/contenido/cargar.test.ts`
   (`ana.json: personalidad.terquedad: …`, línea roja desconocida, franja invertida, JSON ilegible, `id`
   distinto del fichero). `createApp` llama a `cargarPersonas()` y el error se propaga, así que la app no
   arranca.

Comprobado también a mano: `pnpm start` y
`GET http://127.0.0.1:3000/agents/lucia/.well-known/agent-card.json` → 200 con la card.

## Campos de la card v1.x confirmados contra `@a2a-js/sdk` 1.3.0

La card se construye con el tipo `AgentCard` del SDK y se serializa con `AgentCard.toJSON` (JSON de proto3,
la forma de cable), en `src/a2a/card.ts`:

```json
{
  "name": "Lucía",
  "description": "Agente con muchas ganas de planes: propone con alegría y cede con facilidad.",
  "supportedInterfaces": [{ "url": "http://127.0.0.1:3000/agents/lucia/a2a", "protocolBinding": "JSONRPC", "protocolVersion": "1.0" }],
  "version": "0.1.0",
  "capabilities": { "streaming": false, "pushNotifications": false },
  "securitySchemes": { "bearer": { "httpAuthSecurityScheme": { "description": "…", "scheme": "Bearer" } } },
  "securityRequirements": [{ "schemes": { "bearer": {} } }],
  "defaultInputModes": ["text/plain", "application/json"],
  "defaultOutputModes": ["text/plain", "application/json"],
  "skills": [{ "id": "negociar-quedada", "name": "Negociar una quedada", "description": "…", "tags": ["quedada", "negociacion"] }]
}
```

- `supportedInterfaces[].protocolBinding` (`JSONRPC` | `GRPC` | `HTTP+JSON`) y `protocolVersion` (`"1.0"`,
  constante `A2A_PROTOCOL_VERSION` del SDK): confirmados, como en ARCHITECTURE §4.2.
- Seguridad: en v1.x el campo es **`securityRequirements`** (lista de `{schemes: {<nombre>: {list: [...]}}}`),
  no `security` de v0.3; el esquema bearer es `securitySchemes.<nombre>.httpAuthSecurityScheme.scheme =
  "Bearer"`. `toJSON` omite la lista de scopes vacía (`{}`).
- Ruta de la card: `AGENT_CARD_PATH = ".well-known/agent-card.json"` del SDK.

## Licencias

`pnpm test:licencias` (`scripts/licencias.ts` + `src/licencias.ts`) sale con 0 con el SDK añadido. Dos
dependencias **anteriores al spike**, transitivas de `next` en `web`, están fuera de la lista blanca y van
como excepciones explícitas (paquete y licencia exactos) en `EXCEPCIONES` de `src/licencias.ts`, pendientes
de confirmar por gus: `@img/sharp-libvips-*` (LGPL-3.0-or-later, binario nativo de sharp) y `caniuse-lite`
(CC-BY-4.0, datos de browserslist). El script pasa a `pnpm licenses` el store con el que se instaló
`node_modules` (`node_modules/.modules.yaml`), porque si no coincide con el de por defecto pnpm 11 falla con
`ERR_PNPM_MISSING_PACKAGE_INDEX_FILE`.

## Límites conocidos

- Sin streaming ni push (`capabilities` a `false`); si llega `SendStreamingMessage`, error JSON-RPC.
- El ejecutor responde siempre lo mismo: falta la parte estructurada (`opcion`, `puntuaciones`, `decision`)
  y su validación zod en la frontera (corte 1).
- `InMemoryTaskStore` por montaje: el spike no crea tareas (responde con `message`), así que no guarda nada.
- La card solo anuncia la interfaz v1.0, aunque el mismo endpoint acepte v0.3 sin cabecera `A2A-Version`.
- El 413 no genera todavía el evento `descartado` (no hay quedadas en el spike).
- Las cards son públicas (cualquiera puede leerlas); no llevan datos personales.
