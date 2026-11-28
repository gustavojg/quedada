# 0007 — Pruebas visuales en la imagen Docker de Playwright

## Contexto
F3 fija el entorno: `@playwright/test` con versión exacta, imagen `mcr.microsoft.com/playwright:v<versión>-noble`,
fuentes `.woff2` en el repo, viewports, reloj, locale, zona horaria y tolerancias.

## Decisión
- `pnpm test:visual` lanza `docker run` de `mcr.microsoft.com/playwright:v1.65.1-noble` (misma versión que
  `@playwright/test` 1.65.1 de la plantilla) con el repo montado y ejecuta `tests/visual/`.
- Fuentes: `.woff2` en `web/public/fonts/` con `@font-face` propio, en lugar de `@fontsource-variable/figtree`.
- Capturas de viewport con `toHaveScreenshot({threshold: 0.2, maxDiffPixelRatio: 0.01})`, sin reintentos; la
  demo se reproduce al instante (`replay` con velocidad 0) para llegar a «tras la ronda 2» y al plan final.
- Las referencias las aprueba gus y solo se actualizan con `--update-snapshots` en la misma imagen, en un
  commit aparte.

## Alternativas descartadas
- Capturas en el host (macOS): no reproducibles entre máquinas (riesgo del PRD).
- Servicio de regresión visual de pago: el PRD no admite servicios de pago.

## Consecuencias
- Subir la versión de Playwright exige subir a la vez la imagen y regenerar referencias.
- La licencia de la fuente (OFL-1.1) entra en la lista blanca del test de licencias solo para fuentes.
