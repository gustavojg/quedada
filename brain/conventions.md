# Convenciones

Stack `node-hono-next` (detalle en `STACK.md` de la fábrica). Todo en TypeScript.

## Código
- Node 24, TypeScript 5.9 (`strict`), ESM con imports relativos terminados en `.js` en el servidor.
  pnpm 11 con workspace (`.` y `web`). Sin dependencias nuevas salvo que la spec las pida.
- Servidor: `createApp(deps)` en `src/app.ts`; todo lo externo llega por `Deps` (`db`, `now`, `clientIp`,
  `config`, `commit`…), nada de singletons. Rutas de API, un módulo por recurso en `src/routes/<recurso>.ts`
  que exporta `(deps: Deps) => Hono`, montado con `app.route('/api/<recurso>', …)` antes de `mountWeb()`.
- Entradas validadas con zod (`safeParse`); errores de validación → 422 con `{campo, motivo}[]`; respuestas
  `c.json(...)`. Esquemas compartidos web ↔ servidor en `web/src/lib/<x>.ts` (puros).
- Dominio puro en `src/motor/` (sin BD, red ni reloj; semilla y `now` por parámetro). Acceso a BD en
  `src/quedadas/repo.ts` y similares; nada de ORM.
- **Migraciones solo en `MIGRATIONS` de `src/db.ts`**, al final y aditivas; nunca se editan las publicadas.
- `process.env` solo en `src/config.ts`; cada variable nueva va también a `.env.example`.
- Logs por `src/log.ts`: patrón de ruta, estado y ms; nunca cabeceras, cuerpos de `/api/aprobar` ni tokens.
- Contenido (`content/`) en JSON validado con zod; un error de esquema impide arrancar con fichero y campo.

## Tests
- TDD: primero el test en rojo, luego el código. Un commit por tarea.
- Servidor: vitest sobre `app.request()` con `testApp()` de `src/testing.ts` (BD `:memory:`, reloj fijo,
  IP fija, `WEB_DIR` temporal): `src/**/*.test.ts`. Dominio: `src/motor/<x>.test.ts`.
- Todo con `scripted`, semilla fija y `TURNO_PAUSA_MS=0`. El cliente A2A recibe `fetch = (req) => app.fetch(req)`.
- Propiedades con semillas 1..200: terminación, líneas rojas (también temporales), terquedad, determinismo,
  inyección, solo A2A y sin tokens en logs.
- Lógica pura de la web: `web/src/lib/**/*.test.ts`. Componentes: `web/src/**/*.test.tsx` con
  `renderToStaticMarkup`. Build: `tests/build/`. E2E: `tests/e2e/` (Playwright). Visuales: `tests/visual/`
  solo dentro de la imagen Docker de Playwright 1.65.1.
- Comandos: `pnpm typecheck && pnpm test` (rápido); `pnpm build && pnpm test:build`; `pnpm e2e`.

## Git
- Ramas: `sf/<job-id>` para la fábrica; `feature/<x>` para humanos.
- Commits convencionales (`feat:`, `fix:`, `chore:`, `test:`, `docs:`). Subidas de Astryx/StyleX/Playwright
  y actualización de capturas de referencia, en commits aparte.
- PR: título, descripción con «Qué / Por qué / Cómo probar».

## UI
- Design system Astryx (`@astryxdesign/core`, un import por componente). Marco y composiciones en
  `web/src/ui/`; tokens en `web/src/app/globals.css` bajo `[data-astryx-theme="neutral"]`. Dirección visual
  en `brain/design.md`.
- Páginas en `web/src/app/<ruta>/page.tsx`, estáticas; datos con `fetch('/api/...')` en islas `'use client'`
  (cada isla nueva, a la lista blanca de `web/src/setup.test.ts`). Navegación en `NAV` de `web/src/config.ts`;
  páginas públicas en `PAGES` de `web/src/lib/site.ts`.
- Ninguna vista escribe estilos ni colores propios (`<div>`/`<span>` de maquetación, `<style>`, `style={{}}`);
  si falta un componente, se compone en `web/src/ui/` con Astryx y tokens.
- Sin la puerta `docs/design/APROBADO.md` no se construye interfaz.
