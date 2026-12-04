# 0007 — Visual tests in the Playwright Docker image

## Context
F3 sets the environment: `@playwright/test` with an exact version, image
`mcr.microsoft.com/playwright:v<versión>-noble`, `.woff2` fonts in the repo, viewports, clock, locale, time
zone and tolerances.

## Decision
- `pnpm test:visual` launches `docker run` of `mcr.microsoft.com/playwright:v1.65.1-noble` (same version as
  the template's `@playwright/test` 1.65.1) with the repo mounted and runs `tests/visual/`.
- Fonts: `.woff2` in `web/public/fonts/` with our own `@font-face`, instead of `@fontsource-variable/figtree`.
- Viewport snapshots with `toHaveScreenshot({threshold: 0.2, maxDiffPixelRatio: 0.01})`, no retries; the
  demo replays instantly (`replay` with speed 0) to reach «tras la ronda 2» and the final plan.
- References are approved by gus and only updated with `--update-snapshots` in the same image, in a separate
  commit.

## Rejected alternatives
- Snapshots on the host (macOS): not reproducible across machines (a PRD risk).
- A paid visual regression service: the PRD does not allow paid services.

## Consequences
- Upgrading Playwright requires upgrading the image at the same time and regenerating references.
- The font licence (OFL-1.1) enters the licence test's allow-list for fonts only.
