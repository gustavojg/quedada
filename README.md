[English](README.en.md) · Español

# quedada

Agentes con personalidad que negocian por ti el plan del fin de semana en Madrid. Cada persona del grupo
tiene un agente (con su tono, su terquedad, su presupuesto y sus líneas rojas); un moderador sin opinión
reparte turnos por rondas y aplica en código las garantías (ningún plan final se salta las líneas rojas, el
presupuesto ni el horario de nadie). Tú miras la mesa si quieres, dices «me vale» y lo pegas en el grupo.

Funciona en local, sin cuentas, sin claves de API y sin IA (proveedor `scripted`). El moderador habla con los
agentes solo por A2A sobre HTTP: sirve también de implementación de referencia de A2A. Licencia MIT.

Stack `node-hono-next`: un servidor Hono (Node 24, TypeScript) sirve la API, los agentes A2A, el SSE y la web
Next.js exportada estática con Astryx, en un solo proceso y puerto, con SQLite integrado. Documentos del
producto en `docs/` (PRD, arquitectura, diseño, decisiones), memoria del proyecto en `brain/`.

## Arrancar

Con Node 24:

```bash
corepack enable && pnpm install && pnpm local
```

Abre http://127.0.0.1:3000. `pnpm local` es `pnpm build && pnpm start`: exporta la web a `web/out` (con
sitemap.xml y robots.txt) y arranca la API y la web en un solo proceso y puerto. No hace falta ninguna
cuenta, clave de API ni secreto: las variables de entorno, todas con valor por defecto, están en
`.env.example`.

Para desarrollar con recarga en caliente: `pnpm dev` (http://127.0.0.1:3000; Next reenvía `/api` y `/health`
al servidor Hono en :3001).

Pruebas: `pnpm typecheck && pnpm test`; tras `pnpm build`, `pnpm test:build`. E2E con Chromium:
`pnpm exec playwright install chromium` (una vez) y `pnpm e2e`. Variables de entorno en `.env.example`.

## Pruebas visuales

`pnpm test:visual` compara capturas de la mesa («tras la ronda 2» y «plan final», a 360 × 800 y 1280 × 800)
con sus referencias (ADR 0007). Requiere Docker: el script (`scripts/test-visual.ts`) lanza
`docker run --rm` de la imagen `mcr.microsoft.com/playwright:v1.65.1-noble` (la misma versión exacta que
`@playwright/test`) con el repo montado en `/work`, instala dependencias en un volumen aparte, construye y
ejecuta `playwright test -c playwright.visual.config.ts`. No pasa variables del host al contenedor.

Las referencias (`tests/visual/mesa.spec.ts-snapshots/`) solo se generan o actualizan dentro de esa imagen,
con `pnpm test:visual --update-snapshots`, en un commit aparte que aprueba gus. Nunca se hacen en el host:
las fuentes y el renderizado cambian de una máquina a otra. Al subir Playwright cambian a la vez la imagen y
las referencias.

## Verificación manual de la negociación

Sin pasar por la interfaz, la API y el SSE se prueban con `curl`. Con `pnpm start` en marcha:

```bash
curl -XPOST localhost:3000/api/quedadas/rapida            # → {"id":"<id>"} (Lucía, Marcos y Dani, próximo finde)
curl -N localhost:3000/api/quedadas/<id>/eventos          # SSE: id: <seq>, event: <tipo>, data: {...}; acaba en «cierre»
curl -N -H 'Last-Event-ID: 5' localhost:3000/api/quedadas/<id>/eventos   # reanuda desde seq > 5 (o ?desde=5)
curl localhost:3000/api/quedadas/<id>                     # estado, plan final y participantes
```

Si el proceso se reinicia a mitad, al arrancar se reanudan las quedadas en `negociando` sin duplicar eventos.

Medición de duración (informativa, sin umbral que bloquee; objetivo del MVP < 30 s):

| Fecha | Comando | Escenario | Resultado |
|---|---|---|---|
| 2026-11-29 | `POST /api/quedadas/rapida` en proceso con `testApp({config: {turnoPausaMs: 400}})` y espera a la promesa (`pnpm vitest run` de un test temporal; `pnpm start` no se pudo lanzar en el sandbox de la fábrica) | 3 agentes, 6 rondas, `TURNO_PAUSA_MS=400`, 26 eventos | 10,5 s · 10,6 s · 10,6 s (3 ejecuciones, Node 24.22, 16 CPU) |

