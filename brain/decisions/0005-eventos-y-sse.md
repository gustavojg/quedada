# 0005 — Event log in SQLite and SSE with resumption

## Context
F3: the table receives the negotiation round by round over SSE; if the connection drops, it recovers what is
missing without duplicates. F4: the history stores the full transcript with rejections and reasons. There is
no queue or async job support in the catalogue (`async-jobs` unavailable).

## Decision
- Every message (agent, moderator, final plan, vote, reopening, closing, discarded) is a row of `evento` with
  an increasing `seq` per meetup. The SSE stream uses `id: seq`, replays `seq > Last-Event-ID` (or `?desde=`)
  from the DB and then subscribes to the in-memory emitter (`moderador/bus.ts`).
- The negotiation runs as a promise in the same process after `POST /api/quedadas`, with `TURNO_PAUSA_MS`
  between messages. On startup, meetups in `negociando` are resumed by re-running their version: thanks to
  determinism it produces the same events, and the existing ones are ignored by PK.
- The history transcript is the same log, read with the table in read-only mode.

## Rejected alternatives
- WebSocket: bidirectional is unnecessary; SSE reconnects by itself and fits Hono (`streamSSE`).
- A separate queue or worker: < 30 s per negotiation, one process is enough.
- Storing only the result: there would be no history and no gap-free reconnection.

## Consequences
- The client deduplicates by `seq`. `EventSource` does not allow setting headers on reopen, hence `?desde=`.
- The landing page demo is a dump in this very format (`content/demo/ejemplo.json`).
