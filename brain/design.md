# Diseño

Dirección visual del producto. La fija la máquina de Diseño (`docs/DESIGN.md`, fuente de verdad con el
detalle de cada módulo) y la aplica el bootstrap en el fichero de tokens del stack,
`web/src/app/globals.css`, con la UI en `web/src/ui` (`tokens_kind: astryx`). Toda entrega que toque
pantallas la cumple; el revisor de UI la comprueba con capturas. Mapa de pantallas: `docs/design/screens.yaml`.
**Puerta:** sin `docs/design/APROBADO.md` (7 maquetas del PRD F3) no se construye interfaz.

## Intención
- **Para quién:** Lucía, 29 años, en el sofá con el móvil un jueves por la noche, harta de hacer de
  organizadora. No negocia: mira (si quiere) y aprueba. Iker llega desde el repo en el ordenador.
- **El verbo:** *cerrar* el plan. Cada pantalla empuja hacia un plan final aprobado y pegado en el grupo.
- **Qué manda:** en la mesa, lo último que ha pasado y lo cerca que está el acuerdo (la línea de rondas); al
  final, el billete del plan. Se esconde el detalle estructurado de cada propuesta (plegado en su burbuja) y
  las preferencias de cada agente (en su ficha, nunca en la mesa).
- **Cómo se siente:** una sobremesa en una terraza de Lavapiés. Tres amigos con voz propia discuten con
  gracia y el camarero (el moderador) apunta en la pizarra y canta la ronda. Cálido, se lee rápido, con
  humor y serio con el dinero y los límites. Lo contrario de una encuesta de fechas corporativa.

## Competencia y tendencias (docs/COMPETENCIA.md)
- **Ficha del encargo:** herramienta web sin cuenta, en local, con portada escaparate (manda la
  herramienta). Industria: ocio y coordinación de planes entre amigos en Madrid; además, referencia open
  source de A2A. **Objetivo medible:** quedadas en estado `aprobada` que acaban en «Copiar para WhatsApp» o
  «Añadir al calendario»; en la portada, % de visitas que pulsan «Quedada rápida» o «Crear una quedada»;
  «Crear agente» ≤ 3 min. Secundarios: que la transcripción entretenga, que las garantías se crean, que Iker
  abra la agent card. Sin SEO (app local).
- **Competencia:** encuestas y calendarios (Doodle, Rallly, When2meet, Howbout) resuelven el *cuándo*;
  catálogos e invitaciones (Fever, esMadrid, Partiful, Timeleft) dan opciones o invitan. Nadie decide *qué*
  a partir de lo que quiere cada uno, ni responde «¿cuánto me cuesta?, ¿cómo llego sin coche?, ¿por qué este
  plan?, ¿respeta lo que no quiero?, ¿y si no me vale?».
- **Nos parecemos** (para parecer serios): fondo claro, un CTA fuerte y único, 3 pasos, «sin cuenta, con un
  enlace», FAQ y cifras de confianza.