Para repetirla contra el servidor real: `TURNO_PAUSA_MS=400 pnpm start` y
`time curl -sN localhost:3000/api/quedadas/<id>/eventos` cortando en el `cierre`.

## Presupuesto de bundle

`pnpm test:build` falla si alguna ruta de `web/out` carga más JS o CSS del que permite `perf-budget.json`
(bytes sin comprimir, por ruta; no cuentan `.br`, `.gz`, `.map` ni el chunk de polyfills `noModule`). Es
bloqueante porque es determinista: mide el build, no la red. Lighthouse y las mediciones en ejecución son
informativas y nunca bloquean.

```json
{ "maxJsBytes": 645120, "maxCssBytes": 124928, "staticRoutes": [] }
```

- `maxJsBytes`: JS de primera carga por ruta. `maxCssBytes`: CSS total por ruta.
- `staticRoutes`: rutas sin islas (p. ej. `["/precios/"]`); falla si alguna carga un chunk con `react-dom`.
  Vacío por defecto: el App Router de Next carga React en toda página, también en las de solo servidor.
- Sin `perf-budget.json`, o si no es válido, se aplican 350 KB de JS y 120 KB de CSS.
- La plantilla parte de 630 KB de JS (645120 B) y 136 KB de CSS (139264 B). Criterio: lo medido en la
  portada vacía + 5 %, redondeado hacia arriba al KB, y nunca por encima (lo vigila el caso «no deja más de
  un 5 % de holgura» de `tests/build/perf-budget.test.ts`). Medido el 2026-11-19 tras la purga y las islas
  (tres builds, misma cifra): JS 643 713 B (628,6 KB) y CSS 131 869 B (128,8 KB). El CSS baja de 310 KB a
  136 KB; el JS se queda en 645120 B porque ya estaba por debajo de medido + 5 % (676 864 B) y un
  presupuesto no se sube sin spec. Antes eran 1 MB y 340 KB, cuando la portada cargaba 838 KB de JS con el
  marco `AppShell`/`TopNav` en cliente. No llega a 350/120 KB: el runtime de React y Next ya son ~433 KB, y
  el CSS purgado sigue en ~129 KB (tema neutro 28,3 KB; ver «CSS de Astryx»); queda como mejora pendiente,
  no bloquea. Baja los valores cuando el producto lo permita; para subirlos hace falta una spec con su
  motivo. Si salta, arregla el código: islas `'use client'` pequeñas, `next/dynamic` bajo el pliegue,
  imports directos de cada componente.
- 2026-11-30, portada del corte 4: el CSS baja a 124928 B (medido 118 183 B + 5 %) porque la portada deja de
  usar `Card` y la purga quita sus estilos; el JS sigue en 645120 B con la portada nueva (la mesa de ejemplo
  carga su código en chunks diferidos: `web/src/ui/DemoPortada.tsx` es solo la frontera).
- Islas: `tests/build/islas.test.ts` falla si un componente de servidor de `web/src` (sin `'use client'`,
  o `Frame.tsx`/`layout`/`page`) acaba en un chunk de cliente, y `tests/build/astryx-cliente.test.ts` si la
  portada carga `AppShell`, `TopNav`, `Theme`, `Layout` o `InternationalizationProvider` sin usarlos. El
  marco de Astryx desde un componente de servidor se importa de `web/src/ui/AstryxMarco.tsx`
  (reexportador `'use client'`); la plantilla de isla bajo el pliegue con `next/dynamic` es
  `web/src/ui/NavDiferido.tsx` (la portada no la usa).
- CLS: `tests/e2e/cls-movil.spec.ts` (`pnpm e2e`) falla si la portada o una ruta de `PAGES` pasa de CLS
  0,05 a 360 px. La cabecera móvil reserva su estado plegado antes de hidratar
  (`@media (scripting: enabled)` en `globals.css`).
- `pnpm lighthouse` (informativo, siempre sale con 0): mide la portada contra `pnpm start` en móvil y
  desktop e imprime una fila por perfil; sin Chrome/Chromium avisa por stderr. Nunca bloquea.
- El mensaje del test lista ruta, tamaño y chunks de más de 100 KB; los source maps
  (`productionBrowserSourceMaps`) dicen qué hay dentro de cada chunk, y
  `pnpm exec tsx scripts/bundle-report.ts /` lo imprime chunk a chunk (bytes, br y los 5 módulos que más
  pesan).
