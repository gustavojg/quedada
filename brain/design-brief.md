# Brief de diseño — Quedada
Estado: borrador

## Objetivos y público
- **Para quién:** Lucía Herrero, 29 años, diseñadora en Lavapiés. Abre Quedada el jueves por la noche desde el
  sofá, en el móvil (360 px), justo después del «¿qué hacemos el finde?» del grupo de WhatsApp que comparte con
  Marcos y Dani. Ninguno tiene coche y nadie quiere hacer de organizador. Marcos entra desde un enlace de
  WhatsApp, sin cuenta, solo para votar. Iker, desarrollador, llega desde el repo en el ordenador.
- **El verbo:** *cerrar* el plan. Lucía no negocia: mira (si quiere) y aprueba.
- **Objetivo medible:** quedadas en estado `aprobada` que acaban en «Copiar para WhatsApp» o «Añadir al
  calendario». En la portada, el porcentaje de visitas que pulsan «Quedada rápida». En «Crear agente», menos de
  3 minutos.
- **Qué manda en cada pantalla:**
  - Portada: la demo de una negociación reproduciéndose y «Quedada rápida».
  - Mesa: lo último que ha pasado y lo cerca que está el acuerdo.
  - Final: el billete del plan con «Me vale».
  - Aprobar: el billete y dos botones.
  - Mis agentes: los personajes.
  - Historial: cómo acabó cada quedada.
- **Cómo se siente:** una sobremesa en una terraza de Lavapiés. Los personajes discuten con gracia y el
  camarero (el moderador) canta la ronda y la apunta en la pizarra. Es cálido y se lee rápido, y va en serio con
  el dinero y con las líneas rojas.

