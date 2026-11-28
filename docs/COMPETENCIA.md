# Competencia — Quedada

**Fecha:** 2026-11-28 · **Autor:** dirección de diseño.

**Búsquedas hechas (WebSearch):**
1. «app para decidir plan con amigos fin de semana grupo»
2. «group plans app friends decide what to do weekend»
3. «AI agents negotiate group plans for friends app»
4. «planes fin de semana Madrid qué hacer app»
5. Búsquedas de referencias de diseño, paletas y tendencias (ver «Referencias de diseño»).

**Cómo se ha mirado.** Las portadas y una página interior se abrieron con WebFetch. WebFetch devuelve el texto
sin CSS, y en esta sesión no había permiso para usar `curl`. Por eso los colores salen de tres fuentes, y en
cada caso se dice cuál: el web manifest de la propia web (`theme_color`, exacto), el repositorio público
(Rallly) o fichas de marca de terceros (Mobbin y ColorFYI, aproximado). Cuando no hay dato, pone «no
extraído». No se ha rellenado ningún color de memoria.

**Descartados como competidores:** las fichas de App Store (Planazo, GuruPlan, PlanApp, Now What?, Let's,
TheChecklist) y los artículos de prensa (Tom's Guide, TechCrunch). Cobble (`cobble.app`) daba error TLS y
Pakt (devpost.com/software/pakt, agentes que negocian entre amigos) daba 403: los dos se citan solo por lo
que dice el buscador, sin ficha.

**Qué compite por Lucía.** Hay dos familias y ninguna hace lo que hace Quedada.
- **El CUÁNDO:** encuestas y calendarios compartidos (Doodle, Rallly, When2meet, Howbout).
- **El QUÉ:** agendas y catálogos de ocio de Madrid (Fever, esMadrid) e invitaciones a eventos (Partiful,
  Timeleft).

---

## Fichas

### 1. Doodle — https://doodle.com/en/ (+ /en/product/polls/)
- **Contenido:** H1 «The best-run teams don't have more hours. They use them better». Subtítulo: «Doodle
  connects your team's calendars, coordinates meetings automatically…». En la página de encuestas:
  «The right people at the right time. Every time.» y «Share one link. Anyone can vote—no Doodle account
  required.». Funciones: Group Poll, Booking Page, Sign-up Sheet, 1:1 y «Time OS» (próximamente). A partir
  de 20 franjas te manda a precios. Solo responde a «¿cuándo?».
- **Confianza:** G2 4.8/5 y Capterra 4.8/5. Logos de Stanford, KPMG, MIT, Peloton y WHO. SOC 2, GDPR y
  CCPA. Testimonios verificados.
- **Contacto / CTA:** «Create a Doodle» (pide cuenta). Secundarias «Learn More» y «Contact Sales».
- **Estructura:** banner Black Week, hero con CTA, insignias G2/Capterra, Time OS, logos, seguridad,
  funciones, testimonios y CTA final.
- **Aspecto:** hero con fotografía, logos en SVG. Colores y fuentes **no extraídos** (manifest 404). Web de
  hoy y corporativa.
- **Bien:** un enlace y votar sin cuenta. **Mal:** es para empresas, no decide qué hacer y el CTA acaba en
  un muro de pago.

### 2. Rallly — https://rallly.co (+ /pricing, repo github.com/lukevella/rallly)
- **Contenido:** «group scheduling poll tool… Participants never need an account. It is free to use, open
  source (AGPLv3)». Gratis hasta 3 encuestas a la vez. Pro a 6 $/plaza/mes al año (la versión markdown dice
  10 $/mes; no coinciden). Funciones: «Scheduling poll», «Unlimited participants», «Video calls». Tiene
  FAQ.
- **Confianza:** Capterra 4.9, Trustpilot 4.8 y G2 4.6. «It's free! No login required.», sin anuncios,
  open source y DPA publicado.
- **Contacto / CTA:** «Create a poll» (sin login). Secundarias «Get started» y «Get Pro».
- **Estructura (precios):** cabecera, selector mensual/anual, planes, tabla comparativa, FAQ y CTA.
- **Aspecto:** primario `--color-indigo-600` de Tailwind según `packages/tailwind-config/shared-styles.css`
  del repo. Su hex en la paleta pública de Tailwind v3 es **#4F46E5** (el valor viene de esa paleta, no del
  repo). Tipografía **Inter** (`--font-inter`), radio de control 10 px. Sin imágenes. Web de hoy.
- **Bien:** gratis, sin cuenta y open source, igual que nosotros. **Mal:** tono de comité o club deportivo,
  y solo resuelve la fecha.