- `tests/build/dev-code.test.ts` falla si algún `.js` de `web/out/_next/static` (todos, no solo los de la
  portada) trae código de desarrollo: `next-devtools`, `react-refresh`, `__NEXT_HMR`, `hot-reloader` o
  «dev overlay», en el código o en los `sources` de su `.map`. En la plantilla no aparece ninguno
  (2026-11-19, 628,6 KB de JS y 128,8 KB de CSS en la portada tras la purga). Si salta, corrige el build
  (`NODE_ENV`, flags del bundler, `web/next.config.ts`), no el presupuesto.
- Con `NODE_ENV=production` el servidor responde 404 a `/_next/static/**/*.map`: los mapas siguen en
  `web/out` para quien tenga acceso al servidor, pero no se publican. En development y test se sirven.

### Marco de servidor

`web/src/ui/Frame.tsx` es un componente de servidor: HTML semántico (`<header>`, `<nav aria-label="Principal">`,
`<main id="contenido">`, `<footer>`, enlace «Saltar al contenido») con clases `sf-*` de `globals.css` hechas
solo con tokens de Astryx. No usa `AppShell`, `TopNav`, `Theme`, `InternationalizationProvider` ni `Layout`:
en Astryx 0.7.16 son `'use client'`. El tema neutro lo aplica `data-astryx-theme="neutral"` en el `<body>`
(layout.tsx). La única isla es `web/src/ui/Nav.tsx` (enlace actual con `aria-current="page"` y botón de menú
con `aria-expanded`/`aria-controls` cuando la cabecera es estrecha); otra isla nueva hay que añadirla a la
lista blanca de `web/src/setup.test.ts`.

| Chunk de la portada | Antes | Después |
|---|---|---|
| react-dom-client (Next, rootMain) | 223,8 KB / 59,9 KB br | 223,8 KB / 59,9 KB br |
| runtime de Next (router, rootMain) | 163,8 KB / 38,0 KB br | 163,8 KB / 37,9 KB br |
| AppShell/TopNav/Layout/Theme de Astryx | 197,6 + 45,6 KB / 70,3 KB br | — |
| i18n (formatjs) + Button/Icon de Astryx | 84,3 KB / 25,3 KB br | 81,5 KB / 24,5 KB br |
| Layer/Tooltip de Astryx (de Text/Heading) | 51,6 KB / 16,1 KB br | 49,7 + 31,8 KB / 24,8 KB br |
| `astryx.css` | 273,9 KB / 34,0 KB br | 273,9 KB / 34,0 KB br |
| tema neutro + `globals.css` | 28,6 KB / 3,3 KB br | 31,2 KB / 3,8 KB br |
| **JS total** | **837,6 KB / 229,2 KB br** | **628,4 KB / 169,7 KB br** |
| **CSS total** | **305,8 KB / 38,5 KB br** | **308,4 KB / 39,0 KB br** |

### Registro de payload por ruta

Primera fila: antes (838 KB de JS, marco en cliente). Segunda: después, con el marco de servidor.

| Fecha | Comando | Ruta | JS (KB) | CSS (KB) | JS br (KB) | CSS br (KB) |
|---|---|---|---|---|---|---|
| 2026-11-19 | `pnpm build && pnpm test:build` | `/` | 838 | 306 | 229 | 38 |
| 2026-11-19 | `pnpm build && pnpm exec tsx scripts/bundle-report.ts /` | `/` | 628 | 308 | 170 | 39 |
| 2026-11-19 | `rm -rf web/.next web/out && pnpm install --frozen-lockfile && pnpm build && pnpm test:build` (21/21 en verde) | `/` | 628,6 | 308,5 | 169,8 | 39,0 |
| 2026-11-19 | ídem, `pnpm exec tsx scripts/bundle-report.ts /_not-found` | `/_not-found` | 618,8 | 308,5 | 166,1 | 39,0 |
| 2026-11-19 | `pnpm install --frozen-lockfile --offline && pnpm build && pnpm test:build && pnpm exec tsx scripts/bundle-report.ts /` (21/21 en verde: dev-code, build-log, out, perf-budget) | `/` | 628,6 | 308,5 | 169,8 | 39,0 |
| 2026-11-19 | ídem, `pnpm exec tsx scripts/bundle-report.ts /_not-found` | `/_not-found` | 618,8 | 308,5 | 166,1 | 39,0 |
| 2026-11-19 | `pnpm build && pnpm exec tsx scripts/bundle-report.ts /` (×3, purga de CSS e islas) | `/` | 628,6 | 128,8 | 169,8 | 17,0 |

