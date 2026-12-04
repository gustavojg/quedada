English · [Español](README.es.md)

# quedada

Agents with a personality negotiate your weekend plan in Madrid for you. Each person in the group has an
agent (with its tone, stubbornness, budget and red lines); a moderator with no opinion hands out turns in
rounds and enforces the guarantees in code (no final plan breaks anyone's red lines, budget or schedule). You
watch the table if you like, say «me vale» («works for me») and paste the plan into the group chat.

It runs locally, with no accounts, no API keys and no AI (the `scripted` provider). The moderator talks to the
agents only over A2A on HTTP, so it is also a reference implementation of A2A. MIT licence. The interface is in
Spanish.

Stack `node-hono-next`: one Hono server (Node 24, TypeScript) serves the API, the A2A agents, the SSE stream
and the static Next.js export built with Astryx, in a single process and port, with built-in SQLite. Product
documents live in `docs/` (PRD, architecture, design, decisions); the project memory lives in `brain/`.

## Getting started

With Node 24:

```bash
corepack enable && pnpm install && pnpm local
```

Open http://127.0.0.1:3000. `pnpm local` is `pnpm build && pnpm start`: it exports the web to `web/out`
(with sitemap.xml and robots.txt) and starts the API and the web in one process and port. No account, API key
or secret is needed: the environment variables, all with defaults, are listed in `.env.example`.

For hot reload while developing: `pnpm dev` (http://127.0.0.1:3000; Next forwards `/api` and `/health` to
the Hono server on :3001).

Tests: `pnpm typecheck && pnpm test`; after `pnpm build`, `pnpm test:build`. End-to-end with Chromium:
`pnpm exec playwright install chromium` (once) and `pnpm e2e`.

## Visual tests

`pnpm test:visual` compares screenshots of the table («after round 2» and «final plan», at 360 × 800 and
1280 × 800) with their references (ADR 0007). It requires Docker: the script (`scripts/test-visual.ts`) runs
`docker run --rm` with the image `mcr.microsoft.com/playwright:v1.65.1-noble` (the same exact version as
`@playwright/test`) with the repo mounted at `/work`, installs dependencies in a separate volume, builds and
runs `playwright test -c playwright.visual.config.ts`. No host variables are passed into the container.

The references (`tests/visual/mesa.spec.ts-snapshots/`) are only created or updated inside that image, with
`pnpm test:visual --update-snapshots`, in a separate commit approved by gus. They are never taken on the host:
fonts and rendering differ between machines. Upgrading Playwright changes the image and the references
together.

## Checking a negotiation by hand

With `pnpm local` running, the API and the SSE stream can be tried with `curl`:

```bash
curl -XPOST localhost:3000/api/quedadas/rapida            # → {"id":"<id>"} (Lucía, Marcos and Dani, next weekend)
curl -N localhost:3000/api/quedadas/<id>/eventos          # SSE: id: <seq>, event: <type>, data: {...}; ends at «cierre»
curl localhost:3000/api/quedadas/<id>                     # state, final plan and participants
```

The bundle budget, the Astryx CSS purge and the delivery and security notes are documented in Spanish in
[README.es.md](README.es.md).

## Licence

MIT. No paid services, no accounts and no keys: everything runs locally.