### 3. When2meet — https://www.when2meet.com
- **Contenido:** la portada devuelve 274 caracteres: un calendario de noviembre y diciembre de 2026, sin
  H1, sin promesa y sin CTA. Según la comparativa de Rallly, es una «drag-to-paint availability grid» (no
  verificado en When2meet).
- **Confianza:** ninguna visible. **Contacto / CTA:** no hay texto de CTA.
- **Estructura:** solo el selector de fechas.
- **Aspecto:** colores **no extraídos**. Parece una web de 2008.
- **Bien:** cero fricción para crear. **Mal:** pintar casillas arrastrando es incómodo en el móvil, y no
  dice ni qué ni dónde.

### 4. Partiful — https://partiful.com (+ /explore)
- **Contenido:** H1 «Parties are back», subtítulo «Create invites & discover events». «One link.
  Everyone's in.» en tres pasos: Create your invite, Guests RSVP («Send them a link. No app needed») y Stay
  on the same page. Funciones: Text blast, Collect Info Upfront, Build hype early, Sell tickets y Automated
  reminders. En /explore: «Find the best events in your city».
- **Confianza:** «rated 5.0 stars On the app store» y «200k+ ratings», con reseñas de la App Store.
- **Contacto / CTA:** «Create event». Secundarias «Get the app» y «Log in».
- **Estructura:** hero, tres pasos, «A million reasons to hang», ciudades, ejemplos, funciones una a una,
  reseñas, CTA de app y pie.
- **Aspecto:** según Mobbin y ColorFYI (terceros; Partiful no publica sus hex): #000000, #F1E6E9, #DCC5F0,
  #C5E8FA, **acento #4C2EE4** y #2F0E6A. Pasteles con un violeta eléctrico, tipografía juguetona y carteles
  de evento. Muy de hoy.
- **Bien:** el tono social y que el invitado responda sin app, desde un enlace. **Mal:** tú organizas y los
  demás confirman: no ayuda a decidir el plan.

### 5. Howbout — https://howbout.app (+ /about)
- **Contenido:** H1 «The shared calendar that actually finds you time together.», subtítulo «Time for your
  friends, your family, your roommates…». Funciones: calendario compartido, «who's free, who's busy and
  who's a maybe», planes con lugar y hora, chat por plan, privacidad por círculos y Howbout+. Tiene páginas
  por segmento: Groups, Couples, Families, Roommates, Shift workers…
- **Confianza:** ninguna en lo leído. **Contacto / CTA:** «Get the app» y las insignias de las tiendas;
  secundaria «Tell me more». Obliga a instalar la app.
- **Estructura:** H1, insignias de tienda, captura de la app, enlaces y lista de segmentos.
- **Aspecto:** `theme_color` **#FFFFFF** (manifest exacto, https://howbout.app/site.webmanifest). Acento
  **no extraído**. Capturas de iOS.
- **Bien:** el chat por plan y ver quién está libre. **Mal:** es un calendario. No propone qué hacer ni sabe
  nada de Madrid.

### 6. Fever Madrid — https://feverup.com/es/madrid (+ /es/madrid/que-hacer)
- **Contenido:** H1 «Madrid Cosas que hacer: eventos, planes y mucho más». Buscador «¿Qué te gustaría
  hacer?» y bloque «¿Qué te apetece? IA» con chips (Con amigos, Música en vivo, Aventurero, Foodie…).
  Precios «Desde 21,00 € 16,80 €» con descuento y valoraciones por evento (p. ej. 4.5 con 25 125). En la
  página interior: 250 experiencias con filtros «Hoy», «Este fin de semana» y «Esta semana».
- **Confianza:** nota y número de opiniones de cada evento, descuentos.
- **Contacto / CTA:** «Ver detalles», «Ver todo» y «Descarga nuestra app». Para mirar no hace falta
  registrarse.
- **Estructura:** categorías, H1, buscador con chips, Top 10, Black Friday, Fever Originals, Candlelight,
  música, actividades y pie con la app.
- **Aspecto:** `theme_color` y `background_color` **#10212E** (azul noche, manifest exacto,
  https://feverup.com/site.webmanifest). Fotos cuadradas en tarjetas con precio y nota. Muy de hoy.
- **Bien:** el filtro «Este fin de semana», el chip «Con amigos» y el precio a la vista. **Mal:** 250
  opciones sin nada que las cruce con lo que quieren tres personas. «Desde» es un mínimo, no un precio por
  persona.

