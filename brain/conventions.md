# Conventions

Stack `node-hono-next` (details in the factory's `STACK.md`). Everything in TypeScript.

## Code
- Code, comments, error and log messages, tests, docs and brain are written in English; user-facing UI text
  stays in the project language (Spanish). Public contracts (API routes, persisted data keys) change only
  with an ADR.
- Node 24, TypeScript 5.9 (`strict`), ESM with relative imports ending in `.js` on the server.
  pnpm 11 with a workspace (`.` and `web`). No new dependencies unless the spec asks for them.
- Server: `createApp(deps)` in `src/app.ts`; everything external arrives through `Deps` (`db`, `now`,
  `clientIp`, `config`, `commit`…), no singletons. API routes: one module per resource in
  `src/routes/<recurso>.ts` that exports `(deps: Deps) => Hono`, mounted with `app.route('/api/<recurso>', …)`
  before `mountWeb()`.
- Inputs validated with zod (`safeParse`); validation errors → 422 with `{campo, motivo}[]`; responses via
  `c.json(...)`. Schemas shared between web and server live in `web/src/lib/<x>.ts` (pure).
- Pure domain in `src/motor/` (no DB, network or clock; seed and `now` passed as parameters). DB access in
  `src/quedadas/repo.ts` and similar; no ORM.
- **Migrations only in `MIGRATIONS` of `src/db.ts`**, appended at the end and additive; published ones are
  never edited.
- `process.env` only in `src/config.ts`; every new variable also goes into `.env.example`.
- Logs through `src/log.ts`: route pattern, status and ms; never headers, `/api/aprobar` bodies or tokens.
- Content (`content/`) in JSON validated with zod; a schema error prevents startup and names the file and
  field.

## Tests
- TDD: first the failing test, then the code. One commit per task.
- Server: vitest over `app.request()` with `testApp()` from `src/testing.ts` (`:memory:` DB, fixed clock,
  fixed IP, temporary `WEB_DIR`): `src/**/*.test.ts`. Domain: `src/motor/<x>.test.ts`.
- Everything with `scripted`, a fixed seed and `TURNO_PAUSA_MS=0`. The A2A client receives
  `fetch = (req) => app.fetch(req)`.
- Property tests with seeds 1..200: termination, red lines (temporary ones too), stubbornness, determinism,
  injection, A2A only and no tokens in logs.
- Pure web logic: `web/src/lib/**/*.test.ts`. Components: `web/src/**/*.test.tsx` with
  `renderToStaticMarkup`. Build: `tests/build/`. E2E: `tests/e2e/` (Playwright). Visual: `tests/visual/`
  only inside the Playwright 1.65.1 Docker image.
- Commands: `pnpm typecheck && pnpm test` (fast); `pnpm build && pnpm test:build`; `pnpm e2e`.

## Git
- Branches: `sf/<job-id>` for the factory; `feature/<x>` for humans.
- Conventional commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`). Astryx/StyleX/Playwright upgrades and
  reference snapshot updates go in separate commits.
- PR: title, description with «Qué / Por qué / Cómo probar».

## UI
- Astryx design system (`@astryxdesign/core`, one import per component). Frame and compositions in
  `web/src/ui/`; tokens in `web/src/app/globals.css` under `[data-astryx-theme="neutral"]`. Visual direction
  in `brain/design.md`.
- Pages in `web/src/app/<ruta>/page.tsx`, static; data with `fetch('/api/...')` in `'use client'` islands
  (every new island goes to the allow-list in `web/src/setup.test.ts`). Navigation in `NAV` of
  `web/src/config.ts`; public pages in `PAGES` of `web/src/lib/site.ts`.
- No view writes its own styles or colours (layout `<div>`/`<span>`, `<style>`, `style={{}}`); if a
  component is missing, it is composed in `web/src/ui/` with Astryx and tokens.
- Without the `docs/design/APROBADO.md` gate no interface is built.
