# 0001 — Stack: `node-hono-next` in a single component

## Context
The PRD sets Hono, embedded SQLite, static Next.js with React 19, Astryx 0.7.16 (MIT) and vitest, and asks to
start locally with one command, with no accounts or paid services. A single organiser user handles 2-3
agents. The table needs rich React islands (live chat, collapsible panels) and the Astryx design system.

## Decision
A single `web` component (`web-service`, `layout: single`) with the `node-hono-next` stack from the catalogue
(`verified`, evidence 2026-11-14): one Node 24 process with Hono that serves the API, SSE, A2A agents and the
static Next export. SQLite with `node:sqlite` in `DATA_DIR/app.db`. The template's mailer is removed.

## Rejected alternatives
- `node-hono-sqlite` (server-rendered without React): the PRD asks for Next + React 19 + Astryx; the live
  table would be more work with server HTML.
- `python-fastapi-next`: there is no Python logic and the chosen A2A SDK is the JavaScript one.
- Splitting API and web, or one process per agent: the PRD requires one command and one port; local agents
  fit under `/agents/<id>/` on the same server.

## Consequences
- Dynamic routes over a static export: Hono serves the page's `index.html` (see 0006).
- The template's bundle budget applies; the table must live in small islands.
- Scaling to several users or a public demo would require revisiting privacy (question 1 of the PRD), not
  the stack.
