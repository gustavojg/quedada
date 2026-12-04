# 0004 — Approval links with the token in the fragment, and approval from the table

## Context
F4 defines the mechanism: an opaque token ≥ 128 bits per participant and meetup, only its hash in the DB, in
the `#t=` fragment, sent via `Authorization`, one vote per plan version, it expires at closing time or after
7 days, never in logs. Proposal 3 adds approving from the table if every agent is local.

## Decision
- `POST /api/quedadas/:id/enlaces` generates 32 random bytes per participant, stores the SHA-256 and returns
  the links only once; calling it again invalidates them. Tokens never go into `evento` or the SSE stream.
- `/aprobar/<id>` reads the fragment, removes it with `history.replaceState` and calls `/api/aprobar/:id`
  with `Authorization: Bearer`. Constant-time comparison; PK `(quedada, agente, version_plan)` in `voto`.
- `POST /api/quedadas/:id/votos` (no token) only if every agent is local and `MESA_APRUEBA` ≠ `off`.
- The logger records the route pattern, never headers or `/api/aprobar` bodies.

## Rejected alternatives
- Token in the path or in the query: it ends up in logs and in proxy histories.
- Accounts or email login: story 5 asks for «sin registrarme».

## Consequences
- Anyone with access to the local installation can generate links and vote from the table: acceptable
  locally; for a public demo (question 1 of the PRD) `MESA_APRUEBA=off` is set and `/enlaces` would need
  protection.
- Property test: no token appears in logs.
