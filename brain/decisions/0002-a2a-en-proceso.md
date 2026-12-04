# 0002 — Local A2A agents in the same process, moderator over HTTP

## Context
F5: each agent is an A2A v1.x agent with a card at `/agents/<id>/.well-known/agent-card.json` and its own
token; the moderator only talks to them over A2A HTTP, and a property test proves it. The server adapters of
`@a2a-js/sdk` are for Express; the stack is Hono (the biggest technical risk in the PRD).

## Decision
- All local agents are mounted on the same Hono app under `/agents/:id/` (`src/a2a/servidor.ts`).
- The moderator (`src/moderador/`) only uses `src/a2a/cliente.ts`, which receives `fetch` as a parameter and
  points at `BASE_URL`. It never imports `src/agentes/**`.
- Agent token = `HMAC-SHA256(a2a_secret, agenteId:token_version)`, with the secret in the `meta` table,
  created on first startup. It travels in `Authorization: Bearer`.
- Step 0: a spike of ≤ 2 days (`docs/spike-a2a.md`) that pins the SDK version. If the SDK server cannot be
  mounted on Hono, a minimal JSON-RPC binding of our own in `a2a/servidor.ts`.

## Rejected alternatives
- Calling the agents as functions: breaks F5 and removes the reference value for Iker.
- One process or port per agent: more startup work and more ports with no benefit in the MVP (the spike does
  try a third agent on another port, for the future external agent).
- Express next to Hono: two frameworks in one process for a single handler.
- Random tokens stored as a hash: the in-process moderator would need the plain token after a restart; HMAC
  recomputes it without storing it.

## Consequences
- In tests, `fetch = (req) => app.fetch(req)` gives real HTTP to Hono without sockets; integration uses
  port 0.
- The dependency test of `src/moderador/**` and the count of A2A requests prove «solo A2A».
- Regenerating an agent's token (post-MVP) = incrementing `token_version`.