### 7. esMadrid — https://www.esmadrid.com/que-hacer-este-fin-semana-en-madrid (+ /planes-madrid)
- **Contenido:** H1 «Qué hacer este fin de semana en Madrid». El lead le habla al turista («Si vienes a
  vernos…»). Eventos con fechas y horarios, algunos ya marcados «Finalizado». «Guía exprés museos» con las
  horas gratis y el aviso «Confírmalos siempre en las webs oficiales». /planes-madrid agrupa por temas
  (gastronómicos, con niños, en pareja).
- **Confianza:** institucional («Página oficial de Turismo de la ciudad de Madrid»).
- **Contacto / CTA:** «Consultar horarios», «Entradas a la venta» y «Más info».
- **Estructura:** H1, listado de eventos, zonas, museos gratis, Navidad, revista en PDF y «Lo más
  descargado».
- **Aspecto:** colores **no extraídos** (error TLS en el manifest). Fotografía de la ciudad, estilo
  institucional.
- **Bien:** es la fuente fiable de horarios, con su aviso de que hay que confirmarlos. **Mal:** lista
  estática, sin precios y sin nada para un grupo.

### 8. Timeleft — https://timeleft.com
- **Contenido:** H1 «The weekly gatherings turning strangers into friends», con la frase «No bios. No
  swiping. No planning.». Tres pasos numerados, test de personalidad («Step 1 of 3»), tarjetas de actividad
  (Dinners, Drinks, Coffee) con un botón «Book», una fila de cifras y FAQ en `<details>`.
- **Confianza:** la fila de cifras de la portada.
- **Contacto / CTA:** «Book» en cada actividad y el test.
- **Estructura:** hero, tres pasos, test, actividades, cifras y FAQ.
- **Aspecto:** `theme_color` **#FFFFFF** (manifest exacto, https://timeleft.com/favicon/site.webmanifest).
  Acento **no extraído**. Muy de hoy.
- **Bien:** «No planning» es la misma promesa que la nuestra, y el test por pasos hace fácil el perfil.
  **Mal:** junta a desconocidos. No sirve para el grupo de tres que ya existe.

---

## Mapa de contenido de la categoría

- **Lo que casi todos tienen** (si falta, resta confianza):
  - una promesa en una línea con un CTA único («Create a poll», «Create event»);
  - «sin cuenta / un enlace», que tienen Doodle, Rallly y Partiful;
  - 3 pasos numerados (Partiful y Timeleft);
  - prueba social con nota de tienda o de G2;
  - FAQ (Rallly y Timeleft).
  - En los de ocio, además: precio y fecha a la vista, y filtro «este fin de semana».
- **Lo que no responde nadie** (la oportunidad):
  - **¿Qué hacemos, en concreto, que nos valga a los tres?** Las encuestas solo votan opciones que alguien
    ha tenido que proponer, y los catálogos dan 250 opciones sin cruzarlas.
  - **¿Cuánto me cuesta a mí y cómo llego sin coche?** Fever da un «desde» y esMadrid no da precios.
  - **¿Por qué este plan y no otro?** Nadie explica la decisión.
  - **¿Respeta lo que yo no quiero?** Nadie garantiza las líneas rojas.
  - **¿Qué pasa si a uno no le vale?** Nadie renegocia.
- **Palabras que usan:**
  - para la decisión: «plan», «planes», «qué hacer este fin de semana», «con amigos», «quedar»;
  - para el gesto: «un enlace», «sin cuenta», «votar», «RSVP / confirmar».
  - Nosotros diremos «quedada», «plan», «el finde», «me vale / no me vale» y «sin cuenta».

## Mapa de paletas de la categoría

| Familia | Quién | Saturación | Fondo |
|---|---|---|---|
| Índigo / violeta eléctrico | Rallly #4F46E5, Partiful #4C2EE4, Discord #5865F2 (referencia) | alta | blanco o pastel |
| Azul noche / marino | Fever #10212E, Eventbrite #1E0A3C (secundario) | oscura | blanco con bloques oscuros |
| Azul claro | Luma #53ADD2 / #A9C9FF | media | neutro claro |
| Rojo-naranja de «evento» | Eventbrite #F05537, Meetup #ED1C40 | alta, pura | blanco |
| Blanco y negro sin acento declarado | Howbout #FFFFFF, Timeleft #FFFFFF, Doodle (no extraído) | — | blanco |

- **Lo que se repite hasta aburrir:** fondo blanco con un CTA índigo o violeta, que es el uniforme de las
  herramientas de agenda y SaaS. Lucía lo asocia a «encuesta de fechas», justo lo que le frustra.