- **Nos diferenciamos** (para que nos recuerden): plan concreto con precio «orientativo», cómo llegar sin
  coche, el motivo (acuerdo o votación) y garantías escritas en código; ladrillo sobre crema frente al
  índigo/violeta de la categoría (Rallly #4F46E5, Partiful #4C2EE4) y al azul noche de Fever; la portada
  **es** una negociación en marcha; personajes SVG propios en lugar de fotos de banco; tono de tú, sin jerga
  de «IA» ni «agentes» en la primera línea.
- **Páginas y módulos** (objetivo · tipo):
  - Portada `/`: cabecera (orientar, barra 56 px) · hero (convertir: titular, promesa, «Quedada rápida»
    primario visible a 360 × 800 y «Crear una quedada» secundario, «Gratis · sin cuenta · en tu ordenador»)
    · demo en directo (mostrar: la mesa real reproduciendo `content/demo/ejemplo.json`, < 2 s, «Haz la tuya»)
    · garantías del código (confianza: 3 cifras) · los cuatro personajes (mostrar + convertir: carrusel con
    snap en móvil, 4 columnas en escritorio, «Crear el mío a partir de…») · cómo va en 3 pasos (informar) ·
    qué planes salen (informar: iconos y «Precios orientativos, revisados el …») · preguntas (informar: FAQ
    plegable) · para desarrolladores (orientar a Iker: agent card y repo, en mono) · pie (MIT, repo).
    En móvil, barra inferior fija con «Quedada rápida» cuando el hero sale de la vista.
  - La mesa `/mesa/:id` (**ancla**): cabecera de quedada (72 px, avatares, fecha y línea de rondas) · hilo
    (burbujas y rótulos) · marcador (columna ≥ 1024 px, panel en móvil) · billete del plan final ·
    aprobación (fila por agente, «Me vale» primario, «Reaperturas: 1 de 2») · enlaces de aprobación ·
    cierre («Copiar para WhatsApp» primario, «Añadir al calendario»). Sin CTA mientras se negocia.
  - Nueva quedada `/nueva/`: elige 2-3 agentes (Cards seleccionables, «2 de 3 elegidos») · elige finde (4
    chips, el próximo marcado) · barra inferior con resumen y **Empezar**.
  - Mis agentes `/agentes/`: cabecera con **Crear agente** · rejilla de `TarjetaPersona` («Ejemplo» /
    «Tuyo»; Editar · Restaurar · Borrar) · vacío de propios con la mesa y una silla libre.
  - Crear agente `/agentes/nuevo/`: paso 1, 5 tarjetas (4 personas + «En blanco») · paso 2, 3 campos
    (nombre, presupuesto, líneas rojas) + «Más ajustes» plegado (Personalidad / Preferencias) · **Guardar**.
  - Editar agente `/agentes/:id`: formulario completo, «Restaurar original» o «Borrar» con confirmación,
    **Guardar cambios**.
  - Historial `/historial/`: Table en escritorio y Cards en móvil, con mini línea de rondas y estado en texto
    + icono · vacío con la mesa vacía y **Quedada rápida**.
  - Transcripción `/historial/:id`: la mesa en solo lectura; «Repetir con los mismos» (secundario).
  - Aprobar `/aprobar/:id`: «Votas por Marcos, el del sofá» · billete · **Me vale** / «No me vale» (56 px;
    motivos en chips + comentario ≤ 140) · hecho · enlace no válido (billete roto).
- **Referencias de diseño (de las que parte cada página):**
  - Portada ← portada de Partiful (https://partiful.com): titular corto con CTA doble, 3 pasos y prueba
    social (aquí, las garantías); la imagen del hero se sustituye por la demo viva.
  - Burbujas e hilo ← Team Messaging de Hatypo (https://contra.com/p/6lrllFlM-team-messaging-mobile-app):
    aire entre mensajes, separadores e indicador de escritura; sin lados izquierdo/derecho.
  - Billete y /aprobar ← página de evento de Partiful (https://partiful.com/e/S9m7mAA0avBXnFR6rgf0):
    insignia, título, fecha, sitio, invitados con estado y botones de respuesta.
  - Crear agente ← test por pasos de Timeleft (https://timeleft.com): un paso por pantalla, tarjetas con un
    solo CTA. FAQ ← su `<details>`.
  - Tarjetas de personaje y chips ← Friday de Purrweb (https://www.purrweb.com/portfolio/friday/): el rol
    junto al nombre.
  - Marcador ← tabla participantes × opciones de Rallly (https://rallly.co) y el ranking forzado de Smashing.
  - Paletas vistas (Mobbin): Partiful, Luma, Meetup, Eventbrite, Discord. Partimos de la calidez de Meetup
    (texto marrón #6B3E1D, acento rojo) y la llevamos a tierra (#B2391B, tinta café).
  - Tendencias aplicadas: botones en lugar de texto, sin autoscroll forzado, resultado compartible, datos
    estructurados con ranking forzado, gamificación ligera. No aplicadas: oscuro por defecto, navegación
    experimental o 3D, el chat como forma de interacción.

## Mundo del producto
- **Vocabulario:** la quedada, la mesa de terraza (velador de mármol), la ronda (de cañas y de
  negociación), el camarero que canta y apunta en la pizarra, la línea de metro y su estación de destino, el
  billete, el punto de encuentro (Sol), la servilleta donde se apunta y se tacha, «me vale», la línea roja,
  el bote común.
- **Colores del mundo → tokens:** ladrillo de las corralas de Lavapiés #B2391B (acento) · crema de servilleta
  y mármol #F6F0E7 (fondo) · tinta café #241A14 (texto) · lápiz sobre pizarra #5A4A3F (secundario) · canto
  del mármol #958373 (bordes) · verde botella del quiosco #1E7A3C («me vale») · ámbar del toldo #9A5B00
  (aviso) · vino tinto #9F1239 (error). Colores de agente (dato en `content/personas/*.json`, no tokens):
  Lucía mostaza #A86F00, Marcos azul pizarra #3B4F8F, Ana ciruela #6E4A9E, Dani petróleo #13707A.
- **Firma: la línea de rondas.** La negociación como una línea de metro: cada estación una ronda (círculos de
  12 px unidos por trazo de 4 px), la actual rellena de ladrillo, el destino (plan final) un cuadrado; una
  reapertura dibuja un ramal. Aparece en `ContadorRondas` (cabecera de la mesa, «Ronda 3 de 6» en mono), en
  el billete («Llegada en la ronda 4 · Acuerdo»), en cada fila del historial (destino lleno = aprobada, hueco
  = pendiente, aspa = sin acuerdo), en la demo de la portada y en «Cómo llegar».
- **Defaults rechazados:**
  1. Burbujas de WhatsApp (yo a la derecha) → todos los agentes a la izquierda con avatar, nombre y franja
     de color; el moderador es un **rótulo centrado en mono** («— RONDA 3 —», «ACUERDO»).
  2. Hero con captura en un iPhone → la **mesa real reproduciéndose** en el hero.
  3. Tarjeta de resultado genérica → el **billete** troquelado con rótulos en mono QUÉ / CUÁNDO / DÓNDE /
     CUÁNTO / CÓMO LLEGAR y sello «ACUERDO» o «ELEGIDO POR VOTACIÓN».
  4. Barras de porcentaje de encuesta → **marcador con cifras 0-10** por agente y vetos tachados con motivo.
- **Dirección:** crema, ladrillo y tinta con un solo color fuerte (el ladrillo) para la acción y la ronda en
  curso; títulos en Bricolage Grotesque, texto en Figtree a 16 px, cifras, horas y precios en JetBrains
  Mono. Humor en la voz de los personajes, seriedad en los números.

## Imágenes y señales de confianza
- **Sin fotos.** Todo SVG propio con la paleta, trazo de 2 px y formas planas, en `web/public/img/` o como
  componente React en `web/src/ui/`:
  1. Avatares de las 4 personas (círculo de su color, dibujo en blanco y un rasgo reconocible sin color:
     Lucía girasol y boca abierta; Marcos párpados a media asta y manta; Ana hucha; Dani gorro y mochila), en
     32, 40 y 64 px, más 6 genéricos (gafas, bigote, flequillo, gorra, pendientes, barba).
  2. La mesa vista desde arriba (velador crema con canto #958373 y 3 sillas-avatar): portada «Cómo va»,
     vacío de Historial (sillas vacías) y de Mis agentes (una silla libre).
  3. Línea de rondas, dibujada en código.
  4. 12-15 iconos de tipo de plan (24 px): billete, tarjetas de propuesta y «Qué planes salen».
  5. Sellos «ACUERDO» (tinta) y «ELEGIDO POR VOTACIÓN» (ladrillo), borde doble girado −4°.
  6. Billete roto en dos mitades: /aprobar y errores.
  7. Logotipo: «quedada» en Bricolage Grotesque ExtraBold minúscula en tinta, con el símbolo de una estación
     de destino en ladrillo a la que llegan tres trazos; favicon, solo el símbolo.
- **Señales de confianza** (datos reales, nunca inventados ni «pendiente»): garantías con las cifras de los
  tests de propiedades («0 planes fuera de líneas rojas en 200 semillas», «≤ 6 rondas, < 30 s», «0 €, 0
  cuentas»); «orientativo · revisado el …» con el `revisado_el` de cada plan y su web oficial o búsqueda
  sugerida; el motivo de cada decisión y los vetos con su categoría; «sin cuenta» en el hero, /aprobar y el
  FAQ; código abierto MIT y la agent card. Si la demo no carga, se ve el billete final estático de la demo.

## Tokens (`web/src/app/globals.css`)
- Tema base `@astryxdesign/theme-neutral` 0.7.16 y sus overrides bajo `[data-astryx-theme="neutral"]` (no en
  `:root`), después del import del tema. **Solo tema claro** (`color-scheme: light`; Modo oscuro: no).
- Mismos nombres y valores que `docs/design/tokens.css` (lo genera la fábrica; no se edita a mano; lo vigila
  `sf design tokens-check`):

| variable | valor |
|---|---|
| `--color-accent` | #B2391B |
| `--color-on-accent` | #FFFFFF |
| `--color-background-surface` | #FFFFFF |
| `--color-background-muted` | #F6F0E7 |
| `--color-text-primary` | #241A14 |
| `--color-text-secondary` | #5A4A3F |
| `--color-border` | #958373 |
| `--color-success` | #1E7A3C |
| `--font-family-heading` | "Bricolage Grotesque", Figtree (`var(--font-figtree)`), sistema |
| `--font-family-body` | Figtree (`var(--font-figtree)`), sistema |
| `--font-size-sm / base / lg / xl / 2xl` | 0.875 / 1 / 1.125 / 1.375 / 1.75 rem |
| `--font-weight-bold` | 700 |
| `--radius-element` | 0.75rem |
| `--border-width` | 1px |

- Extras del producto en el mismo bloque: `--color-background-body` #F6F0E7, `--color-background-card`
  #FFFFFF, `--color-warning`/`--color-text-warning` #9A5B00, `--color-error`/`--color-text-error` #9F1239,
  `--color-text-success` #1E7A3C, `--color-text-accent` #B2391B y la mono en `--font-family-code`
  («JetBrains Mono», ui-monospace) — el tema la llama así, no `--font-family-mono`.
- Fuentes: Figtree ya va con `next/font/local`. **Bricolage Grotesque y JetBrains Mono (OFL-1.1) faltan:**
  hay que añadir sus `.woff2` a `web/public/fonts/` (ADR 0007, sin CDN); hasta entonces caen a la reserva.
- Espaciado: la escala de 4 px del tema, sin cambios. Radios: 12 px en burbujas, tarjetas y billete; 999 px
  en chips y avatares (`--radius-full`).
- Profundidad: superficie blanca con borde de 1 px sobre fondo crema, **sin sombras ni degradados**; el
  billete lleva borde de 2 px en tinta. Un solo acento (ladrillo).
- Reglas del color: el color de un agente nunca lleva texto (va en la franja, el fondo del avatar y el punto
  del marcador; el nombre va en tinta); los semánticos siempre con icono y palabra (✓ Me vale,
  ⚠ Reconectando, ✕ Sin plan); el ámbar de aviso solo en rótulos del moderador y banners.
- Contrastes verificados (DESIGN.md, «Paleta»): tinta/superficie 17:1, secundario 8.45:1, blanco/ladrillo
  6.01:1, borde 3.64:1, éxito 5.38:1, aviso 5.43:1, error 8.02:1, colores de agente ≥ 4.25:1 (gráfico).

## Componentes (`web/src/ui`)
- Componentes de `@astryxdesign/core` (un import por componente): Heading, Text, VStack, Card, Button (un
  primario por pantalla), Table, EmptyState, Badge, Banner, Field, TextInput, SelectableCard… Props con
  `pnpm --dir web exec astryx component <Nombre>`.
- Marco: `web/src/ui/Frame.tsx` (servidor) con la isla `Nav.tsx`, aplicado en `layout.tsx`; sustituye a
  AppShell/Layout. Ninguna pantalla sin navegación salvo /aprobar (pública de un solo paso).
- **Composiciones nuevas** (en `web/src/ui/`, solo Astryx y tokens; se crean con su entrega, no antes):
  `LineaRondas` (cabecera, billete, mini), `BurbujaAgente`, `RotuloModerador` (ronda, acuerdo, votación,
  aviso, error), `TarjetaPropuesta`, `Marcador`, `ContadorRondas`, `TarjetaPlanFinal` (oficial, plan tipo,
  en casa; con sello), `EstadoAprobacion`, `BotonesAccion`, `TarjetaPersona`, `AvatarPersona` (SVG),
  `EtiquetasLineasRojas`, `FormAgente`, `BarraCTA`, `DemoPortada`.
- **Estados de la mesa** (cada uno con captura): cargando (línea gris y 3 burbujas esqueleto) · en curso
  (estación en ladrillo y «Dani está pensando…») · acuerdo (rótulo y sello en tinta) · votación («es el que
  menos disgusta al que más disgusta: puntuación mínima 6/10») · sin plan posible (billete roto y
  restricciones en chips) · agente que no responde (rótulo de aviso) · reconectando (banner fijo) ·
  esperando aprobaciones («Falta: Marcos») · aprobada (sello y «Copiar para WhatsApp») · reabierta (ramal y
  cita del dueño).
- Estados obligatorios en toda pantalla con datos o formulario: vacío, error y confirmación.

## Patrones de pantalla
- **Portada:** manda el hero con la demo; sigue la confianza y los personajes; se esconde lo de Iker (abajo,
  en mono). Heading de 2.25-3rem con clamp y «Quedada rápida» de 48 px; escritorio en rejilla 40/60 con la
  demo a la derecha; móvil apilado con el primer mensaje visible a 800 px. Demo en Card de 420 px de alto en
  móvil, scroll interno sin autoscroll si el usuario sube. Cifras en mono a 2.5rem. FAQ a 65ch.
- **Mesa:** manda el hilo; sigue la línea de rondas y el marcador; se esconde el detalle de cada propuesta.
  Escritorio: hilo 2/3 (máx. 680 px) y marcador 1/3 fijo. Móvil: marcador como panel desde la cabecera. El
  billete entra al final del hilo y la barra inferior pasa a la aprobación.
- **Nueva quedada:** una columna; Cards pulsables con check y borde de 2 px de ladrillo al elegirse; barra
  inferior con «Empezar».
- **Mis agentes:** rejilla de `TarjetaPersona` (1 columna en móvil, 3 en escritorio), acciones en Button
  terciario, EmptyState con la mesa ilustrada.
- **Crear agente:** pasos; 5 Cards grandes y luego 3 campos con `<details>` «Más ajustes» y dos Heading
  («Personalidad», «Preferencias»); errores bajo cada campo con icono.
- **Historial:** Table en escritorio, Cards en móvil. **Aprobar:** columna de 480 px, billete y dos Buttons de
  56 px.
- Densidad media y aireada: 12 px entre burbujas, 24 px arriba y abajo de cada rótulo de ronda.

## Textos
- De tú y en plural («vuestros agentes», «os vale»), frases cortas; el humor es de los personajes, la
  interfaz es clara y sobria. Nada de «IA», «LLM» ni «A2A» de cara a Lucía. El moderador habla como un
  camarero: «Ronda 3. Quedan dos propuestas en la mesa.» Al usuario se le nombra por su agente («Votas por
  Marcos»).
- Botones: «Quedada rápida», «Crear una quedada», «Empezar», «Me vale», «No me vale», «Copiar para
  WhatsApp», «Añadir al calendario», «Copiar enlace», «Crear agente», «Guardar».
- Vacíos: «Aquí guardaremos vuestras quedadas. La primera tarda menos que el grupo en decir «me da igual».» ·
  «Aún no tienes agente propio. Copia a uno de estos y cambia 3 cosas.»
- Errores: «El presupuesto no puede ser negativo.» · «La terquedad va de 1 a 5.» · «La franja acaba antes de
  empezar: revisa la hora de fin.» · «Se ha cortado la conexión. Reconectando… no te perderás nada.» ·
  «Este enlace no vale: está caducado o mal copiado. Pide uno nuevo a quien organiza.» · «No hay ningún plan
  que cumpla las líneas rojas de todos. Choca: …»
- Confirmaciones: «Enlace copiado.» · «Copiado. Pégalo en el grupo.» · «Hecho: Marcos dice que le vale.»

## Lista de comprobación visual
1. A 360 × 800, la primera pantalla de la portada muestra el titular, «Quedada rápida» y el primer mensaje
   de la demo sin scroll.
2. Un solo botón en ladrillo por pantalla («Quedada rápida»; «Me vale» o «Copiar para WhatsApp»; «Empezar»).
3. La línea de rondas aparece en la cabecera de la mesa, en el billete y en cada fila del historial.
4. Los rótulos del moderador van en mono, centrados y sobre crema; ninguna burbuja a la derecha.
5. Cada burbuja tiene avatar y nombre visibles; en escala de grises se distingue a los 4 agentes.
6. El billete muestra QUÉ, CUÁNDO, DÓNDE, CUÁNTO («orientativo» y fecha) y CÓMO LLEGAR, con su sello.
7. La portada tiene el bloque de garantías con 3 cifras grandes en mono.
8. Ningún texto dice «pendiente», «TODO» ni «lorem»; ningún hueco gris vacío (los vacíos llevan la mesa).
9. Fondo de página crema (#F6F0E7) y tarjetas blancas; sin degradados, sombras ni modo oscuro.
10. Cuerpo ≥ 16 px, botones ≥ 44 × 44 px, sin scroll horizontal a 320 y 1440 px.
11. Cifras, horas y precios en mono; títulos en Bricolage Grotesque, no en la fuente del sistema.

## Reglas para las entregas
1. Las vistas componen con componentes de Astryx y las composiciones de `web/src/ui/`. Nada de `<style>`,
   `style={{}}` ni colores, tamaños o fuentes sueltos; solo variables del tema.
2. Si falta un componente, se compone en `web/src/ui/` con Astryx y tokens, no se improvisa en la vista.
3. Texto en español, frases cortas, sin jerga técnica de cara al usuario.
4. Móvil primero en tablas anchas: envoltorio con scroll horizontal y columnas clave.
5. `prefers-reduced-motion` en toda animación; contraste AA; agente distinguible sin color.
