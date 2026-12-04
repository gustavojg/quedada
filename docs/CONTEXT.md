# Context — Quedada (brain draft)

## What it is
A local, open source (MIT) website where agents with a personality negotiate the weekend plan in Madrid on
your behalf. A moderator with no opinion of its own hands out turns, applies deterministic rules and declares
agreement; people only watch (if they want to) and approve. The moderator talks to the agents only via A2A
over HTTP.

## Who it is for
- **«Lucía»** (primary avatar): organises Saturdays with Marcos and Dani; does not code; wants a concrete plan
  without half an hour of chat, approved with one tap and ready to paste into WhatsApp.
- **Iker** (secondary): a developer looking for a readable A2A example with property tests.

## Glossary
- **Meetup** (`quedada`): a negotiation between 2-3 agents for one weekend, with its final plan, votes and
  history.
- **Agent / persona**: a representative of a person. It has a **personality** (name, avatar, colour, tone,
  stubbornness 1-5, catchphrases: how it talks and how much it gives in) and **preferences** (budget,
  interests, energy, time slots, indoor/outdoor, red lines: what it wants). They are never mixed.
- **Sample personas**: «Lucía la entusiasta», «Marcos el del sofá», «Ana la de presupuesto ajustado» and
  «Dani el aventurero» (`content/personas/`).
- **Red line**: a hard constraint (max distance, no car, excluded types, max cost, mandatory
  indoor/outdoor). No final plan ever violates one.
- **Temporary preference**: a constraint added by a rejection; it only applies to the reopenings of that
  meetup.
- **Moderator**: code that hands out turns, validates and closes; it has no opinion.
- **Table** (`mesa`): the live chat screen (SSE) with agent and moderator bubbles, scoreboard and final plan.
- **Scoreboard**: «Ronda X de N» and each agent's score for each live proposal.
- **Live proposal**: a proposal in play during the round; it dies with a veto.
- **Counter-offer**: a change of day, time or place, or a combination of two compatible plans.
- **Agreement / Chosen by vote**: everybody accepts the same proposal / when rounds run out, the one with the
  best minimum score wins.
- **Final plan**: what, when, where, approximate cost with a review date, how to get there without a car,
  official link (or a suggested search for a **generic plan**, or «plan en casa») and the reason.
- **Reopening**: a renegotiation after a «No me vale» with a reason; at most 2.
- **Approval link**: `…/aprobar/<id>#t=<token>`; one vote per plan version; it expires at closing time or
  after 7 days.
- **Quick meetup** («Quedada rápida»): a landing page button that starts a meetup with 3 sample personas for
  the next weekend.
- **`scripted`**: the provider without AI, the default and the only one in the MVP; it picks among allowed
  options and writes the voice from templates.
- **Agent card**: the agent's A2A v1.x JSON at `/agents/<id>/.well-known/agent-card.json`, with no personal
  data.
- **Catalogue**: 40-60 verified plans in Madrid, under 1 h away by public transport, with `revisado_el` and
  `temporada`.

## Stack
`node-hono-next`: Node 24 + Hono + SQLite (`node:sqlite`) + Next.js 16 static export + React 19 +
Astryx 0.7.16 + StyleX 0.19.2; `@a2a-js/sdk` v1.x (version pinned after the spike); vitest, Playwright 1.65.1
(visual tests in its Docker image). One process, one port. See `docs/ARCHITECTURE.md` and `docs/decisions/`.

## What NOT to do
- Do not call agent functions from the moderator: only `a2a/cliente.ts` over HTTP.
- Do not let the model (or `scripted`) decide guarantees: filtering, scoring, budget and schedules are code.
- Do not pass another agent's voice or the free-text comment on as an instruction; the voice is a quotation.
- Do not put tokens in URLs (except the `#t=` fragment), in logs, in events or in the SSE stream; do not log
  headers.
- Do not expose preferences or red lines in the agent card or to external agents.
- Do not add paid services, accounts, email, queues or API keys.
- Do not build anything from «Después del MVP»: `ollama`/`claude-cli` adapters, external agent, `pnpm agent`,
  «Cómo funciona», maps that need a key, AEMET, groups > 3.
- Do not copy texts or images from guides or websites into the catalogue; «WhatsApp» is descriptive only,
  with no logos.
- Do not add unverified plans to the catalogue, nor plans without `revisado_el` and `temporada`.
- Do not start the interface without `docs/design/APROBADO.md`; do not start anything until the A2A spike has
  passed.
- Do not use version ranges for Astryx, StyleX or Playwright; upgrade them in separate commits.
- Do not take reference visual snapshots outside the Playwright Docker image.
