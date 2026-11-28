# Diseño — Quedada

## Ficha del encargo
- **Tipo de web:** herramienta (web app) sin cuenta, en local, con una portada que hace de escaparate. Si
  hay que elegir, manda la herramienta. La portada existe para que en 10 s se entienda y se pruebe
  («Quedada rápida»), no para captar clientes.
- **Industria:** ocio y coordinación de planes entre amigos (social y tiempo libre), en Madrid y
  alrededores a menos de 1 h en transporte público. Además, una implementación de referencia open source de
  agentes A2A.
- **Avatar y momento:** Lucía, 29 años, diseñadora, en Lavapiés. Es jueves por la noche y está en el sofá
  con el móvil, justo después del «¿qué hacemos el finde?» del grupo de tres. Un desarrollador, Iker, llega
  desde el repo en el ordenador.
- **Objetivo medible:** **quedadas cerradas con todos aprobando** (estado `aprobada`) que terminan en
  «Copiar para WhatsApp» o «Añadir al calendario». En la portada, la vara es el porcentaje de visitas que
  pulsan «Quedada rápida» o «Crear una quedada». En «Crear agente», que dure ≤ 3 min.
- **Objetivos secundarios:**
  - que la transcripción entretenga y se quiera releer (historial);
  - transmitir que las garantías (líneas rojas, presupuesto, horario) son de verdad;
  - que Iker entienda que es A2A y lo abra (agent card, repo MIT).
- **Palabras clave:** no hay SEO, porque es una app local. El vocabulario del usuario: «qué hacer este
  finde en Madrid con amigos», «decidir plan con amigos», «quedar el sábado», «plan sin coche Madrid»;
  para Iker, «A2A ejemplo», «agentes que negocian».
- **Modo oscuro: no.** No existe `brain/design-brief.md` y el PRD lo deja para «Después del MVP». Solo hay
  tema claro.

## Intención
- **Para quién:** Lucía, que está harta de hacer de organizadora. No negocia: mira (si quiere) y aprueba.
- **El verbo:** *cerrar* el plan. Cada pantalla empuja hacia un plan final aprobado y pegado en el grupo.
- **Qué manda:** en la mesa, lo último que ha pasado y lo cerca que está el acuerdo (la línea de rondas).
  Al final, el billete del plan. Lo que se esconde: el detalle estructurado de cada propuesta (plegado en
  su burbuja) y las preferencias de cada agente (en su ficha, nunca en la mesa).
- **Cómo se siente:** como una sobremesa en una terraza de Lavapiés. Tres amigos con voz propia discuten
  con gracia, y el camarero (el moderador) apunta en la pizarra y canta la ronda. Es cálido, se lee rápido,
  tiene humor y es serio con el dinero y los límites de cada uno. Es lo contrario de una encuesta de fechas
  corporativa.

## Competencia
(Resumen de `docs/COMPETENCIA.md`, con 8 fichas abiertas el 2026-11-28.)
1. Hay dos familias. Las encuestas y calendarios (Doodle, Rallly, When2meet, Howbout) resuelven el
   **cuándo**. Los catálogos e invitaciones (Fever, esMadrid, Partiful, Timeleft) dan **opciones** o
   **invitan**. Ninguno decide **qué** hacer a partir de lo que quiere cada uno.
2. Nadie responde a: ¿qué nos vale a los tres?, ¿cuánto me cuesta a mí?, ¿cómo llego sin coche?, ¿por
   qué este plan?, ¿respeta lo que no quiero?, ¿y si a uno no le vale?
3. En lo que nos parecemos: fondo claro, un CTA fuerte y único, 3 pasos, «sin cuenta, con un enlace»
   (Rallly, Doodle, Partiful), FAQ (Rallly, Timeleft) y cifras de confianza.
4. En lo que nos diferenciamos en contenido: el plan concreto con precio por persona «orientativo»,
   cómo llegar sin coche, el motivo (acuerdo o votación) y las garantías escritas en código.
