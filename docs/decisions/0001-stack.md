# 0001 — Stack: `node-hono-next` en un solo componente

## Contexto
El PRD fija Hono, SQLite integrado, Next.js estático con React 19, Astryx 0.7.16 (MIT) y vitest, y pide
arrancar en local con un comando, sin cuentas ni servicios de pago. Un único usuario organizador maneja 2-3
agentes. La mesa necesita islas React ricas (chat en directo, paneles desplegables) y el design system Astryx.

## Decisión
Un solo componente `web` (`web-service`, `layout: single`) con el stack del catálogo `node-hono-next`
(`verified`, evidencia 2026-11-14): un proceso Node 24 con Hono que sirve API, SSE, agentes A2A y el export
estático de Next. SQLite con `node:sqlite` en `DATA_DIR/app.db`. Se quita el mailer de la plantilla.

## Alternativas descartadas
- `node-hono-sqlite` (server-rendered sin React): el PRD pide Next + React 19 + Astryx; la mesa en directo
  sería más trabajo con HTML de servidor.
- `python-fastapi-next`: no hay lógica en Python y el SDK A2A elegido es el de JavaScript.
- Separar API y web, o un proceso por agente: el PRD exige un comando y un puerto; los agentes locales caben
  bajo `/agents/<id>/` en el mismo servidor.

## Consecuencias
- Rutas dinámicas sobre export estático: Hono sirve el `index.html` de la página (ver 0006).
- El presupuesto de bundle de la plantilla aplica; la mesa debe vivir en islas pequeñas.
- Escalar a varios usuarios o demo pública exigiría revisar privacidad (pregunta 1 del PRD), no el stack.
