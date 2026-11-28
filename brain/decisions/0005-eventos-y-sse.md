# 0005 — Log de eventos en SQLite y SSE con reanudación

## Contexto
F3: la mesa recibe la negociación ronda a ronda por SSE; si se pierde la conexión, recupera lo que falta sin
duplicados. F4: el historial guarda la transcripción completa con rechazos y motivos. No hay cola ni tareas
asíncronas en el catálogo (`async-jobs` unavailable).

## Decisión
- Cada mensaje (agente, moderador, plan final, voto, reapertura, cierre, descartado) es una fila de `evento` con
  `seq` creciente por quedada. El SSE usa `id: seq`, reenvía `seq > Last-Event-ID` (o `?desde=`) desde la BD y
  luego se suscribe al emisor en memoria (`moderador/bus.ts`).
- La negociación corre como promesa en el mismo proceso tras `POST /api/quedadas`, con `TURNO_PAUSA_MS` entre
  mensajes. Al arrancar se reanudan las quedadas en `negociando` reejecutando su versión: por determinismo
  produce los mismos eventos y los existentes se ignoran por PK.
- La transcripción del historial es el mismo log, leído con la mesa en solo lectura.

## Alternativas descartadas
- WebSocket: bidireccional innecesario; SSE reconecta solo y encaja con Hono (`streamSSE`).
- Cola o worker aparte: < 30 s por negociación, un proceso basta.
- Guardar solo el resultado: no habría historial ni reconexión sin huecos.

## Consecuencias
- El cliente deduplica por `seq`. `EventSource` no deja fijar cabeceras al reabrir, de ahí `?desde=`.
- La demo de la portada es un volcado de este mismo formato (`content/demo/ejemplo.json`).
