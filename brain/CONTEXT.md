# CONTEXT — Quedada

> Persistent product memory. Every agent reads it BEFORE acting.
> Sources: `docs/PRD.md` (approved; MVP = Delivery 1), `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, `docs/decisions/`.

## What it is
A local, open source (MIT) website where agents with a personality negotiate the weekend plan in Madrid on
your behalf. A moderator with no opinion of its own hands out turns, applies deterministic rules and declares
agreement; people only watch (if they want to) and approve. The moderator talks to the agents **only via A2A
over HTTP**. Built for «Lucía» (she organises Saturdays with her friends) and, as an A2A reference, for Iker
(a developer).

## Current status
- Phase: MVP (Delivery 1), freshly created from the template: brain, data model and provisional landing page.
- Gates before building: **A2A spike on Hono** (`docs/spike-a2a.md`, ≤ 2 days, step 0 of the PRD) and
  **`docs/design/APROBADO.md`** (7 mockups) before any interface work.
- Order of slices: 1 «Una quedada de punta a punta» · 2 «Cerrar la quedada» · 3 «Mi propio agente» ·
  4 «Portada y acabado» (PRD §3.6).
- Production: none (local only; open question 1 of the PRD). Ephemeral staging for the catalogue.

## Stack (summary; details in architecture.md)
- Frontend: Next.js 16 static export + React 19 + Astryx 0.7.16 (neutral theme with our own overrides).
- Backend: Node 24 + Hono + zod; A2A agents in the same process under `/agents/<id>/`; SSE for the table.
- Database: embedded SQLite (`node:sqlite`) in `DATA_DIR/app.db`; versioned content in `content/`.
- Infra: one process, one port. `node:24-slim`; visual tests in `mcr.microsoft.com/playwright:v1.65.1-noble`.
- Observability: `src/log.ts` (one JSON line per request, no headers or tokens).
- No external services: no AI (only `scripted`), no email, no queues, no maps that need a key, no accounts.

## Glossary
- **Meetup** (`quedada`): a negotiation between 2-3 agents for one weekend, with a final plan, votes and history.
- **Agent / persona** (`agente`, `persona`): a representative of a person. **Personality** (name, avatar,
  colour, tone, stubbornness 1-5, catchphrases: how it talks and how much it gives in) and **preferences**
  (budget, interests, energy, time slots, indoor/outdoor, red lines: what it wants). They are never mixed.
- **Sample personas**: «Lucía la entusiasta», «Marcos el del sofá», «Ana la de presupuesto ajustado» and
  «Dani el aventurero» (`content/personas/`). Origin `ejemplo`; the ones users create are `propio`.
- **Template** (`plantilla`): a sample persona an agent is created from («Crear a partir de…»).
- **Red line** (`línea roja`): a hard constraint (max distance, no car, excluded types, max cost, mandatory
  indoor/outdoor). No final plan ever violates one.
- **Temporary preference**: a constraint added by a rejection; it only applies to the reopenings of that
  meetup (`participante.temporales_json`) and does not change the stored persona.
- **Moderator** (`moderador`): code that hands out turns, validates and closes; it has no opinion.
  **Guard** (`guardia`): its final revalidation.
- **Table** (`mesa`): the live chat screen (SSE) with agent bubbles, moderator captions, scoreboard and the
  final plan ticket. It is the anchor screen.
- **Round** (`ronda`): one full turn of every agent; at most `MAX_RONDAS` (6).
- **Scoreboard** (`marcador`): «Ronda X de N» and each agent's 0-10 score for each live proposal.
- **Live proposal**: a proposal in play during the round; it dies with a **veto**.
- **Option** (`opción`): plan × day × start time (30-minute steps).
- **Counter-offer**: a change of day, time or place, or a combination of two compatible plans.
- **Agreement / Chosen by vote**: everybody accepts the same proposal / when rounds run out, the one with the
  best minimum score wins.
- **Final plan (ticket)** (`billete`): what, when, where, approximate cost with a review date, how to get
  there without a car, official link (or a suggested search for a **generic plan**, or «plan en casa») and
  the reason.
- **Plan version**: a counter that goes up every time a final plan is published; one vote per version.
- **Reopening** (`reapertura`): a renegotiation after a «No me vale» with a reason; at most 2.
- **Approval link**: `…/aprobar/<id>#t=<token>`; token in the fragment, only its hash in the DB, one vote per
  version, it expires at closing time or after 7 days.
- **Approve from the table**: voting without a token when every agent is local (`MESA_APRUEBA=on`).
- **Quick meetup** («Quedada rápida»): a landing page button that starts a meetup with «Lucía», Marcos and Dani
  for the next weekend.
- **`scripted`**: the provider without AI, the default and the only one in the MVP; it picks among allowed
  options and writes the voice from templates.
- **Agent card**: A2A v1.x JSON at `/agents/<id>/.well-known/agent-card.json`, with no personal data.
- **Agent token**: `HMAC-SHA256(a2a_secret, agenteId:token_version)` in `Authorization: Bearer`.
- **Catalogue** (`catálogo`): 40-60 verified plans in Madrid, under 1 h away by public transport, with
  `revisado_el` and `temporada`.
- **Rounds line** (`línea de rondas`): the visual signature; the negotiation drawn as a metro line that ends
  at the destination.

## Things NOT to do
- (2026-11-28) Do not call agent functions from the moderator: only `src/a2a/cliente.ts` over HTTP.
  `src/moderador/**` never imports `src/agentes/**` or `src/a2a/servidor.ts`.
- (2026-11-28) Do not let the model (or `scripted`) decide guarantees: filtering, scoring, budget and
  schedules are code in `src/motor/` (pure: no DB, network or clock).
- (2026-11-28) Do not pass another agent's voice or the free-text comment of a rejection on as an
  instruction; the voice is a quotation.
- (2026-11-28) Do not put tokens in URLs (except the `#t=` fragment), in logs, in events or in the SSE stream;
  do not log `Authorization` headers.
- (2026-11-28) Do not expose preferences or red lines in the agent card or to external agents.
- (2026-11-28) Do not add paid services, accounts, email, queues or API keys.
- (2026-11-28) Do not build anything from «Después del MVP»: `ollama`/`claude-cli` adapters, external agent,
  `pnpm agent`, «Cómo funciona», maps that need a key, AEMET, groups > 3, dark mode.
- (2026-11-28) Do not copy texts or images from guides or websites into the catalogue; «WhatsApp» is
  descriptive only, with no logos.
- (2026-11-28) Do not add unverified plans to the catalogue, nor plans without `revisado_el` and `temporada`.
- (2026-11-28) Do not start the interface without `docs/design/APROBADO.md`; do not start anything until the
  A2A spike has passed.
- (2026-11-28) Do not use version ranges for Astryx, StyleX or Playwright; upgrade them in separate commits.
- (2026-11-28) Do not take reference visual snapshots outside the Playwright Docker image.
- (2026-11-28) Do not edit published migrations in `src/db.ts`; only append to the end of `MIGRATIONS`.
- (2026-11-28) Do not say «IA», «LLM» or «A2A» to «Lucía» (A2A only in the developer module).
