# Diseño

Dirección visual del producto. La fija la máquina de Diseño (docs/DESIGN.md) y la aplica el bootstrap en
el fichero de tokens del stack, `<tokens_file>`, con la UI en `<ui_dir>` (rutas y `tokens_kind` del bloque
`design` de `stacks/<stack>/harness.yaml`; el adaptador sustituye estos marcadores por las rutas reales y
deja solo la variante de su `tokens_kind`: `theme-ts` o `astryx`). Toda entrega que toque pantallas la
cumple; el revisor de UI la comprueba con capturas.

## Intención
- Para quién es (persona concreta, no "usuarios") y en qué momento abre la herramienta.
- Qué debe conseguir (el verbo). Qué manda en cada pantalla y qué se esconde.
- Cómo debe sentirse, en palabras con significado (no "limpio y moderno").

## Competencia y tendencias (docs/COMPETENCIA.md)
- Qué webs compiten por el mismo cliente: qué cuentan, qué señales de confianza dan, cómo se contacta, sus paletas y tipografías.
- Plan de contenido: qué cuenta cada pantalla principal y en qué orden; qué respondemos que la competencia no responde.
- Ficha del encargo: tipo de web, industria y objetivo medible.
- Páginas y módulos: el objetivo y el tipo de cada módulo (posicionar, confianza, mostrar resultados, convertir, informar) y su orden.
- Plantillas, páginas y paletas de la industria (con URL) de las que parte cada página y módulo, y qué se adaptó.
- En qué nos parecemos a la categoría (para parecer serios) y en qué nos diferenciamos (para que nos recuerden).

## Mundo del producto
- Conceptos y vocabulario del dominio que la interfaz usa.
- Colores que existen en ese mundo y de dónde salen los tokens, contrastados con el mapa de paletas de la competencia.
- Firma: el elemento visual o estructural que solo podría existir en este producto, y dónde aparece.
- Defaults rechazados y qué los sustituye.

## Imágenes y señales de confianza
- Qué foto, ilustración o gráfico lleva cada pantalla principal y de dónde sale; qué se ve mientras no exista.
- Qué datos reales del cliente se muestran (años, registro, zonas, reseñas, garantías) y dónde.

## Tokens (`<tokens_file>`)
Con `tokens_kind: theme-ts`:
- Superficies `--surface-0..2`, texto `--ink-1..4`, bordes `--edge-1..3`, acento `--brand`, semánticos `--ok/--warn/--bad`.
- Tipografía `--font` / `--font-mono` y escala `--text-*`. Unidad de espaciado `--space` y radios `--radius-*`.
- Profundidad: bordes y superficies; `--shadow-1` solo donde DESIGN.md la define. Un acento, más `--brand-2` si DESIGN.md le da un único uso. Sin degradados.

Con `tokens_kind: astryx`:
- Tema base de Astryx que fija DESIGN.md y sus overrides en el fichero de tokens, bajo el selector `[data-astryx-theme]` (no en `:root`).
- Color `--color-*`, tipografía `--font-*`, espaciado `--spacing-*` y radios `--radius-*`, con valor claro y oscuro según la tabla de overrides de DESIGN.md.
- Profundidad: la del tema; un acento de marca. Sin degradados.

## Componentes (`<ui_dir>`)
Con `tokens_kind: theme-ts` (componentes y clases propios del design system en `<ui_dir>`):
- Marco: `page()` con marca, `nav()` y contexto de usuario (`who`). Ninguna pantalla sin navegación salvo las públicas de un solo paso.
- `pageHead`, `card`, `table` (celdas `cell-free`/`cell-busy`/`cell-block`), `field`+`input`, `button` (un `primary` por pantalla; `quiet`, `ghost`, `danger`), `badge`, `alert`, `empty`, `stat`, `kv`.

Con `tokens_kind: astryx` (componentes de `@astryxdesign/core`; en `<ui_dir>` solo el marco y composiciones de ellos):
- Marco: AppShell/Layout con navegación y contexto de usuario. Ninguna pantalla sin navegación salvo las públicas de un solo paso.
- Heading, Text, Card, Table, Button (un primario por pantalla), EmptyState y los demás de Astryx; consulta sus props en el STACK.md del stack.

En los dos casos, estados obligatorios: vacío, error y confirmación en toda pantalla con datos o formulario.

## Reglas para las entregas
1. Las vistas componen con los componentes del design system del stack. Nada de `<style>` ni colores, tamaños o fuentes sueltos.
2. Si falta un componente, se añade al design system del stack con sus tokens (o como composición de componentes de Astryx), no se improvisa en la vista.
3. Texto en español, frases cortas, sin jerga técnica de cara al usuario.
4. Móvil primero en tablas anchas: envoltorio con scroll horizontal y columnas clave.
