# 0002 — Agentes locales A2A en el mismo proceso, moderador por HTTP

## Contexto
F5: cada agente es un agente A2A v1.x con card en `/agents/<id>/.well-known/agent-card.json` y token propio; el
moderador solo habla con ellos por HTTP A2A, y un test de propiedad lo demuestra. Los adaptadores de servidor
de `@a2a-js/sdk` son para Express; el stack es Hono (mayor riesgo técnico del PRD).

## Decisión
- Todos los agentes locales se montan en el mismo Hono bajo `/agents/:id/` (`src/a2a/servidor.ts`).
- El moderador (`src/moderador/`) usa solo `src/a2a/cliente.ts`, que recibe `fetch` por parámetro y apunta a
  `BASE_URL`. Nunca importa `src/agentes/**`.
- Token de agente = `HMAC-SHA256(a2a_secret, agenteId:token_version)`, con el secreto en la tabla `meta`
  creado al primer arranque. Viaja en `Authorization: Bearer`.
- Paso 0: spike de ≤ 2 días (`docs/spike-a2a.md`) que fija la versión del SDK. Si el servidor del SDK no se
  monta sobre Hono, binding JSON-RPC mínimo propio en `a2a/servidor.ts`.

## Alternativas descartadas
- Llamar a los agentes como funciones: incumple F5 y anula el valor de referencia para Iker.
- Un proceso o puerto por agente: más arranque y más puertos sin beneficio en el MVP (el spike sí prueba un
  tercer agente en otro puerto para el futuro agente externo).
- Express junto a Hono: dos frameworks en un proceso para un solo handler.
- Tokens aleatorios guardados como hash: el moderador en proceso necesitaría el token en claro tras un
  reinicio; HMAC lo recalcula sin guardarlo.

## Consecuencias
- En tests, `fetch = (req) => app.fetch(req)` da HTTP real a Hono sin sockets; la integración usa puerto 0.
- El test de dependencias de `src/moderador/**` y el recuento de peticiones A2A demuestran «solo A2A».
- Regenerar el token de un agente (post-MVP) = incrementar `token_version`.