## Competencia y referencias
Abiertas el 2026-11-28 (detalle de 8 competidores y sus colores en `docs/COMPETENCIA.md`). Encuestas y
calendarios (Doodle, Rallly, When2meet) resuelven el *cuándo*. Catálogos e invitaciones (Fever, esMadrid,
Partiful, Timeleft) ofrecen *opciones* o *invitan*. Ninguno decide *qué* hacer a partir de lo que quiere cada
uno, ni contesta «¿cuánto me cuesta?», «¿cómo llego sin coche?» o «¿por qué este plan?».
- https://partiful.com — estructura y tono: un titular corto con dos CTA («Create event» / «Get the app»), un
  explicador de 3 pasos («One link. Everyone's in.») y reseñas como prueba social. Su copy desenfadado lo llevamos a
  castellano de tú. Su página de evento (insignia, título, fecha, sitio, invitados con estado, botones de
  respuesta) da el orden del billete y de /aprobar. No tomamos su violeta (#4C2EE4).
- https://timeleft.com — estructura: los 3 pasos, la cifra de confianza junto al CTA («4M+ members») y un FAQ
  en acordeón al final. Su test de personalidad por pasos, con un solo CTA por pantalla, es el modelo de «Crear
  agente». No tomamos las fotos de banco de gente brindando.
- https://rallly.co — estructura del marcador: la tabla de participantes × opciones. La adaptamos a cifras
  0-10 por agente, con los vetos tachados. Tomamos también la promesa «sin cuenta, con un enlace». No tomamos su
  índigo (#4F46E5) ni su aspecto de herramienta de oficina.
- https://www.esmadrid.com/que-hacer-este-fin-semana-en-madrid — contenido: el vocabulario de Madrid («planes
  para el fin de semana», zonas, horarios gratis de museos) y la seriedad institucional con los datos. No tomamos
  su maquetación editorial de portal turístico.
- https://feverup.com/es/madrid — imagen e información: tarjetas con el precio visible y chips de ambiente
  («Cultura», «Romántico», «Familia»). De ahí salen nuestros iconos de tipo de plan y el «cuánto» siempre a la
  vista. No tomamos su azul noche (#10212E), los descuentos tachados ni la urgencia comercial.

**Nos parecemos** en el fondo claro, un CTA fuerte y único, los 3 pasos, «sin cuenta» y el FAQ. **Nos
diferenciamos** en que la portada *es* el producto funcionando, en que el resultado es un plan concreto con
precio por persona y cómo llegar sin coche, y en el color: la categoría usa índigo y violeta, y nosotros
ladrillo sobre crema.

## Estructura de pantallas y jerarquía
Recorrido: Portada → (Quedada rápida | Nueva quedada) → **Mesa (pantalla ancla)** → Aprobar → Historial; y
aparte, Mis agentes → Crear agente.
1. **Portada `/`.**
   - Manda el hero: el titular «Vuestros agentes discuten el plan. Vosotros solo decís «me vale».» y «Quedada
     rápida», visible a 360 × 800 sin hacer scroll.
   - Al lado (en escritorio) o debajo (en móvil), la demo viva de la mesa.
   - Después: tres garantías con cifras («0 planes fuera de tus líneas rojas», «≤ 6 rondas, < 30 s», «0 € y 0
     cuentas»), los cuatro personajes, los 3 pasos, qué planes salen y el FAQ.
   - Se esconde, abajo y en mono, la banda para desarrolladores (la agent card y el repo MIT).
   - En móvil, una barra inferior con «Quedada rápida» aparece cuando el hero sale de la vista.
2. **Nueva quedada `/nueva/`.** Manda la elección de 2-3 agentes. Sigue el finde, en chips. «Empezar» va en
   una barra fija.
3. **Mesa `/mesa/:id` (ancla).**
   - Manda el hilo de burbujas.
   - Arriba, la cabecera con los participantes y la **línea de rondas**.
   - El marcador va en una columna lateral en escritorio y en un panel desplegable en móvil.
   - Al final llega el billete del plan, con la aprobación por agente, y después «Copiar para WhatsApp» y
     «Añadir al calendario».
   - Se esconde el detalle de cada propuesta (plegado en su burbuja). Las preferencias de los agentes no
     aparecen nunca en la mesa.
4. **Aprobar `/aprobar/:id`.** Una columna de 480 px: «Votas por Marcos», el billete y «Me vale» / «No me
   vale». Con «No me vale» aparecen los motivos en chips.
5. **Mis agentes `/agentes/` y Crear agente `/agentes/nuevo/`.**
   - Mis agentes: una rejilla de tarjetas de personaje.
   - Crear agente: paso 1, elegir plantilla; paso 2, tres campos (nombre, presupuesto, líneas rojas). El resto
     va plegado en «Más ajustes».
6. **Historial `/historial/` y transcripción.**
   - Cada fila lleva la fecha, los avatares, el plan, el estado en texto con icono y una mini línea de rondas.
   - La transcripción es la mesa en solo lectura.

## Plantillas UI/UX y adaptación
- **Portada** ← portada de Partiful (https://partiful.com). Tomamos el titular con CTA doble y los 3 pasos.
  Cambiamos la captura en un iPhone por la mesa real reproduciéndose (el mismo componente de la app) y las
  reseñas por garantías con cifras de los tests.
- **Hilo de la mesa** ← chat de grupo (Team Messaging de Hatypo,
  https://contra.com/p/6lrllFlM-team-messaging-mobile-app). Tomamos el aire entre mensajes y el indicador de
  «está pensando…». Cambiamos dos cosas:
  - no hay «yo» a la derecha: todos los agentes van a la izquierda, con avatar, nombre y una franja de su
    color;
  - el moderador no es una burbuja: es un rótulo centrado en mono sobre crema («— RONDA 3 —»), como la pizarra
    del camarero.
- **Marcador** ← la tabla participantes × opciones de Rallly (https://rallly.co). Sustituimos las barras de
  porcentaje por cifras 0-10 en mono y los vetos tachados con su motivo.
- **Billete del plan final y /aprobar** ← página de evento de Partiful. Del ticket tomamos el borde troquelado,
  los rótulos QUÉ / CUÁNDO / DÓNDE / CUÁNTO / CÓMO LLEGAR y un sello girado «ACUERDO» o «ELEGIDO POR VOTACIÓN».
  Está pensado para copiarse tal cual a WhatsApp.
- **Crear agente** ← el test por pasos de Timeleft (https://timeleft.com). Un paso por pantalla, tarjetas
  enteras pulsables y un solo CTA.
- **FAQ** ← el acordeón de Timeleft, hecho con `<details>`.
- **Personajes** ← tarjetas con el rol junto al nombre (Friday de Purrweb,
  https://www.purrweb.com/portfolio/friday/). En móvil son un carrusel con scroll-snap.
- **Patrones que hay que construir:** el panel desplegable del marcador (diálogo o hoja inferior), el
  acordeón, el formulario con validación por campo, la región viva para los mensajes que llegan por SSE, la
  tabla del historial y el carrusel con snap.
- **Modern Web Guidance:** en esta sesión no se ha podido ejecutar `modern-web-guidance search` porque el CLI
  necesita una aprobación que nadie podía conceder. No se cita ninguna guía. La entrega que construya la UI
  tiene que buscar y recuperar las guías de cada patrón de la lista anterior antes de programarlo.
- **Baseline objetivo:** `Widely available` (`.mwgrc` del producto: `"baseline": "widely"`, sin funciones
  volátiles ni origin trials).

## Paleta
Tema claro: crema de servilleta y mármol de velador, ladrillo visto de las corralas de Lavapiés como único
color fuerte, y tinta café en lugar de negro. Contrastes calculados con la fórmula de luminancia relativa de
WCAG 2.x.

| Token | Hex | Contraste |
| --- | --- | --- |
| --surface-0 (tarjetas, burbujas, billete) | #FFFFFF | — |
| --surface-1 (fondo de página, rótulos del moderador) | #F6F0E7 | — |
| --ink-1 (texto principal, tinta café) | #241A14 | 17.0:1 sobre --surface-0 · 15.0:1 sobre --surface-1 |
| --ink-2 (texto secundario, horas, «orientativo») | #5A4A3F | 8.45:1 sobre --surface-0 · 7.46:1 sobre --surface-1 |
| --brand (ladrillo: botón principal, ronda actual, foco, enlaces) | #B2391B | 6.01:1 sobre --surface-0 · 5.31:1 sobre --surface-1 |
| --brand-ink (texto sobre ladrillo) | #FFFFFF | 6.01:1 sobre --brand |
| --edge-2 (bordes de controles y tarjetas) | #958373 | 3.64:1 sobre --surface-0 · 3.21:1 sobre --surface-1 |
| --ok (me vale, aprobada) | #1E7A3C | 5.38:1 sobre --surface-0 (también con texto blanco encima) |
| --warn (reconectando, no responde) | #9A5B00 | 5.43:1 sobre --surface-0 · 4.79:1 sobre --surface-1 |
| --bad (sin plan, enlace no válido) | #9F1239 | 8.02:1 sobre --surface-0 (también con texto blanco encima) |
| Lucía (mostaza, solo gráfico) | #A86F00 | 4.25:1 sobre --surface-0 (≥ 3:1, no lleva texto) |
| Marcos (azul pizarra, solo gráfico) | #3B4F8F | 7.77:1 sobre --surface-0 |
| Ana (ciruela, solo gráfico) | #6E4A9E | 6.70:1 sobre --surface-0 |
| Dani (verde pino, solo gráfico) | #13707A | 5.79:1 sobre --surface-0 |

- **Por qué ladrillo:** la categoría usa índigo y violeta (Rallly #4F46E5, Partiful #4C2EE4) o azul noche
  (Fever #10212E). Eventbrite y Meetup usan rojo puro. El ladrillo es tierra, es de Madrid y se ve a dos metros.
- **Reglas:**
  - Un solo botón ladrillo por pantalla.
  - El color de un agente nunca lleva texto: va en la franja de la burbuja, en el fondo del avatar y en el
    punto del marcador. El nombre siempre va en tinta.
  - Los semánticos van siempre con icono y palabra.
  - Sin degradados, sin segundo acento y sin sombras. La profundidad sale de la tarjeta blanca con borde sobre
    el fondo crema.
- En el stack (Astryx) se aplica como overrides de `@astryxdesign/theme-neutral`: `--color-accent`,
  `--color-background-surface`, `--color-text-primary`, etc. (tabla en `docs/DESIGN.md`, «Tokens»).

Modo oscuro: no

## Tipografía
- **Titulares: Bricolage Grotesque** (Google Fonts, licencia SIL OFL 1.1, variable, woff2 autoalojado). Es una
  grotesca con carácter de cartel de bar. Se usa a 700-800 con tracking −1 %, también en la marca «quedada» en
  minúscula.
- **Texto: Figtree** (Google Fonts, SIL OFL 1.1, ya en la plantilla). Humanista y legible a 16 px en el móvil.
- **Cifras y rótulos: JetBrains Mono** (SIL OFL 1.1) con cifras tabulares, para cuanto se canta o se
  cuenta: «RONDA 3 DE 6», «9/10», «18:30», «12 €», QUÉ / CUÁNDO.
- Las tres fuentes van en el repo como `.woff2`, sin CDN (lo exigen las pruebas visuales del PRD).
- **Escala (rem / px, interlineado):**
  - 0.875 / 14 (1.4): solo metadatos y rótulos;
  - 1 / 16 (1.5): cuerpo, el mínimo del PRD;
  - 1.125 / 18 (1.45): la voz de los agentes;
  - 1.375 / 22 (1.3): títulos de tarjeta y del billete;
  - 1.75 / 28 (1.2): titular de página;
  - titular de la portada: `clamp(2.25rem, 6vw, 3rem)`, de 36 a 48 px (1.1);
  - cifras de las garantías: 2.5rem / 40 px en mono.
- **Medida de lectura:** 65ch en el FAQ. Hilo de la mesa con un máximo de 680 px.

## Imágenes e iconografía
No hay fotos: el PRD prohíbe copiar imágenes de guías y webs, y las fotos de banco no dicen nada de este
producto. Cada imagen es una ilustración SVG propia, dibujada para el repo con licencia MIT, con la paleta, trazo de 2 px y
formas planas.
- **Avatares de las 4 personas** (círculo de su color con el dibujo en blanco y un rasgo que se reconoce sin
  color):
  - Lucía: girasol en el pelo;
  - Marcos: párpados a media asta y manta;
  - Ana: hucha;
  - Dani: gorro y mochila.

  Tamaños 32, 40 y 64 px. Para los agentes propios hay 6 avatares más del mismo estilo.
- **Portada:**
  - la demo viva es la imagen principal;
  - la mesa de velador vista desde arriba, con tres sillas que son los avatares, en el paso 2 de «Cómo va»;
  - los iconos de tipo de plan en «Qué planes salen».
- **Mesa y aprobar:**
  - la línea de rondas, dibujada en código como una línea de metro: estaciones de 12 px, la actual en
    ladrillo, el destino cuadrado y un ramal por cada reapertura;
  - de 12 a 15 iconos de tipo de plan, propios, de 24 px: museo, parque, mercado, sierra, terraza, concierto,
    teatro, escape room, karaoke, bolera, pádel, juegos en casa, cocinar, paseo y cine;
  - los sellos «ACUERDO» y «ELEGIDO POR VOTACIÓN»;
  - el billete roto, para «sin plan» y «enlace no válido».
- **Vacíos:**
  - Historial: la mesa con las sillas vacías;
  - Mis agentes: la mesa con una silla libre.

  Nunca un hueco gris ni un texto de relleno.
- **Mientras carga:** la línea de rondas en gris y burbujas esqueleto con la franja de color de cada agente. Si
  la demo no carga, se muestra el billete final estático de la demo.
- **Iconos de interfaz** (copiar, calendario, check, aviso, cerrar): los del juego que traiga Astryx si su
  licencia es MIT. Si no, se dibujan en el mismo trazo de 2 px. No se mezclan con los iconos de tipo de plan.
- **Logotipo:** «quedada» en Bricolage ExtraBold, en tinta, precedido de una estación de destino en ladrillo a
  la que llegan tres trazos. El favicon es solo el símbolo.

## Tono de los textos y lo que no debe parecer
- **Cómo habla:**
  - De tú y en plural («vuestros agentes», «¿os vale?»), con frases cortas.
  - El humor es de los personajes; la interfaz es clara y sobria.
  - El moderador habla como un camarero: «Ronda 3. Quedan dos propuestas en la mesa.»
  - Delante de Lucía no se dicen «IA», «LLM» ni «A2A». A2A solo aparece en la banda para desarrolladores.
- **Botones:** «Quedada rápida», «Crear una quedada», «Empezar», «Me vale», «No me vale», «Copiar para
  WhatsApp», «Añadir al calendario», «Copiar enlace», «Crear agente», «Guardar».
- **Mensajes:**
  - Vacío de historial: «Aquí guardaremos vuestras quedadas. La primera tarda menos que el grupo en decir «me da
    igual».»
  - Validación: «La franja acaba antes de empezar: revisa la hora de fin.»
  - Red: «Se ha cortado la conexión. Reconectando… no te perderás nada.»
  - Enlace: «Este enlace no vale: está caducado o mal copiado. Pide uno nuevo a quien organiza.»
  - Confirmación: «Copiado. Pégalo en el grupo.»
  - Votación: «Es el que menos disgusta al que más disgusta: puntuación mínima 6/10.»
- **Lo que no debe parecer:**
  - un panel SaaS oscuro con acento neón;
  - una encuesta de fechas corporativa en índigo, como Doodle o Rallly;
  - un clon de WhatsApp con burbujas verdes a la derecha;
  - un chatbot de «IA» con destellos y degradados violeta;
  - un portal de entradas con descuentos y urgencia;
  - una landing de plantilla con la captura del producto en un iPhone.