- **Familias libres:** las tierras cálidas (ladrillo, teja, mostaza) y los fondos crema o papel. El
  rojo-naranja aparece en Eventbrite y Meetup, pero puro y chillón; en tono tierra no lo usa nadie.
- **Convenciones de confianza en la categoría:** fondo claro, un solo color fuerte en el CTA, el precio
  bien visible y las notas en cifras. **Ruido:** degradados violeta-rosa y pasteles de fiesta. Encajan en
  una invitación a una fiesta, pero no transmiten «esto respeta tu presupuesto».

---

## Referencias de diseño

**Fuentes que fallaron:** Dribbble devolvía la página vacía; Behance, Lapa.ninja, Land-book y Brandfetch
daban 403; Mobbin pide cuenta para ver pantallas. Las referencias de abajo sí se abrieron.

### Elegidas (de qué parte cada módulo)

1. **Portada de Partiful** — https://partiful.com
   - *Por qué encaja:* es social y de ocio, con una sola acción y para invitados sin app, como el
     nuestro.
   - *Correspondencia:*
     - su hero (H1 corto + 2 botones) ↔ nuestro titular con «Quedada rápida» y «Crear una quedada»;
     - «One link. Everyone's in.» en 3 pasos ↔ nuestro módulo «Cómo va» en 3 pasos;
     - su bloque de valoraciones ↔ nuestro bloque «Lo que garantiza el código».
   - *Tomamos:* el titular corto, el CTA doble y el ritmo de bloques con un mensaje cada uno.
   - *Cambiamos:* nada de pasteles ni carteles. Al lado del titular va la demo viva, no una imagen.
2. **Página de evento de Partiful** — https://partiful.com/e/S9m7mAA0avBXnFR6rgf0
   - *Por qué encaja:* es la pantalla que abre un invitado desde un enlace, igual que la de Marcos.
   - *Correspondencia:* su orden (insignia, título, fecha y hora, anfitrión, descripción, lista de
     invitados, botones RSVP) ↔ el orden de nuestra **tarjeta del plan final** y de la página
     **/aprobar/:id**, con «Me vale / No me vale» en el lugar de RSVP / Interested.
   - *Tomamos:* la jerarquía y los avatares de los invitados con su estado.
   - *Cambiamos:* el póster se sustituye por el billete con troquel y los rótulos QUÉ / CUÁNDO / DÓNDE /
     CUÁNTO / CÓMO LLEGAR.
3. **Timeleft** — https://timeleft.com
   - *Por qué encaja:* promete «No planning» y monta el perfil con un test por pasos.
   - *Correspondencia:*
     - su test «Step 1 of 3» ↔ **Crear agente**: plantilla, después 3 campos, después «Más ajustes»;
     - sus tarjetas de actividad con un botón ↔ las **tarjetas de personaje** de Mis agentes y de la
       portada;
     - su FAQ en `<details>` ↔ nuestro FAQ.
   - *Tomamos:* un paso por pantalla en el móvil, un CTA por tarjeta y el FAQ plegable.
   - *Cambiamos:* no es un test de personalidad. Eliges un personaje que ya existe.
4. **Team Messaging (Hatypo)** — https://contra.com/p/6lrllFlM-team-messaging-mobile-app
   - *Por qué encaja:* es un chat de grupo móvil y claro, con «Typing…» y separadores.
   - *Correspondencia:*
     - sus burbujas suaves y el separador de fecha ↔ las **burbujas de agente** y el **rótulo de ronda**
       del moderador;
     - su «Typing…» ↔ «Marcos está pensando…».
   - *Tomamos:* el aire entre mensajes, los separadores y el indicador de escritura.
   - *Cambiamos:* no hay lado izquierdo y lado derecho (aquí nadie es «yo») ni acento verde. El color va en
     una franja por agente.