La primera fila es el antes (marco `AppShell`/`TopNav` en cliente); la segunda, con el marco de servidor;
la última, con la purga de `astryx.css` y las islas.
El HTML de la portada pasa de 66 KB (12,6 KB en br) antes a 10,9 KB (2,5 KB en br) después: ya no lleva
las clases ni el payload de hidratación del marco de Astryx. Añade una fila al cambiar de forma notable lo que carga
una ruta.

### Registro de Lighthouse (informativo)

Con el Chromium de Playwright del contenedor sf-agent; dependen de la máquina y nunca bloquean.

| Fecha | Comando | Perfil | Rendimiento | Accesibilidad | Buenas prácticas | SEO |
|---|---|---|---:|---:|---:|---:|
| 2026-11-19T16:48:46Z | `pnpm build && pnpm lighthouse` | móvil | 96 | 100 | 96 | 91 |
| 2026-11-19T16:48:59Z | `pnpm build && pnpm lighthouse` | desktop | 100 | 100 | 96 | 91 |

### CSS de Astryx

`globals.css` importa `astryx.css` entero, y `web/postcss-astryx-purga.cjs` (plugin de PostCSS registrado en
`web/postcss.config.mjs`) lo purga en el build: lee los imports `@astryxdesign/core/<Componente>` de
`web/src` (sin tests), recorre el JS precompilado de esos componentes en `dist/` con todo lo que importan y
deja solo las reglas cuyas clases StyleX aparecen ahí. Lista segura: reglas sin clases StyleX (reset,
`:root`, `[data-…]`, tokens), clases `astryx-*`, `@layer`, `@property`, `@keyframes` y `@font-face`. Es
determinista y falla el build con un error claro si no puede leer `web/src` o un componente importado.

| CSS de la portada | Antes de la purga | Después |
|---|---|---|
| `astryx.css` | 273,9 KB / 34,0 KB br | ~94 KB / ~14 KB br |
| **CSS total** | **308,5 KB / 39,0 KB br** | **128,8 KB / 17,0 KB br** |

Con la purga, el CSS va en un único chunk. Un componente nuevo de Astryx trae sus estilos con solo
importarlo desde `web/src`; si se usa desde fuera de `web/src`, la purga no lo ve. Lo vigila
`tests/build/css-astryx.test.ts` (`pnpm test:build`): CSS de la portada < 60 % de 308 KB, las clases del HTML
y de los componentes importados presentes, ninguna regla propia de `Table` o `Carousel`, reset y tema.

Astryx 0.7.16 no ofrece carga parcial, comprobado el 2026-11-19 (y otra vez el 2026-11-19 antes de la purga):

- CSS por componente: no. `exports` de `@astryxdesign/core` solo tiene `reset.css`, `astryx.css` y
  `tailwind-theme.css`, y `pnpm --dir web exec astryx docs styling-overview` dice de `astryx.css`
  «Prebuilt component styles. Required on every path».
- Capas: sí (`@layer reset, astryx-base, astryx-theme`), pero ordenan la cascada, no quitan bytes.
- Purgado con lista de componentes o variante reducida: no (ni en `astryx docs styling`, ni en
  `astryx search "css"`, ni en el CHANGELOG).

La purga parte del código fuente de los componentes importados (no del HTML exportado), así que conserva
también los estilos de estados que solo pinta el cliente (hover, abierto, tooltip). El CSS de la portada
sigue por encima de 120 KB (el tema neutro son 28,3 KB); ese criterio queda como mejora pendiente (no
bloquea).

## Entrega y seguridad

- `pnpm build` precomprime `web/out` (`.br` y `.gz`) y Hono los sirve según `Accept-Encoding`.
- Toda respuesta lleva CSP, `X-Frame-Options`, `Referrer-Policy`, COOP y `nosniff`; HSTS si `BASE_URL` es
  https o el proxy manda `x-forwarded-proto: https`. La CSP permite `'unsafe-inline'` porque el export de
  Next inlinea los scripts de hidratación (deuda aceptada).

## Licencia

MIT (ver [LICENSE](LICENSE)). Sin servicios de pago, sin cuentas y sin claves: todo funciona en local.