5. En lo que nos diferenciamos en aspecto: la categoría va de índigo y violeta (Rallly #4F46E5, Partiful
   #4C2EE4) o de azul noche (Fever #10212E). Elegimos un ladrillo madrileño sobre crema, una familia libre.
6. Rojo-naranja hay en Eventbrite (#F05537) y Meetup (#ED1C40), pero puro. El nuestro es tierra
   (#B2391B), con tinta café en lugar de negro.
7. Nadie muestra su producto funcionando en la portada. Nuestra portada **es** una negociación en marcha.
8. Las fotos de banco y los pósters de fiesta no los usa nadie con sentido para este avatar. Nosotros
   usamos personajes SVG propios.
9. El tono es de tú, cercano, con humor, sin la jerga de «IA» ni de «agentes» en la primera línea.
10. Por qué: Lucía compara en un minuto con las herramientas de encuesta. Si nos parecemos a ellas, se
    pierde lo que nos distingue, y la gracia de los personajes es lo que hace que lo pruebe y lo recuerde.

## Páginas y módulos

### Mapa del sitio
| Página | Ruta | Objetivo respecto a la ficha |
|---|---|---|
| Portada | `/` | Convencer en 10 s con la demo y llevar a «Quedada rápida» o «Crear una quedada» |
| La mesa | `/mesa/:id` | Mirar la negociación y **cerrar**: aprobar, copiar los enlaces, exportar |
| Nueva quedada | `/nueva/` | Elegir 2-3 agentes y el finde, y empezar |
| Mis agentes | `/agentes/` | Ver y elegir personajes; ir a crear el tuyo |
| Crear agente | `/agentes/nuevo/` | Tener tu agente en ≤ 3 min (plantilla y 3 campos) |
| Editar agente | `/agentes/:id` | Ajustar personalidad y preferencias, o restaurar una de ejemplo |
| Historial | `/historial/` | Volver a quedadas pasadas y saber su estado |
| Transcripción | `/historial/:id` | Releer (y reírse) con los rechazos y sus motivos |
| Aprobar | `/aprobar/:id` | Que Marcos vote desde WhatsApp en dos toques, sin cuenta |

- **Lo que tiene la competencia y no hacemos:** precios o planes de pago, login, blog, «para equipos»,
  descarga de la app. Ninguno sirve al objetivo y el PRD los excluye.
- **Lo que no tiene nadie y nos falta:** un FAQ corto en la portada sobre cuenta, IA, dinero y «¿y si no me
  vale?». Lo añadimos como módulo, no como página. «Cómo funciona» para desarrolladores es posterior al
  MVP y de momento es un enlace al repo.

### Portada `/`
**Titular:** «Vuestros agentes discuten el plan. Vosotros solo decís «me vale».»
**Promesa:** «Tres personajes negocian el sábado en Madrid por vosotros: qué, cuándo, dónde, cuánto y cómo
llegar sin coche. Sin cuentas y sin que nadie haga de organizador.»

| # | Módulo | Objetivo | Tipo y peso | Contenido | CTA |
|---|---|---|---|---|---|
| 1 | Cabecera | orientar | barra fija; 56 px | logo, Mis agentes, Nueva quedada, Historial | — |
| 2 | Hero | convertir | titular + 2 botones; primera pantalla | titular, promesa, «Quedada rápida» (primario) y «Crear una quedada» (secundario); una línea: «Gratis · sin cuenta · en tu ordenador» | **Quedada rápida**, visible a 360 × 800 sin scroll |
| 3 | Demo en directo | mostrar lo que hacemos | visual; en móvil 100 % del ancho bajo el hero, en escritorio columna derecha del hero (60 %) | la mesa real reproduciendo `content/demo/ejemplo.json`: línea de rondas, burbujas, billete final; arranca en < 2 s; «Ver otra vez» | al terminar, dentro de la demo: «Haz la tuya» → Quedada rápida |
| 4 | Lo que garantiza el código | confianza | cifras grandes, 3 columnas (1 en móvil) | «0 planes fuera de tus líneas rojas» (tests con 200 semillas) · «≤ 6 rondas, < 30 s» · «0 € y 0 cuentas: todo en tu ordenador» | — |
| 5 | Los cuatro personajes | mostrar + convertir | visual, 4 tarjetas (carrusel horizontal con snap en móvil, 4 columnas en escritorio) | avatar SVG, nombre, tono («la entusiasta», «el del sofá», «la de presupuesto ajustado», «el aventurero»), una muletilla, presupuesto y 2 líneas rojas en chips | «Crear el mío a partir de…» → /agentes/nuevo/ |
| 6 | Cómo va, en 3 pasos | informar | lista numerada horizontal | 1 «Elige 2 o 3 agentes» · 2 «Negocian en la mesa» · 3 «Cada uno dice me vale y lo pegas en el grupo» | — |
| 7 | Qué planes salen | informar | iconos + texto corto | 40-60 planes de Madrid a < 1 h sin coche; iconos de tipo (museo, parque, mercado, ruta de sierra, escape room, karaoke, juegos en casa…); «Precios orientativos, revisados el …» con la fecha más antigua del catálogo | — |
| 8 | Preguntas | informar | FAQ plegable, medida de lectura | ¿Necesito cuenta? · ¿Usa IA? (no: personajes con guion) · ¿Y si no me vale? (2 reaperturas) · ¿Mis datos? (en tu ordenador) · ¿Se paga algo? | — |
| 9 | Para desarrolladores | orientar (Iker) | banda baja, texto + mono | «Cada agente es un agente A2A. Abre su agent card.» enlace a `/agents/lucia/.well-known/agent-card.json` y al repo MIT | enlace, no botón |
| 10 | Pie | orientar | texto | MIT, repo, «precios y horarios orientativos» | — |

**CTA en el móvil:** en la pantalla 1, «Quedada rápida» en el hero. En las pantallas 2-4, una barra
inferior fija con «Quedada rápida», que aparece cuando el hero sale de la vista y se oculta al llegar al
pie. **Mientras falte un dato:** la demo es un fichero del repo y siempre existe. La fecha de revisión se
calcula del catálogo, y si no la hubiera se omite la frase (nunca «pendiente»).

### La mesa `/mesa/:id` (ancla)
| # | Módulo | Objetivo | Tipo y peso | Contenido | CTA |
|---|---|---|---|---|---|
| 1 | Cabecera de quedada | orientar | barra de 72 px | avatares de los participantes con nombre, «Sáb 28 nov · finde», **línea de rondas** (firma) con «Ronda 3 de 6» en mono | en móvil, «Marcador ▾» abre el panel |
| 2 | Hilo | mostrar | lista de burbujas; 100 % en móvil, 2/3 en escritorio | burbujas de agente (avatar, nombre, franja de color, voz de ≤ 3 frases; al tocarla se despliega la propuesta); rótulos del moderador (cambio de ronda, acuerdo, votación, «turno sin IA», «X no responde») | — |
| 3 | Marcador | informar | tabla de cifras; columna lateral ≥ 1024 px, panel desplegable en móvil | por propuesta viva: nombre corto del plan y la puntuación de cada agente (0-10 en mono), los vetos tachados con su categoría | — |
| 4 | Billete del plan final | mostrar + convertir | tarjeta grande que entra al final del hilo y queda fijada | qué, cuándo, dónde, cuánto («orientativo · revisado el …»), cómo llegar sin coche, web oficial / búsqueda sugerida / «plan en casa», sello «Acuerdo» o «Elegido por votación» con su explicación | — |
| 5 | Aprobación | convertir | fila por agente | avatar + estado (falta / me vale / no me vale), y «Me vale» / «No me vale» por agente si todos son locales; motivos en chips; contador «Reaperturas: 1 de 2» | **Me vale** (primario) |
| 6 | Enlaces de aprobación | convertir | lista compacta, plegada si se aprueba en la mesa | un enlace por participante con «Copiar enlace» | Copiar enlace |
| 7 | Cierre | convertir | barra de acciones | «Copiar para WhatsApp» (primario) y «Añadir al calendario» | **Copiar para WhatsApp** |

**CTA en el móvil:** mientras se negocia no hay CTA; se mira, y el marcador está a un toque. Al llegar el
plan final, una barra inferior fija con el estado de la aprobación y «Me vale». Cuando todos aprueban, la
misma barra con «Copiar para WhatsApp».

### Nueva quedada `/nueva/`
| Módulo | Objetivo | Tipo | Contenido | CTA |
|---|---|---|---|---|
| Elige agentes | convertir | lista seleccionable de tarjetas (2-3) | avatar, nombre, tono y presupuesto; contador «2 de 3 elegidos» | — |
| Elige finde | informar | 4 chips de fin de semana | «Este finde 28-29 nov» marcado por defecto y los 3 siguientes | — |
| Empezar | convertir | barra inferior fija | resumen («Lucía, Marcos y Dani · este finde») | **Empezar** |

### Mis agentes `/agentes/`
| Módulo | Objetivo | Tipo | Contenido | CTA |
|---|---|---|---|---|
| Cabecera | convertir | título + botón | «Mis agentes» | **Crear agente** |
| Personajes | mostrar | rejilla de tarjetas (1 col en móvil, 3 en escritorio) | avatar, nombre, tono, muletilla, presupuesto, energía en 3 puntos, franjas en texto y chips de líneas rojas; «Ejemplo» o «Tuyo» | Editar · Restaurar (ejemplo) · Borrar (tuyo) |
| Vacío de propios | orientar | ilustración de la mesa con una silla libre | «Aún no tienes agente propio. Copia a uno de estos y cambia 3 cosas.» | Crear agente |

### Crear agente `/agentes/nuevo/`
| Módulo | Objetivo | Tipo | Contenido | CTA |
|---|---|---|---|---|
| Paso 1, plantilla | convertir | 5 tarjetas grandes | las 4 personas + «En blanco» | elegir (tarjeta entera pulsable) |
| Paso 2, tres campos | convertir | formulario corto | nombre, presupuesto máximo (€), líneas rojas (chips desde la lista) precargados | **Guardar** |
| Más ajustes | informar | sección plegada | «Personalidad» (avatar, color, tono, terquedad 1-5, muletillas) y «Preferencias» (intereses, energía, franjas, ambiente) | — |
| En blanco | convertir | formulario completo con dos bloques titulados | lo mismo, desplegado | **Guardar** |

### Editar agente `/agentes/:id`
El mismo formulario completo y una cabecera con avatar y nombre. «Restaurar original» en los de ejemplo y
«Borrar» en los propios (con confirmación). CTA: **Guardar cambios**.

### Historial `/historial/`
| Módulo | Objetivo | Tipo | Contenido | CTA |
|---|---|---|---|---|
| Lista | orientar | filas (tarjetas en móvil) | fecha, avatares, plan final, estado (aprobada / pendiente / sin acuerdo / cancelada) en texto + icono, **mini línea de rondas** con ramales por reapertura | abrir |
| Vacío | convertir | ilustración de la mesa vacía | «Aquí guardaremos vuestras quedadas.» | **Quedada rápida** |

### Transcripción `/historial/:id`
La mesa en solo lectura: el mismo hilo, el marcador final y el billete, con los rechazos y sus motivos
como citas del dueño. CTA: «Repetir con los mismos» (secundario), que lleva a /nueva/ precargado.

### Aprobar `/aprobar/:id`
| Módulo | Objetivo | Tipo | Contenido | CTA |
|---|---|---|---|---|
| Quién vota | orientar | cabecera | «Votas por Marcos, el del sofá» con su avatar | — |
| Billete | mostrar | el billete del plan final | igual que en la mesa | — |
| Voto | convertir | dos botones grandes | **Me vale** (primario) / «No me vale»; con «No me vale», motivos en chips (al menos uno) + comentario ≤ 140 | **Me vale** |
| Hecho | confirmar | mensaje | «Hecho. Te avisamos en la mesa…», más el estado de los demás | — |
| Enlace no válido | error | vacío ilustrado | «Este enlace no vale: está caducado o mal copiado. Pide uno nuevo a quien organiza.» | — |

**Lo que respondemos y nadie responde:** qué, cuánto por persona, cómo llegar sin coche, por qué este plan
(motivo y puntuación mínima), que tus líneas rojas no se tocan y qué pasa si no te vale. **Señales de
confianza desde el primer día:** las garantías con cifras de los tests, «sin cuenta», precios
«orientativos» con fecha de revisión, el enlace a la web oficial de cada plan y el código abierto MIT.

## Referencias de diseño
(Detalle y URL en `docs/COMPETENCIA.md`, «Referencias de diseño».)
- **Portada** ← portada de Partiful (https://partiful.com): titular corto con CTA doble, 3 pasos y bloque
  de prueba social, que en nuestro caso son las garantías. La imagen del hero se sustituye por la demo viva.
- **Burbujas e hilo** ← Team Messaging de Hatypo
  (https://contra.com/p/6lrllFlM-team-messaging-mobile-app): aire entre mensajes, separadores e indicador
  de escritura. Sin lados izquierdo y derecho.
- **Billete del plan final y /aprobar** ← página de evento de Partiful
  (https://partiful.com/e/S9m7mAA0avBXnFR6rgf0): el orden de insignia, título, fecha, sitio, invitados con
  estado y botones de respuesta.
- **Crear agente** ← test por pasos de Timeleft (https://timeleft.com): un paso por pantalla y tarjetas con
  un solo CTA. **FAQ** ← su `<details>`.
- **Tarjetas de personaje y chips** ← Friday de Purrweb (https://www.purrweb.com/portfolio/friday/): el
  rol junto al nombre.
- **Marcador** ← la tabla de participantes × opciones de Rallly (https://rallly.co) y el ranking forzado
  de Smashing.
- **Paletas vistas:** Partiful, Luma, Meetup, Eventbrite y Discord (Mobbin). Partimos de la calidez de
  Meetup (texto marrón #6B3E1D y acento rojo) y la llevamos a tierra.
- **Tendencias aplicadas:** botones en lugar de texto, sin autoscroll forzado, resultado compartible, datos
  estructurados con ranking forzado y gamificación ligera. **No aplicadas:** oscuro por defecto,
  navegación experimental o 3D y el chat como forma de interacción.

## Mundo del producto
- **Dominio:** la quedada · la mesa de terraza (velador de mármol) · la ronda (de cañas y de negociación) ·
  el camarero que canta y apunta en la pizarra · la línea de metro y su estación de destino · el billete o
  ticket · el punto de encuentro (Sol, el kilómetro cero) · la servilleta donde se apunta y se tacha ·
  «me vale» · la línea roja · el bote común.
- **Mundo de color:**
  - ladrillo visto de las corralas de Lavapiés (#B2391B);
  - crema de servilleta de papel y del mármol del velador (#F6F0E7);
  - tinta café de la pizarra y el bolígrafo (#241A14);
  - mostaza del toldo y del sol de octubre (#A86F00);
  - azul pizarra del mono de trabajo y del sofá (#3B4F8F);
  - ciruela del vermú (#6E4A9E);
  - verde petróleo de los pinos de Guadarrama (#13707A);
  - verde botella del quiosco, para el «me vale» (#1E7A3C).
- **Firma: la línea de rondas.** La negociación se dibuja como una línea de metro. Cada estación es una
  ronda (círculos de 12 px unidos por un trazo de 4 px), la estación actual va rellena de ladrillo y la
  última es el **destino**, el plan final, con un cuadrado en lugar de círculo. Una reapertura dibuja un
  **ramal** que sale de la estación del plan rechazado. Aparece en:
  1. **ContadorRondas**, en la cabecera de la mesa: la línea completa hasta N, con «Ronda 3 de 6» en mono
     debajo;
  2. **TarjetaPlanFinal** (el billete): la franja superior con la línea recorrida y «Llegada en la ronda 4
     · Acuerdo»;
  3. **Historial**: una mini línea por fila, que deja ver de un vistazo cuántas rondas hubo, si hubo
     reaperturas y cómo acabó (destino lleno = aprobada, hueco = pendiente, aspa = sin acuerdo);
  4. **Demo de la portada**: la línea avanza mientras se reproduce, así que es lo primero que ve Lucía;
  5. **«Cómo llegar» del billete**: los trayectos se escriben con la misma gramática de estación y trazo.
- **Defaults rechazados:**
  1. **Burbujas de WhatsApp (yo a la derecha en verde, los demás a la izquierda en gris)** → aquí nadie
     es «yo». Todos los agentes van a la izquierda, con avatar, nombre visible siempre y una franja de su
     color. El moderador no es una burbuja: es un **rótulo centrado en mono**, como la pizarra del
     camarero («— RONDA 3 —», «ACUERDO»). Se distingue más y se lee como un acta.
  2. **Hero con titular y la captura del producto en un iPhone** → el hero contiene la **mesa real
     reproduciéndose**, el mismo componente que usa la app. Enseña más y prueba que funciona.
  3. **Tarjeta de resultado genérica (título, texto y botón)** → el **billete**: borde troquelado entre la
     cabecera y el cuerpo, rótulos en mono QUÉ / CUÁNDO / DÓNDE / CUÁNTO / CÓMO LLEGAR y un sello
     «ACUERDO» o «ELEGIDO POR VOTACIÓN». Se reconoce sin leer y se copia tal cual a WhatsApp.
  4. **Barras de porcentaje de encuesta** → el **marcador con cifras 0-10** por agente y los vetos
     tachados con su motivo. Dice el porqué, que es lo que nadie explica.

## Dirección
1. Una sobremesa madrileña puesta en una interfaz: crema de servilleta, ladrillo de Lavapiés y tinta café,
   con un solo color fuerte, el ladrillo, para la acción y la ronda en curso.
2. La mesa es un acta viva: los personajes hablan a la izquierda con su color y su avatar, y el moderador
   canta las rondas en mono, como el camarero en la pizarra.
3. La firma es la línea de rondas, una línea de metro que acaba en el destino (el plan). Está en la
   cabecera, en el billete, en el historial y en la demo.
4. El resultado es un billete troquelado con qué, cuándo, dónde, cuánto y cómo llegar, hecho para copiarse.
5. Títulos en Bricolage Grotesque, con carácter y algo de guasa; texto en Figtree a 16 px; cifras, horas y
   precios en JetBrains Mono. Hay humor en la voz de los personajes y seriedad en los números.

## Paleta
Tema claro únicamente (`Modo oscuro: no`). Contrastes WCAG calculados con la fórmula de luminancia
relativa (la misma de `contrastRatio` de la fábrica).

| Token / uso | Hex claro | De dónde sale en el mundo | Competencia |
|---|---|---|---|
| `--color-accent` (marca) | #B2391B | ladrillo visto de Lavapiés | nadie: la categoría es índigo o violeta (#4F46E5, #4C2EE4); Eventbrite y Meetup usan rojo puro (#F05537, #ED1C40), no tierra |
| `--color-on-accent` | #FFFFFF | tiza sobre ladrillo | — |
| `--color-background-surface` (tarjetas, burbujas, billete) | #FFFFFF | papel del ticket | blanco, como todos |
| `--color-background-muted` (fondo de página, rótulos del moderador) | #F6F0E7 | servilleta y mármol del velador | nadie usa crema |
| `--color-text-primary` | #241A14 | tinta café | Meetup usa marrón #6B3E1D como texto; el resto, negro |
| `--color-text-secondary` | #5A4A3F | lápiz sobre pizarra | — |
| `--color-border` (bordes de controles y tarjetas) | #958373 | canto del mármol | — |
| `--color-success` (me vale, aprobada) | #1E7A3C | quiosco verde botella | — |
| aviso (reconectando, no responde, temporales) | #9A5B00 | ámbar del toldo | — |
| error (sin plan, enlace no válido) | #9F1239 | vino tinto | — |
| Lucía, la entusiasta | #A86F00 | mostaza del sol | — |
| Marcos, el del sofá | #3B4F8F | azul pizarra del sofá | — |
| Ana, la de presupuesto ajustado | #6E4A9E | ciruela del vermú | — |
| Dani, el aventurero | #13707A | petróleo de los pinos | — |

**Contrastes:**
| Par | Ratio | Mínimo | ¿Pasa? |
|---|---|---|---|
| text-primary #241A14 / surface #FFFFFF | 17.0:1 | 7 | sí |
| text-primary / muted #F6F0E7 | 15.0:1 | 7 | sí |
| text-secondary #5A4A3F / surface | 8.45:1 | 4.5 | sí |
| text-secondary / muted | 7.46:1 | 4.5 | sí |
| on-accent #FFFFFF / accent #B2391B | 6.01:1 | 4.5 | sí |
| accent como texto o enlace / surface | 6.01:1 | 4.5 | sí |
| accent / muted | 5.31:1 | 4.5 | sí |
| border #958373 / surface | 3.64:1 | 3 (controles) | sí |
| border / muted | 3.21:1 | 3 | sí |
| success #1E7A3C / surface (y blanco sobre él) | 5.38:1 | 4.5 | sí |
| aviso #9A5B00 / surface · / muted | 5.43:1 · 4.79:1 | 4.5 | sí |
| error #9F1239 / surface (y blanco sobre él) | 8.02:1 | 4.5 | sí |
| Lucía #A86F00 / surface | 4.25:1 | 3 (gráfico) | sí |
| Marcos #3B4F8F / surface | 7.77:1 | 3 | sí |
| Ana #6E4A9E / surface | 6.70:1 | 3 | sí |
| Dani #13707A / surface | 5.79:1 | 3 | sí |
| foco (outline de accent) / surface | 6.01:1 | 3 | sí |

**Reglas del color:**
- **El color de un agente nunca lleva texto.** Va en la franja de la burbuja, en el fondo del avatar
  (con el dibujo en blanco) y en el punto del marcador. El nombre va siempre en tinta. Así, cada agente se
  distingue sin color por su avatar y su nombre (PRD F3).
- **Los semánticos van siempre con icono y palabra** (✓ Me vale, ⚠ Reconectando, ✕ Sin plan).
- **El ámbar de aviso solo aparece en rótulos del moderador y en banners.** Nunca va junto a la franja
  mostaza de Lucía; se diferencian por el contexto y por el icono.
- **No hay segundo acento, degradados ni sombras propias.** La profundidad es la del tema: bordes y
  superficie blanca sobre crema.

## Tokens
**Tema base:** `@astryxdesign/theme-neutral` 0.7.16. Es el único tema verificado con licencia MIT en el
PRD, y es neutro, así que la marca entra entera por los overrides. Los overrides van en
`web/src/app/globals.css` bajo `[data-astryx-theme="neutral"]` y la fábrica genera `docs/design/tokens.css`
desde esta tabla.

| variable | claro | oscuro | origen |
|---|---|---|---|
| `--color-accent` | #B2391B | — | ladrillo: botón primario, estación actual, foco, enlaces |
| `--color-on-accent` | #FFFFFF | — | texto sobre el ladrillo (6.01:1) |
| `--color-background-surface` | #FFFFFF | — | burbujas, tarjetas, billete y cabecera |
| `--color-background-muted` | #F6F0E7 | — | crema de servilleta: fondo de página, rótulos del moderador, chips |
| `--color-text-primary` | #241A14 | — | tinta café (17:1) |
| `--color-text-secondary` | #5A4A3F | — | metadatos, horas, «orientativo» (8.45:1) |
| `--color-border` | #958373 | — | bordes de controles y tarjetas (3.64:1) |
| `--color-success` | #1E7A3C | — | «Me vale», aprobada |
| `--font-family-heading` | "Bricolage Grotesque", Figtree, -apple-system, "Segoe UI", Roboto, Arial, sans-serif | — | títulos con carácter; woff2 en el repo |
| `--font-family-body` | Figtree, -apple-system, "Segoe UI", Roboto, Arial, sans-serif | — | texto; ya empaquetada en la plantilla |
| `--font-size-sm` | 0.875rem | — | solo metadatos y rótulos (14 px) |
| `--font-size-base` | 1rem | — | cuerpo a 16 px (PRD: ≥ 16 px; el tema trae 14) |
| `--font-size-lg` | 1.125rem | — | voz de los agentes en las burbujas |
| `--font-size-xl` | 1.375rem | — | títulos de tarjeta y del billete |
| `--font-size-2xl` | 1.75rem | — | titular de página (el de la portada escala con clamp en la composición) |
| `--font-weight-bold` | 700 | — | títulos |
| `--radius-element` | 0.75rem | — | 12 px: burbujas y tarjetas amables; el billete usa este radio y el troquel |
| `--border-width` | 1px | — | bordes finos; la profundidad sale de la superficie |

**Fuera de tokens.css (extras del producto en `globals.css`, bajo el mismo selector).** No forman parte de
la lista de nombres que valida la fábrica, así que no van en la tabla. El builder confirma su nombre exacto
en `@astryxdesign/theme-neutral/theme.css` antes de escribirlos.
- `--color-background-body: #F6F0E7` y `--color-background-card: #FFFFFF`, que ya los usa
  `.sf-frame`/`.sf-skip` de la plantilla.
- Aviso `#9A5B00` y error `#9F1239` en las variables de warning y error del tema.
- `--font-family-mono: "JetBrains Mono", ui-monospace, Menlo, monospace`, para el rótulo del moderador, la
  línea de rondas, el marcador, las horas y los precios.
- Los colores de los agentes **no son tokens**: viven en `content/personas/*.json` (`personalidad.color`)
  y llegan a los componentes como dato.
- **Espaciado:** la escala de 4 px del tema, sin cambios.

## Tipografía y forma
- **Títulos: Bricolage Grotesque** (OFL-1.1, variable, woff2 autoalojado en `web/public/fonts/`). Es
  grotesca con contraste óptico y remates algo canallas, con la guasa de un cartel de bar sin dejar de
  leerse en el móvil. Se usa con peso 700-800 y tracking −1 % en titulares.
- **Texto: Figtree** (OFL, ya en la plantilla): humanista, abierta y legible a 16 px.
- **Mono: JetBrains Mono** (OFL, woff2): «RONDA 3 DE 6», «9/10», «18:30», «12 €», rótulos QUÉ / CUÁNDO.
  Todo lo que se canta o se cuenta va en mono, con cifras tabulares.
- **Densidad:** media y aireada. Entre burbujas, 12 px; entre rondas, el rótulo con 24 px arriba y abajo.
  Es para leer en el sofá, no un panel de control.
- **Radios:** 12 px en burbujas y tarjetas, 999 px en chips y avatares, y 12 px en el billete, con troquel
  de semicírculos de 8 px en los laterales.
- **Profundidad:** superficie blanca con borde de 1 px sobre fondo crema, sin sombras. El billete final
  lleva borde de 2 px en tinta para destacar.
- **Licencias:** las tres fuentes son OFL-1.1, que la lista blanca de licencias del PRD permite para
  fuentes. Ninguna se carga de un CDN.

## Imágenes
No hay fotos. El PRD prohíbe copiar imágenes de guías y webs, y las fotos de banco no aportan nada. Todo
es SVG propio con la paleta, en trazo de 2 px y formas planas, y lo dibuja el builder.
1. **Avatares de las 4 personas** (círculo de su color con el dibujo en blanco y un rasgo que se reconoce
   sin color):
   - Lucía: girasol en el pelo y boca abierta;
   - Marcos: párpados a media asta y manta;
   - Ana: hucha en la mano;
   - Dani: gorro y correa de mochila.
   - Tamaños 32, 40 y 64 px. Para los agentes propios, 6 avatares genéricos más del mismo estilo (gafas,
     bigote, flequillo, gorra, pendientes, barba) que se eligen en «Más ajustes».
2. **La mesa vista desde arriba:** velador redondo de mármol (crema con canto #958373) y 3 sillas que son
   los avatares. Va en la **portada, módulo «Cómo va»** (paso 2), en el **vacío de Historial** (sillas
   vacías) y en el **vacío de Mis agentes** (una silla libre).
3. **Línea de rondas** (la firma), dibujada en código y no como imagen: en la cabecera de la mesa, el
   billete, el historial y la demo.
4. **Iconos de tipo de plan** (12-15, propios, trazo de 2 px, 24 px): museo, parque, mercado, ruta de
   sierra, terraza, concierto, teatro, escape room, karaoke, bolera, pádel, juegos en casa, cocinar,
   paseo, cine. Van en el **billete**, en las **tarjetas de propuesta** y en el **módulo «Qué planes
   salen»** de la portada.
5. **Sellos** «ACUERDO» y «ELEGIDO POR VOTACIÓN»: un rectángulo con borde doble girado −4°, en tinta
   (acuerdo) o en ladrillo (votación), para el billete.
6. **Ilustración de error / enlace no válido:** billete roto en dos mitades, para /aprobar y los errores.
7. **Logotipo:** marca tipográfica «quedada» en Bricolage Grotesque ExtraBold, en minúscula y en tinta. A
   su izquierda, el símbolo: una estación de destino (cuadrado de esquinas redondeadas en ladrillo) a la
   que llegan tres trazos cortos. Son las tres líneas de los amigos que se juntan, la misma gramática que
   la línea de rondas. Favicon: solo el símbolo.

## Patrones de pantalla
Componentes de `@astryxdesign/core`: AppShell/Layout (en la plantilla los sustituye `Frame.tsx`), Heading,
Text, Card, Button, EmptyState y Table, y los controles de formulario del core. El builder comprueba los
props y los nombres en el STACK.md del stack. Las composiciones nuevas viven en `web/src/ui/` y solo usan
esos componentes y los tokens.

- **Portada.** **Manda** el hero con la demo. **Sigue** la confianza (cifras) y los personajes. **Se
  esconde** lo de Iker, que va abajo y en mono.
  - *Hero:* Heading de 2.25-3rem con clamp y Button primario «Quedada rápida» de 48 px de alto. En
    escritorio, rejilla 40/60 con la demo a la derecha. En móvil, titular, botones y demo apilados, con el
    primer mensaje de la demo visible a 800 px de alto.
  - *Demo:* el mismo `MesaHilo` que la mesa, en un Card con borde y altura fija de 420 px en móvil (scroll
    interno, sin autoscroll si el usuario sube).
  - *Confianza:* tres cifras en mono a 2.5rem con una línea de Text debajo.
  - *Personajes:* `TarjetaPersona` en un carrusel con scroll-snap en móvil.
  - *FAQ:* `<details>` con Text, a una medida de 65ch.
- **La mesa.** **Manda** el hilo. **Sigue** la línea de rondas y el marcador. **Se esconde** el detalle de
  cada propuesta, plegado en su burbuja.
  - En escritorio, dos columnas: hilo de 2/3 con ancho máximo de 680 px y marcador de 1/3, fijo.
  - En móvil, el marcador es un panel que baja desde la cabecera.
  - Al llegar el plan, el billete entra al final del hilo y la barra inferior cambia a la aprobación.
- **Nueva quedada:** una columna. La selección es una lista de Cards pulsables con un check y un borde de
  2 px de ladrillo cuando están elegidas. Barra inferior con «Empezar».
- **Mis agentes:** rejilla de `TarjetaPersona` con acciones en Button terciario. EmptyState con la mesa
  ilustrada.
- **Crear agente:** pasos. En el paso 1, 5 Cards grandes; en el paso 2, 3 campos y un `<details>` «Más
  ajustes» con dos bloques de Heading («Personalidad», «Preferencias»). Errores bajo cada campo, en texto
  de error con icono.
- **Historial:** Table en escritorio (fecha, participantes, plan, estado, línea) y Cards en móvil.
- **Aprobar:** una columna estrecha (480 px): quién vota, billete y dos Buttons de 56 px de alto.

**Composiciones nuevas** (en `web/src/ui/`, con componentes de Astryx):
- `LineaRondas`: la firma, en variantes de cabecera, billete y mini.
- `BurbujaAgente`: Card con franja de color, avatar, nombre y voz, que se despliega en la `TarjetaPropuesta`.
- `RotuloModerador`: Text en mono centrado sobre el fondo crema, con variantes de ronda, acuerdo, votación,
  aviso y error.
- `TarjetaPropuesta`: qué, cuándo, dónde, cuánto y las puntuaciones.
- `Marcador`: Table con cifras 0-10 por agente; en móvil, panel desplegable.
- `TarjetaPlanFinal` (el billete), con variantes oficial, plan tipo y en casa, y el sello.
- `EstadoAprobacion`: una fila por agente con su icono y su palabra.
- `BotonesAccion`: Me vale / No me vale con los chips de motivo, Copiar para WhatsApp y Añadir al
  calendario.
- `TarjetaPersona` y `AvatarPersona` (SVG).
- `EtiquetasLineasRojas`: chips.
- `FormAgente`.
- `BarraCTA`: la barra inferior fija del móvil.
- `DemoPortada`: el reproductor de `lib/replay.ts` montado sobre los mismos componentes de la mesa.

**Los estados de la mesa** (PRD F3, cada uno con captura):

| Estado | Qué se ve |
|---|---|
| cargando | la línea de rondas en gris y 3 burbujas esqueleto con la franja de color de cada agente |
| en curso | la estación actual en ladrillo y «Dani está pensando…» con tres puntos (estáticos con reduced-motion) |
| acuerdo | el rótulo «ACUERDO» y el billete con sello en tinta |
| votación | el rótulo «ELEGIDO POR VOTACIÓN» y la explicación «es el que menos disgusta al que más disgusta: puntuación mínima 6/10» |
| sin plan posible | el billete roto y «No hay ningún plan que cumpla las líneas rojas de todos», con las restricciones que chocan en chips |
| agente que no responde | rótulo de aviso «Marcos no responde» |
| reconectando | banner de aviso fijo «Reconectando… no te perderás nada» |
| esperando aprobaciones | barra con «Falta: Marcos» |
| aprobada | sello en tinta y la barra con «Copiar para WhatsApp» |
| reabierta | ramal en la línea de rondas y la cita del dueño |

## Señales de confianza
No hay cliente con reseñas: la confianza sale del producto y de datos reales del repo.
- **Garantías con cifras reales de los tests**, en la portada (módulo 4): «0 planes fuera de líneas rojas
  en 200 semillas», «≤ 6 rondas, < 30 s» y «0 €, 0 cuentas». El builder toma las cifras de la
  configuración de los tests de propiedades. Si cambian, se cambia el texto. No se muestra ninguna cifra
  que no salga de ahí.
- **Precio «orientativo · revisado el 12 nov 2026»** en cada billete y propuesta, con el `revisado_el` del
  plan, y un enlace a la web oficial o la búsqueda sugerida.
- **El motivo de cada decisión** (acuerdo o votación con su puntuación mínima) y los vetos con su categoría
  en el marcador.
- **«Sin cuenta»**: en el hero, en /aprobar («No necesitas cuenta: este enlace solo sirve para votar») y en
  el FAQ.
- **Código abierto MIT** y la agent card, en el módulo de Iker y en el pie.
- **Mientras falte un dato:** si un plan no tiene `revisado_el` no entra en el catálogo (el PRD lo exige),
  así que el dato no puede faltar. Si la demo no carga, la portada enseña el billete final estático de la
  demo. Nunca aparece «pendiente».

## Textos
- **Tono:** de tú y en plural («vuestros agentes», «os vale»), cercano, con frases cortas. El humor es de
  los personajes; la interfaz es clara y sobria. No se dicen «IA», «LLM» ni «A2A» de cara a Lucía (A2A solo
  en el módulo de Iker). El moderador habla como un camarero: «Ronda 3. Quedan dos propuestas en la mesa.»
- **Cómo se nombra al usuario:** por el nombre de su agente («Votas por Marcos»), y si no, de tú.
- **Botones:** «Quedada rápida», «Crear una quedada», «Empezar», «Me vale», «No me vale», «Copiar para
  WhatsApp», «Añadir al calendario», «Copiar enlace», «Crear agente», «Guardar».
- **Vacíos:**
  - Historial: «Aquí guardaremos vuestras quedadas. La primera tarda menos que el grupo en decir «me da
    igual».»
  - Mis agentes (propios): «Aún no tienes agente propio. Copia a uno de estos y cambia 3 cosas.»
- **Errores:**
  - Validación: «El presupuesto no puede ser negativo.» · «La terquedad va de 1 a 5.» · «La franja acaba
    antes de empezar: revisa la hora de fin.»
  - Red: «Se ha cortado la conexión. Reconectando… no te perderás nada.»
  - Enlace: «Este enlace no vale: está caducado o mal copiado. Pide uno nuevo a quien organiza.»
  - Sin plan: «No hay ningún plan que cumpla las líneas rojas de todos. Choca: Ana, coste máx. 10 € · Dani,
    solo exterior.»
- **Confirmaciones:** «Enlace copiado.» · «Copiado. Pégalo en el grupo.» · «Hecho: Marcos dice que le
  vale.»

## Lista de comprobación visual
1. A 360 × 800, la primera pantalla de la portada muestra el titular, «Quedada rápida» y el primer mensaje
   de la demo sin hacer scroll.
2. Solo hay un botón en ladrillo por pantalla: «Quedada rápida» en la portada, «Me vale» o «Copiar para
   WhatsApp» en la mesa y «Empezar» en Nueva quedada.
3. La línea de rondas aparece en la cabecera de la mesa, en el billete final y en cada fila del historial.
4. Los rótulos del moderador van en mono, centrados y sobre crema. No son burbujas, y ninguna burbuja va
   alineada a la derecha.
5. Cada burbuja de agente tiene avatar y nombre visibles. En escala de grises se distingue a los 4 agentes.
6. El billete final muestra QUÉ, CUÁNDO, DÓNDE, CUÁNTO con «orientativo» y fecha, y CÓMO LLEGAR, además del
   sello de acuerdo o votación.
7. La portada tiene el bloque de garantías con 3 cifras grandes en mono.
8. Ningún texto dice «pendiente», «TODO», «lorem» ni muestra un hueco gris vacío. Los vacíos llevan la
   ilustración de la mesa.
9. El fondo de página es crema (#F6F0E7) y las tarjetas son blancas. No hay degradados, sombras ni modo
   oscuro.
10. El texto de cuerpo mide ≥ 16 px, los botones ≥ 44 × 44 px y no hay scroll horizontal a 320 y 1440 px.
11. Las cifras, horas y precios van en mono. Los títulos van en Bricolage Grotesque y no en la fuente del
    sistema.

## Pantalla ancla
**`/mesa/:id`, la mesa en directo.** El PRD la llama «la pantalla principal» y fija sobre ella las 4
maquetas y las 4 capturas de referencia. Reúne todo lo que define el producto: la firma (línea de rondas),
las burbujas de los personajes, los rótulos del moderador, el marcador, el billete del plan final y la
aprobación. La portada reutiliza sus componentes en la demo y /aprobar reutiliza su billete. Si Lucía
confirma la mesa, el resto se compone con ella. El mapa completo de pantallas está en
`docs/design/screens.yaml`.