5. **Friday (Purrweb)** — https://www.purrweb.com/portfolio/friday/
   - *Por qué encaja:* tiene tarjetas de evento con roles para cada asistente («DJ», «killjoy»).
   - *Correspondencia:* sus etiquetas de rol ↔ el tono del personaje en las **tarjetas de agente**
     («la entusiasta», «el del sofá») y los chips de **líneas rojas**.
   - *Tomamos:* el chip de rol junto al nombre.
   - *Cambiamos:* nació oscura (#222428) con acento #4761FF y aquí va clara, con ladrillo.

El **marcador** parte de la tabla de puntuaciones de Rallly (participantes en filas y opciones en
columnas, https://rallly.co) y del patrón «ranking forzado» de Smashing (abajo). El shot de leaderboard de
Dribbble no se pudo abrir y no se usa.

### Descartadas
- **FictoChat** (https://www.designrush.com/best-designs/apps/fictochat-chat-app-design): chat de grupo con
  personajes IA, pero en «Dark UI» con neones de terminal, y aquí el fondo claro es obligatorio. Solo
  aprovechamos la idea de sacar la moderación del hilo de mensajes.
- **Watch Party** (https://onepagelove.com/watch-party): landing de conferencia, «brutalist at times»,
  con cuenta atrás y agenda. Ese contenido no lo tenemos.
- **Coorda** (https://www.framer.com/community/marketplace/templates/66658/): plantilla de app social con
  estructura de SaaS (precios, blog, descarga). Nosotros no tenemos ni precios ni app.

### Paletas de la industria
| Fuente | Colores | Qué transmite |
|---|---|---|
| Partiful — https://mobbin.com/colors/brand/partiful | #4C2EE4, #DCC5F0, #C5E8FA, #F1E6E9, #000000 | fiesta sin presión, pastel |
| Luma — https://mobbin.com/colors/brand/luma | #333537, #53ADD2, #A9C9FF | evento cuidado, calma |
| Meetup — https://mobbin.com/colors/brand/meetup | #ED1C40, #DA6464, #6B3E1D (texto marrón) | comunidad, calidez |
| Eventbrite — https://mobbin.com/colors/brand/eventbrite | #F05537, #1E0A3C, #F8F7FA, #3D64FF | energía del directo sobre base clara |
| Discord — fichas de marca de Mobbin (https://mobbin.com/colors/brand/…, la misma búsqueda que Eventbrite; no se anotó la URL exacta de Discord, así que es solo referencia) | #5865F2, #FEE75C, #ED4245, #57F287, #EB459E | un color por persona, saturado |

**Punto de partida: Meetup.** Es una paleta cálida con el texto marrón oscuro en lugar de negro
(#6B3E1D), que es la temperatura que buscamos. La llevamos a un ladrillo tierra, menos puro que el #ED1C40
de Meetup y el #F05537 de Eventbrite. De Discord tomamos solo la idea de un color por personaje, con tonos
apagados.

### Tendencias 2025-2026
**Las que aplicamos:**
1. **Sugerencias como botones, no texto** (NN/g, 2026-04-24,
   https://www.nngroup.com/articles/ai-chatbots-design-guidelines/): «Me vale / No me vale» y los motivos de
   rechazo como chips.
2. **No forzar el autoscroll y revelar los detalles poco a poco** (misma fuente): el hilo no salta si
   Lucía ha subido a leer («Hay 3 mensajes nuevos ↓»), y la tarjeta de propuesta se despliega dentro de su
   burbuja.
3. **Un resultado que se pueda guardar y compartir** (NN/g): el billete del plan final, con «Copiar para
   WhatsApp» y «Añadir al calendario».
4. **El resultado de la IA como datos estructurados, con ranking forzado** (Smashing, 2025-07,
   https://www.smashingmagazine.com/2025/07/design-patterns-ai-interfaces/): un solo plan final con su
   puntuación mínima; las líneas rojas se editan con controles, no con texto.
5. **Gamificación ligera y color vivo** (Figma, https://www.figma.com/resource-library/web-design-trends/):
   la línea de rondas y el marcador con cifras.

**Las que no:**
- **Modo oscuro por defecto** (Figma): el PRD exige fondo claro y deja el modo oscuro fuera del MVP.
- **Navegación experimental y 3D** (Figma): estorban con una mano en el móvil y en un hilo en directo.
- **El chat como forma de interacción** (Smashing: «chatbots are rarely a great experience paradigm»):
  la mesa se mira y no se escribe en ella. Todas las decisiones van en botones y tarjetas.

---

## Conclusiones
1. **Nos parecemos a la categoría en:** fondo claro, un CTA fuerte y único, 3 pasos, «sin cuenta, con un
   enlace», FAQ y cifras de confianza. Así Lucía reconoce una herramienta seria.
2. **Nos diferenciamos en lo que contamos:** el QUÉ concreto (qué, cuándo, dónde, cuánto y cómo llegar sin
   coche), las líneas rojas garantizadas por código y el porqué de cada plan.
3. **Nos diferenciamos en cómo se ve:** tierras madrileñas (ladrillo, crema, tinta café) frente al
   índigo y el violeta de las herramientas de agenda.
4. **La demo es el hero:** nadie enseña su producto funcionando en la portada; nosotros reproducimos una
   negociación entera.
5. **El recuerdo** sale de los personajes con voz propia y de la línea de rondas, que solo puede existir en
   un producto que negocia por rondas.
