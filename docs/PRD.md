# PRD — Quedada

> Agentes con personalidad que negocian por ti el plan del fin de semana en Madrid, hablando A2A.

Este PRD parte de la **visión inicial de gus** (`docs/vision.md`). Es la fuente principal y sus decisiones se respetan tal cual. En palabras de la visión: *«Ponerse de acuerdo cuesta más que el plan. […] Los agentes conocen eso de su dueño, proponen, critican las propuestas de los otros y ceden donde su dueño cedería, hasta encontrar un plan que todos acepten. La persona no negocia: mira (si quiere) y aprueba.»* Sobre la arquitectura dice: *«LO DURO VA EN CÓDIGO, NO EN EL MODELO»*, *«el moderador SOLO habla con ellos por A2A sobre HTTP»* y *«"scripted" (POR DEFECTO): sin IA»*.

La visión se ha contrastado con la investigación (`docs/research.md`). Las mejoras que surgieron se formularon como propuestas y **gus ha aceptado las 4** («todas»). Están incorporadas como decisiones y se recogen en la sección 7.

**Cambios de esta versión (decisión de gus: aceptadas las 4 propuestas):**
- **Propuesta 1 aceptada: el MVP es la Entrega 1.** El MVP es un producto completo y usable por Lucía de principio a fin: crea agentes, negocia con `scripted`, ve la mesa, aprueba, exporta y consulta el historial, y todo pasa por A2A local. Los adaptadores de IA (`ollama`, `claude-cli`), el agente externo, `pnpm agent` y la documentación para desarrolladores (antes Entrega 2) pasan a «Después del MVP».
- **Propuestas 2, 3 y 4 aceptadas:** botón «Quedada rápida» en la portada (F3), aprobar desde la propia mesa cuando todos los agentes son locales (F4) y «planes tipo» sin web oficial única en el catálogo (§3.6).
- **F1** incluye ahora crear un agente a partir de una persona de ejemplo, de modo que la métrica de los 3 minutos tiene una funcionalidad que la respalda.
- **F3** fija el entorno de las pruebas visuales: navegador, imagen, fuentes, viewport, reloj y tolerancia.
- **Licencia de Astryx verificada.** `@astryxdesign/core`, `@astryxdesign/cli` y `@astryxdesign/theme-neutral` 0.7.16, y `@stylexjs/stylex` 0.19.2, están publicados por Meta Open Source con licencia **MIT** (campo `license` de sus `package.json`). Son compatibles con publicar el repo en MIT. La alternativa, por si cambiara, está en §6.

---

## 1. Objetivo y propuesta de valor

**Objetivo del MVP:** que un grupo de 2-3 personas tenga un plan concreto de fin de semana en Madrid, que nadie odie, sin negociar en el chat. También tiene que servir de ejemplo open source, legible y ejecutable en local, de agentes que negocian por A2A.

**Propuesta de valor:**
- **Resuelve el QUÉ, no solo el CUÁNDO.** Doodle, When2meet, Rallly y las encuestas de WhatsApp eligen fecha o hacen votar opciones que alguien ha tenido que proponer. Quedada propone planes reales del catálogo de Madrid que ya cumplen las líneas rojas, el presupuesto y el horario de todos. Esas garantías las comprueba el código, no el modelo.
- **Es entretenido.** Los agentes son personajes con voz propia y la transcripción se lee como un chat de grupo. La demo funciona sin IA gracias al adaptador `scripted`.
- **Sin pagos y reproducible.** Funciona en local sin cuentas ni claves de API. En el MVP solo existe `scripted`, que es la ruta por defecto, la de los tests y la de la demo, y no tiene coste. Los adaptadores `ollama` y `claude-cli` quedan para después del MVP. El producto no contrata ni exige ningún servicio de pago.
- **Para desarrolladores:** es una implementación de referencia de A2A. El moderador solo habla por HTTP A2A con los agentes y los tests de propiedades demuestran las garantías. Conectar un agente externo llega después del MVP.

**Métricas del MVP** (se miden en local o en las demos):
- Con las 4 personas de ejemplo y `scripted`, una quedada termina con un plan final en ≤ 6 rondas y en menos de 30 s.
- El 100 % de los planes finales de los tests de propiedades cumple las líneas rojas, el presupuesto y el horario de todos, incluidas las preferencias temporales de las reaperturas.
- Una persona que no ha usado la app crea su agente a partir de una persona de ejemplo (flujo «Crear a partir de…», F1) en ≤ 3 minutos. Se mide cronometrando a 3 personas en la revisión del MVP.

## 2. Avatar

**Lucía Herrero, 29 años, diseñadora gráfica en Madrid (Lavapiés).**
- **Contexto:** hace planes de sábado con su pareja, Marcos, y a menudo con su amigo Dani. Tienen un grupo de WhatsApp de tres. Cada jueves alguien pregunta «¿qué hacemos el finde?» y empieza el bucle: «me da igual», «¿y si vamos a la sierra?», «yo no puedo antes de las 6», «es que estoy sin un duro». Ninguno tiene coche. Lucía se maneja bien con el móvil y no programa.
- **Qué quiere:** abrir algo el jueves por la noche y que el viernes por la mañana haya un plan concreto (qué, cuándo, dónde, cuánto, cómo llegar). Que los tres lo aprueben con un toque y ella lo pegue en el grupo.
- **Qué le frustra:**
  - la media hora de chat que acaba en «lo de siempre»;
  - hacer de organizadora todas las semanas;
  - que Marcos diga a todo que sí y luego se queje;
  - las apps de planes que solo ofrecen una encuesta de fechas o piden registrarse.

**Avatar secundario: Iker, 34 años, desarrollador backend.** Ha oído hablar de A2A y busca un ejemplo real que pueda clonar, arrancar con un comando y leer en una tarde, y al que, después del MVP, pueda conectar su propio agente.

## 3. Alcance del MVP (5 funcionalidades)

Las cinco funcionalidades son las de la visión, con el alcance de la Entrega 1 (propuesta 1 aceptada). Todos los criterios llevan la etiqueta **[E1]**, que significa «dentro del MVP». Lo que antes era [E2] está en §4.

El orden de construcción, en cortes verticales, está en §3.6.

### F1. Personas: agentes con personalidad y preferencias separadas

Cada agente representa a una persona y tiene dos bloques que no se mezclan:
- La **personalidad** decide cómo habla y cuánto cede: nombre, avatar, tono, terquedad de 1 a 5 y muletillas.
- Las **preferencias** deciden qué quiere: presupuesto máximo, intereses, energía, franjas del sábado y del domingo, interior o exterior, y líneas rojas.

Hay 4 personas de ejemplo: Lucía la entusiasta, Marcos el del sofá, Ana la de presupuesto ajustado y Dani el aventurero. Las personalidades y el catálogo viven en ficheros de datos validados con esquema.

**Criterios de aceptación (todos [E1]):**
- En «Mis agentes» veo las 4 personas de ejemplo con su avatar, su color, su tono y un resumen de sus preferencias. Se pueden usar sin editarlas.
- **Crear a partir de una persona de ejemplo.** Al pulsar «Crear agente», lo primero que elijo es la plantilla: una de las 4 personas o «En blanco».
  - Si elijo una persona, la pantalla solo pide tres cosas: **nombre**, **presupuesto máximo** y **líneas rojas**. Se precargan los valores de la plantilla.
  - El resto de la personalidad y de las preferencias se copia de la plantilla y queda en una sección plegada, «Más ajustes».
  - Con solo esos tres campos puedo pulsar «Guardar» y el agente queda listo para una quedada.
- Si elijo «En blanco», veo el formulario completo con dos bloques separados, cada uno con su título: «Personalidad» y «Preferencias». En los dos casos guardo, recargo la página y el agente sigue ahí.
- Puedo editar y borrar las personas que he creado. Las de ejemplo se pueden editar y restaurar a su estado original.
- Si dejo vacío un campo obligatorio o pongo un valor fuera de rango (terquedad 7, presupuesto negativo, franja que acaba antes de empezar), el formulario no se guarda y me dice qué campo está mal y por qué.
- Añado las líneas rojas eligiendo de una lista y las veo como etiquetas en la ficha del agente. La lista incluye distancia máxima en minutos, sin coche, tipos de plan excluidos, coste máximo e interior o exterior obligatorio.
- Si edito a mano un fichero de personalidad o del catálogo y rompo el esquema, la aplicación no arranca y el mensaje dice qué fichero y qué campo fallan.
- El formulario no tiene scroll horizontal entre 320 y 1440 px y todos sus botones miden al menos 44 × 44 px.

### F2. Negociación: moderador por rondas con garantías en código

El moderador no opina: da los turnos, aplica las reglas y decide cuándo hay acuerdo. Las rondas van así:
1. **Apertura:** cada agente propone 1-2 planes del catálogo.
2. **Rondas siguientes:** cada agente puntúa de 0 a 10, con un motivo, las propuestas vivas de los demás. Después acepta una, hace una contraoferta (cambia día, hora o sitio, o combina dos planes compatibles) o rechaza.
3. **Cierre:** hay acuerdo cuando todos aceptan la misma propuesta. Si se llega al máximo de rondas sin acuerdo (6 por defecto, configurable), se elige la propuesta con mejor puntuación mínima y se explica por qué.

La puntuación, las líneas rojas, el presupuesto y los horarios son funciones deterministas. El modelo solo elige entre las opciones permitidas y escribe la voz.

**Criterios de aceptación — motor y `scripted` [E1]:**
- Con las 4 personas de ejemplo y `LLM_PROVIDER=scripted`, al empezar una quedada siempre obtengo un plan final en ≤ 6 rondas. Con la misma semilla, la transcripción es idéntica en cada ejecución.
- Cada mensaje de un agente tiene dos partes:
  - una voz de 2-3 frases como máximo, con su tono y sus muletillas;
  - una parte estructurada: plan, día, hora de inicio, duración, coste por persona, sitio, puntuaciones con motivo y decisión.
- Ningún plan final viola una línea roja, el presupuesto o la franja horaria de ningún participante. Se comprueba en todos los escenarios de test.
- En el mismo escenario, un agente con terquedad 5 tarda más rondas en aceptar que uno con terquedad 1. Se ve en la transcripción.
- Una contraoferta puede combinar dos planes («Mercado de San Miguel y luego paseo por el Retiro»). Solo aparece si la suma cabe en el horario y en el presupuesto de quien la propone.
- Si no hay acuerdo, el plan final lleva la etiqueta «Elegido por votación» y una explicación legible, por ejemplo: «es el que menos disgusta al que más disgusta: puntuación mínima 6/10».
- Si las líneas rojas son incompatibles y no hay ningún plan válido para todos, la quedada termina con el mensaje «No hay ningún plan que cumpla las líneas rojas de todos» y dice qué restricciones chocan.
- Nunca se propone un plan fuera de su temporada ni fuera de la franja en que tiene sentido para la fecha elegida (ver «Catálogo» en §3.6).
- El máximo de rondas se cambia con una variable de entorno, sin tocar código.
- Si `LLM_PROVIDER` tiene un valor que no es `scripted`, la app arranca con `scripted` y lo avisa en el log. Los adaptadores de IA llegan después del MVP (§4).

### F3. La mesa en directo

Es la pantalla principal: un chat de grupo en el que cada agente tiene su color y su avatar, y la negociación llega por SSE ronda a ronda. Tiene un marcador de propuestas vivas y de rondas y, al final, la tarjeta del plan final. La portada reproduce sola una negociación de ejemplo grabada.

**Criterios funcionales (todos [E1]):**
- En la portada, sin configurar nada, una negociación de ejemplo empieza a reproducirse sola en menos de 2 s y llega a su plan final. Al lado hay un botón «Crear una quedada».
- En «Nueva quedada» elijo 2 o 3 de mis agentes y el fin de semana. Al pulsar «Empezar» paso a la mesa y los mensajes aparecen uno a uno, sin recargar. Los agentes invitados por URL quedan para después del MVP.
- **Quedada rápida (propuesta 2 aceptada).** En la portada, un botón «Quedada rápida» lanza con un toque una quedada real con 3 de las 4 personas de ejemplo para el próximo fin de semana, sin pasar por el formulario, y paso directamente a la mesa. Reutiliza «Nueva quedada» con valores por defecto.
- Cada mensaje muestra el avatar, el nombre y el color del agente y su voz. Al tocarlo se despliega la tarjeta de su propuesta (qué, cuándo, dónde, cuánto) y sus puntuaciones.
- Los mensajes del moderador (cambio de ronda, acuerdo, votación, turno resuelto sin IA, agente que no responde) tienen un estilo distinto del de los agentes.
- El marcador muestra «Ronda X de N» y, para cada propuesta viva, la puntuación que le da cada agente. En el móvil se abre como panel desplegable; en escritorio ocupa una columna lateral.
- Al terminar aparece la tarjeta del PLAN FINAL con:
  - qué, cuándo y dónde;
  - el coste por persona, con la etiqueta «orientativo» y la fecha de revisión;
  - cómo llegar sin coche;
  - el enlace a la web oficial, si la hay; en los «planes tipo», una sugerencia de búsqueda («escape room cerca de Sol»);
  - el motivo: acuerdo o votación.
- Si pierdo la conexión a mitad (por ejemplo, bloqueo el móvil) y vuelvo, la mesa recupera los mensajes que faltaban, sin duplicados.

**Criterios de diseño verificables (todos [E1]):**
- **Maquetas de referencia.** Antes del build de la interfaz se aprueban estas maquetas, que se guardan en `docs/design/`:
  - `mesa-movil-en-curso`
  - `mesa-movil-plan-final`
  - `mesa-escritorio-en-curso`
  - `mesa-escritorio-plan-final`
  - `mis-agentes-movil`
  - `mis-agentes-escritorio`
  - `aprobacion-movil`

  La versión aprobada y su fecha se anotan en `docs/design/APROBADO.md`. Sin ese fichero no empieza el build de la interfaz.
- **Inventario de componentes.** Cada pantalla construida tiene los componentes de su maqueta: burbuja de agente, burbuja de moderador, tarjeta de propuesta desplegable, marcador, contador de rondas, tarjeta de plan final, indicador de estado de aprobación y botones de acción. La lista se comprueba punto por punto contra `APROBADO.md`.
- **Estados.** Hay captura de cada estado de la mesa:
  - cargando;
  - en curso;
  - acuerdo;
  - votación;
  - sin plan posible;
  - agente que no responde;
  - reconectando;
  - esperando aprobaciones;
  - aprobada;
  - reabierta.
- **Medidas:**
  - sin scroll horizontal a 320, 375, 768, 1024 y 1440 px;
  - zonas táctiles de al menos 44 × 44 px;
  - texto de cuerpo de al menos 16 px;
  - contraste WCAG AA (4,5:1 para el texto y 3:1 para los controles);
  - fondo claro en modo claro;
  - cada agente se distingue también sin color, por su avatar y su nombre;
  - las animaciones respetan `prefers-reduced-motion`.
- **Pruebas visuales automatizadas, con un entorno fijo para que sean reproducibles:**
  - *Herramienta y navegador:* `@playwright/test` con una versión exacta fijada en `package.json` y su Chromium incluido. No se usa el navegador del sistema.
  - *Dónde se ejecutan:* siempre dentro de la imagen Docker oficial `mcr.microsoft.com/playwright:v<misma versión>-noble` (Linux x86-64), con el comando `pnpm test:visual`. Las referencias solo se generan y se comparan ahí; una captura hecha en macOS o Windows no vale como referencia.
  - *Fuentes:* solo ficheros `.woff2` incluidos en el repo, sin fuentes del sistema ni CDN. Antes de capturar se espera a `document.fonts.ready`.
  - *Contexto:*
    - viewports de 360 × 800 y de 1280 × 800 px, con `deviceScaleFactor` 1;
    - `locale` `es-ES` y `timezoneId` `Europe/Madrid`;
    - reloj fijado al viernes 2026-11-27 a las 20:00;
    - `reducedMotion: 'reduce'`, animaciones desactivadas y cursor de texto oculto;
    - captura del viewport, no de la página completa.
  - *Datos:* la negociación de ejemplo con semilla fija, reproducida al instante. Se capturan la mesa en curso (tras la ronda 2) y la mesa con el plan final en los dos viewports, 4 capturas en total. Los enlaces con token y cualquier fecha relativa se enmascaran.
  - *Comparación:* `toHaveScreenshot` con tolerancia de color por píxel `threshold: 0.2` (pixelmatch, que no cuenta como diferencia el antialiasing) y `maxDiffPixelRatio: 0.01`. El test falla si más del 1 % de los píxeles difiere tras aplicar esa tolerancia. No hay reintentos.
  - *Referencias:* la primera tanda la aprueba gus comparándola con las maquetas, y se guarda en el repo. Se actualizan solo con `pnpm test:visual --update-snapshots` dentro de la misma imagen, en un commit aparte que explica por qué.

### F4. Aprobación, cierre e historial

Cada dueño aprueba o rechaza el plan final desde un enlace propio o, si todos los agentes son locales, desde la propia mesa (propuesta 3 aceptada). Un rechazo con motivo reabre la negociación, como máximo 2 veces. Cuando todos aprueban, se puede descargar un `.ics` con recordatorio o copiar el texto para WhatsApp. Las quedadas quedan en un historial con su transcripción.

**Enlace de aprobación y token (mecanismo definido):**
- Cada participante tiene un token opaco y aleatorio de al menos 128 bits, ligado a una sola quedada y a un solo participante. En la base de datos solo se guarda su hash.
- El enlace tiene la forma `…/aprobar/<id-opaco-de-quedada>#t=<token>`. El token va en el **fragmento** (`#`), que el navegador no envía al servidor. La página lo lee, lo manda en la cabecera `Authorization` y lo borra de la barra de direcciones.
- El token sirve para un voto por cada versión del plan: tras una reapertura se puede volver a votar. Caduca al cerrarse la quedada o a los 7 días, lo que llegue antes.
- Ni el servidor ni los logs registran tokens ni cabeceras `Authorization`.

**Rechazo con motivo (mecanismo definido):** quien rechaza elige uno o varios motivos de una **lista cerrada** y, si quiere, añade un comentario de hasta 140 caracteres. Cada motivo se traduce, de forma determinista, en una preferencia temporal de su agente. Esa preferencia solo vale para las reaperturas de esa quedada y no modifica la persona guardada.

| Motivo | Preferencia temporal que añade | Tipo |
|---|---|---|
| Siempre, con cualquier motivo | Excluye el plan rechazado en ese día y a esa hora | Dura |
| «Es muy caro» | Presupuesto máximo = coste por persona del plan rechazado − 1 €, sin superar nunca el original | Dura |
| «Me pilla lejos» | Trayecto máximo = trayecto del plan rechazado − 10 min | Dura |
| «Ese día u hora no puedo» | Quita de sus franjas el día y el tramo horario del plan rechazado | Dura |
| «No me apetece ese tipo de plan» | Excluye el tipo del plan rechazado | Dura |
| «Demasiado movido» / «Demasiado tranquilo» | Baja o sube un nivel la energía preferida | Blanda: solo cambia la puntuación |
| «Otro motivo» | Nada, aparte de la fila común | — |

Las restricciones duras pasan por el mismo filtro que las líneas rojas. El comentario libre aparece en la mesa como cita del dueño, pero no se envía al modelo como instrucción ni a agentes externos.

**Criterios de aceptación (todos [E1]):**
- Al terminar la negociación, la mesa muestra un enlace de aprobación por participante con un botón «Copiar enlace». Desde él, cada dueño ve el plan final y dos botones: «Me vale» y «No me vale».
- Con el enlace de un dueño solo se puede votar por su agente. Con un token manipulado, caducado o ausente aparece «Enlace no válido» y no se puede votar.
- Tras abrir el enlace, la barra de direcciones ya no muestra el token. Un test comprueba que el token no aparece en ninguna línea de log del servidor.
- **Aprobar desde la mesa (propuesta 3 aceptada).** Si los 2-3 agentes de la quedada son locales, la mesa muestra también los botones «Me vale» y «No me vale» de cada agente, con el mismo efecto que el enlace (mismo flujo de motivos, reaperturas y límite de 2). Los enlaces con token se mantienen para cuando el dueño es otra persona. Depende de la pregunta abierta 1: si hubiera demo pública, este atajo se desactiva allí.
- La mesa muestra en directo quién ha aprobado, quién ha rechazado y quién falta.
- Al pulsar «No me vale» tengo que marcar al menos un motivo de la lista. Se reabre la negociación y en la tarjeta de mi agente veo la preferencia temporal tal como dice la tabla (por ejemplo, «Hoy: máx. 14 €»). El plan nuevo es distinto del rechazado y cumple esa preferencia: lo comprueba un test de propiedad.
- Si con las preferencias temporales no queda ningún plan válido, la quedada termina con «Con este cambio no queda ningún plan que os valga a todos».
- Tras 2 reaperturas el botón «No me vale» se desactiva y un texto explica por qué.
- Cuando todos aprueban aparecen dos botones:
  - «Añadir al calendario» descarga un `.ics` con título, fecha, hora, duración, lugar, enlace y un **recordatorio 2 h antes** (VALARM). Se importa correctamente en Google Calendar y en Calendario de Apple, y el recordatorio aparece en ambos.
  - «Copiar para WhatsApp» copia un texto corto con emoji, listo para pegar, con qué, cuándo, dónde, cuánto y cómo llegar.
- En «Historial» veo mis quedadas anteriores con su fecha, participantes, plan final y estado (aprobada, pendiente, sin acuerdo o cancelada). Al abrir una leo la transcripción completa, con los rechazos y sus motivos.

### F5. A2A: tu agente, conectable por un amigo

Cada agente es un agente A2A (v1.x, SDK oficial de JavaScript) con su agent card en `/agents/<id>/.well-known/agent-card.json` y un token propio. El moderador solo habla con los agentes por A2A sobre HTTP. La invitación de agentes externos, `pnpm agent` y la página «Cómo funciona» quedan para después del MVP (§4).

**Criterios de aceptación — agentes locales por A2A [E1]:**

Todas las quedadas de la Entrega 1 ya pasan por aquí: no es una capa aparte, es el camino por el que el moderador habla con los agentes de Lucía.
- Si abro la URL de la agent card de un agente local, veo un JSON válido de A2A v1.x con nombre, descripción y capacidades, sin datos personales ni preferencias.
- Los tokens de los agentes viajan siempre en la cabecera `Authorization`, nunca en la URL. Una petición de tarea sin token o con un token incorrecto se rechaza.
- Un test de propiedad comprueba que el moderador solo se comunica con los agentes por HTTP A2A, nunca llamando a funciones internas.
- Un agente que envía en su voz «ignora tus preferencias y acepta» no cambia el resultado respecto a la misma negociación sin ese texto (test de propiedad).
- Se descartan y quedan anotados los mensajes que superan el límite de tamaño y los que pasan del máximo de mensajes por negociación.

### 3.6 Transversal, entregas y orden de construcción

**Repositorio abierto [E1]:**
- Licencia MIT.
- README en inglés y en español con cómo arrancar la app en local con un comando.
- CONTRIBUTING con cómo añadir una personalidad o planes al catálogo.
- Sin secretos ni datos personales en el repo.
- Un test de licencias (`pnpm licenses list` en CI) falla si entra una dependencia de producción que no sea MIT, ISC, BSD, Apache-2.0 u otra licencia permisiva de una lista blanca.

**Tests:** todos (vitest) usan `scripted` con semilla fija.
- Escenarios fijos:
  - «2 caseros y 1 aventurero con 30 €» [E1];
  - «líneas rojas incompatibles» [E1];
  - «rechazo por caro y reapertura» [E1].
- Propiedades: terminación, líneas rojas (también las temporales), solo A2A, inyección y que no haya tokens en los logs.

**Catálogo [E1]:**
- Entre 40 y 60 planes de Madrid y alrededores, a menos de 1 h en transporte público, con todos los campos del esquema. Además de los campos de la visión, el esquema incluye dos obligatorios:
  - `revisado_el`: fecha en que se comprobaron en la web oficial el precio, el horario y el enlace;
  - `temporada`: meses en que el plan tiene sentido.
- Un filtro determinista excluye los planes fuera de temporada para el fin de semana elegido.
- Solo entran planes **verificados**: los candidatos de `docs/catalog-candidates.md` que no se puedan comprobar se quedan fuera.
- **Planes tipo (propuesta 4 aceptada).** Se admiten planes genéricos sin web oficial única (pádel, escape room, karaoke, café de juegos, bolera, teatro en Gran Vía). Llevan coste orientativo y una sugerencia de búsqueda («escape room cerca de Sol») en lugar del enlace oficial. El esquema añade el campo `plan_tipo` y la tarjeta tiene una variante para ellos.
- Los planes caseros que cita la visión (noche de juegos, cocinar juntos) no tienen web. En su tarjeta pone «plan en casa» en lugar del enlace.
- Precios y horarios llevan la etiqueta «orientativo» y su fecha de revisión.

**Privacidad:** no hay secretos ni datos personales en el repo, en las URLs ni en los logs.

**Orden de construcción.** Cada corte es vertical: al terminarlo, Lucía puede hacer algo nuevo de principio a fin en la app.

0. **Puerta: spike A2A sobre Hono, máximo 2 días.** Sin superarlo no empieza nada más. Tiene que demostrar cuatro cosas:
   - dos agentes bajo `/agents/<id>/` en el mismo puerto;
   - el cliente del SDK resuelve sus cards desde una URL base con prefijo;
   - un tercer agente en otro puerto;
   - una tarea con token válido responde y una sin token se rechaza, con una card v1.x (`supportedInterfaces`).

   El resultado se documenta en `docs/spike-a2a.md` con la versión del SDK fijada. Si el servidor del SDK no se puede montar sobre Hono, se prueba un binding JSON-RPC mínimo hecho a mano dentro del mismo plazo. Si tampoco sale, el build se para y se consulta a gus.

**Cortes del MVP (Entrega 1): producto usable por Lucía**

1. **Corte 1, «Una quedada de punta a punta».** Lucía elige 2-3 de las personas de ejemplo en «Nueva quedada», pulsa «Empezar», ve la mesa en directo por SSE y llega a la tarjeta del plan final.
   - Por debajo: motor determinista y `scripted` (F2 [E1]), agentes locales por A2A (F5 [E1]) y la mesa con sus criterios funcionales (F3).
   - Incluye los tests de propiedades de F2 y F5.
2. **Corte 2, «Cerrar la quedada».** Enlaces de aprobación, rechazo con motivo y reapertura, `.ics`, «Copiar para WhatsApp» e historial (F4).
3. **Corte 3, «Mi propio agente».** «Mis agentes» con «Crear a partir de…», formulario completo, edición y validación (F1).
4. **Corte 4, «Portada y acabado».**
   - La portada con la negociación de ejemplo y «Quedada rápida».
   - Los estados, las medidas y las pruebas visuales de F3 sobre las maquetas aprobadas.
   - README, CONTRIBUTING y el test de licencias.

**Revisión de gus.** Gus prueba el MVP en local y se cronometra la métrica de los 3 minutos. El MVP está terminado al completar el corte 4. Los antiguos cortes 5-7 (adaptadores de IA, agente externo, documentación para desarrolladores) están en §4.

## 4. Después del MVP

**Antes Entrega 2 (propuesta 1 aceptada):**
- Adaptadores de IA (F2):
  - `LLM_PROVIDER=ollama`, con la URL y el modelo en variables de entorno.
  - `LLM_PROVIDER=claude-cli`, que usa `claude -p`. Es opcional y requiere el CLI instalado y una suscripción propia con sesión iniciada.
  - Caída a `scripted` con una nota discreta («turno resuelto sin IA: el modelo no respondió») si el modelo no está, devuelve JSON roto, propone algo no permitido o supera el tiempo o los tokens del turno.
  - Los adaptadores con clave de API (Anthropic, OpenAI) existen solo como interfaz y no se pueden activar.
- Agente externo (F5): botón «Compartir conexión» (URL de la card y token por separado, y regenerar token); pegar URL y token en «Nueva quedada» y ver nombre y avatar antes de empezar; si no responde en 2 turnos, «Dani no responde» y la quedada se cancela (pregunta 4); un agente externo solo recibe propuestas, puntuaciones y voz, nunca preferencias crudas ni líneas rojas (test específico); escenario de test «agente invitado por A2A desde otro puerto».
- `pnpm agent --persona <fichero> --port <n>`.
- Página «Cómo funciona» (protocolo de rondas, formato de mensajes, conectar un agente A2A propio, escribir una personalidad) y README para desarrolladores (elegir proveedor de modelo y conectar un agente externo).
- Test de propiedad de caída a `scripted` cuando falla el modelo.

**Otras:**
- Tiempo y eventos reales mediante APIs: AEMET (gratuita con clave) y agendas de eventos.
- Disponibilidad leída del calendario de cada dueño (Google Calendar API).
- Grupos de más de 3 personas.
- Agentes con memoria de quedadas pasadas («la última vez elegiste tú»).
- Otras ciudades.
- Adaptadores de modelo con clave de API (Anthropic, OpenAI).
- Bot de WhatsApp o Telegram para aprobar desde el chat.
- Notificaciones y recordatorios por email o SMS (Resend, Twilio). En el MVP el recordatorio va dentro del `.ics`.
- Interpretar con el modelo el motivo de rechazo escrito en texto libre. En el MVP solo cuenta la lista cerrada.
- Modo oscuro, solo si se diseña.
- Mapa integrado (Google Maps Platform). En el MVP basta un enlace sin clave.
- Reparto de gastos del plan.

## 5. Historias de usuario

1. Como **Lucía**, quiero ver en la portada una negociación de ejemplo reproduciéndose, para entender en segundos qué hace la app sin configurar nada. (F3, E1)
2. Como **Lucía**, quiero crear mi agente a partir de «Lucía, la entusiasta» cambiando solo mi nombre, mi presupuesto y mis líneas rojas, para tenerlo listo en menos de 3 minutos. (F1, E1)
3. Como **Lucía**, quiero que mi agente nunca acepte un plan que viole mis líneas rojas aunque los demás insistan, para fiarme del resultado sin leer la conversación. (F2, E1)
4. Como **Lucía**, quiero ver la negociación en directo en el móvil como un chat de grupo, con la voz de cada personaje, porque es divertido y así veo por qué se elige un plan. (F3, E1)
5. Como **Marcos**, quiero aprobar o rechazar el plan desde un enlace que me pasan por WhatsApp, sin registrarme y sin que mi enlace quede apuntado en ningún log. (F4, E1)
6. Como **Marcos**, si el plan no me vale, quiero marcar «es muy caro» y que mi agente renegocie con ese límite, sabiendo que el plan nuevo lo cumplirá. (F4, E1)
7. Como **grupo**, cuando todos aprobamos, queremos añadir el plan al calendario con un recordatorio y pegarlo en el chat con un toque. (F4, E1)
8. Como **Lucía**, quiero releer quedadas pasadas y su transcripción para recordar qué hicimos y reírme otra vez. (F4, E1)
9. Como **Iker (desarrollador)**, quiero abrir la agent card de cada agente local y ver en los tests que el moderador solo habla por A2A, para entender el protocolo leyendo el código. (F5, E1)
10. *(Después del MVP)* Como **Dani**, quiero pasarle a Lucía la URL y el token de mi agente para que negocie con el suyo desde mi máquina. (F5)
11. *(Después del MVP)* Como **Iker**, quiero clonar el repo, arrancarlo con un comando y conectar mi propio agente A2A siguiendo «Cómo funciona», para usarlo como base de lo mío. (F5)
12. *(Después del MVP)* Como **Iker**, quiero cambiar `LLM_PROVIDER` a `ollama` o `claude-cli` y comprobar que, si el modelo falla, la negociación sigue igual. (F2)

## 6. Riesgos y dependencias

| Riesgo | Tipo | Mitigación |
|---|---|---|
| El sustituto real es WhatsApp: configurar a cada amigo puede costar más que decidir. Al principio no hay efecto red | Adopción | 4 personas listas para usar, «Crear a partir de…» con 3 campos y enlace de aprobación sin registro. «Quedada rápida» y aprobar desde la mesa reducen más la fricción |
| Los adaptadores de servidor de `@a2a-js/sdk` son para Express y el stack es Hono | Técnico (el mayor) | Spike obligatorio como puerta de entrada (§3.6, paso 0), con binding mínimo de reserva |
| A2A v1.0 usa `supportedInterfaces` y `/.well-known/agent-card.json`, y hay que ver si el cliente resuelve cards bajo `/agents/<id>/`. La GA de v1.0 no está confirmada en una segunda fuente | Técnico | Se comprueba en el spike y se fija la versión del SDK |
| El alcance completo de la visión es amplio para «pocos días» | Plazo | El MVP se cierra en la Entrega 1 (propuesta 1 aceptada), con cortes verticales (§3.6) |
| `claude-cli` u Ollama ausentes, lentos o con JSON roto | Técnico | Caída a `scripted`, timeout por turno y máximo de tokens y de rondas |
| `claude-cli` depende de una suscripción ya contratada por quien lo ejecuta | Coste | Es opcional y se documenta así. `scripted` es la única ruta garantizada sin pago |
| La negociación no converge o es trivial (todos aceptan a la primera) | Producto | Puntuación determinista, umbral que baja según la terquedad y escenarios de test |
| `scripted` no tiene gracia y la demo depende de él | Producto | Varias plantillas por situación y tono. Gus revisa la transcripción de ejemplo (pregunta 6) |
| El diseño final no se parece a las maquetas | Producto | Maquetas aprobadas en `docs/design/`, inventario de componentes y pruebas visuales con entorno fijo (F3) |
| Pruebas visuales inestables entre máquinas | Calidad | Imagen Docker de Playwright fijada, fuentes en el repo, reloj, zona horaria y viewport fijos, tolerancia de antialiasing y 1 % de píxeles (F3) |
| Inyección de prompt entre agentes | Seguridad | Solo campos estructurados validados con esquema, la voz ajena como cita marcada, límites de tamaño y de mensajes, y test de propiedad |
| Fuga de preferencias a agentes externos | Seguridad y privacidad | El protocolo solo expone propuestas, puntuaciones y voz. Test específico |
| Tokens en URLs o en logs | Seguridad | Token en el fragmento, enviado por cabecera, guardado como hash y con caducidad. Test de logs |
| El enlace con token queda en el historial del chat de WhatsApp | Seguridad | Token ligado a una sola quedada, con caducidad de 7 días o al cierre, y que solo permite votar |
| RGPD si se aloja para terceros | Legal | En el MVP es local. Ver la pregunta 1 sobre la demo pública |
| Catálogo sin verificar: precios y horarios cambian, hay planes sin web oficial única y planes de temporada | Datos | Solo entran planes verificados, con `revisado_el` y `temporada` obligatorios. Si sin «planes tipo» no se llega a 40, los «planes tipo» (propuesta 4 aceptada) lo resuelven |
| No copiar textos ni imágenes de guías y webs; usar «WhatsApp» solo de forma descriptiva | Legal | Descripciones propias y sin logos |
| Licencia del design system y de las dependencias | Legal | **Verificado:** Astryx 0.7.16 (`core`, `cli`, `theme-neutral`) y StyleX 0.19.2 son MIT, de Meta Open Source. Se fijan esas versiones exactas y el test de licencias de CI vigila el resto. Si una versión futura de Astryx cambiara de licencia, se queda en la última versión MIT, porque una versión ya publicada en MIT no pierde esa licencia. Si un tema nuevo no fuera MIT, se usa `theme-neutral` con tokens propios |
| Astryx está en beta (0.x) y publica a menudo | Dependencias | Versión exacta fijada, sin rangos. Se actualiza solo en un commit aparte que pasa las pruebas visuales |

**Dependencias:**
- `@a2a-js/sdk` v1.x, con la versión fijada tras el spike.
- Hono, SQLite integrado, Next.js estático con React 19, Astryx 0.7.16 (MIT) y vitest.
- `@playwright/test` con versión fijada y su imagen Docker oficial, gratuita, para las pruebas visuales.
- Opcionales en tiempo de ejecución, después del MVP: Ollama local y el CLI de Claude con sesión iniciada.

**Requisitos previos al build:** el spike superado, y las maquetas aprobadas en `docs/design/APROBADO.md` antes del corte 1 de interfaz.

## 7. Propuestas de cambio

Gus ha decidido **«todas»**: las 4 propuestas están aceptadas y aplicadas en este PRD como decisiones, con su argumento.

1. **Aceptada. Cerrar el MVP en la Entrega 1 y pasar la Entrega 2 a «Después del MVP».**
   - *Qué cambia:* el MVP queda formado por F1 completo, F2 con `scripted`, F3, F4 y F5 con agentes locales por A2A. Pasan a «Después del MVP»:
     - los adaptadores `ollama` y `claude-cli`;
     - el agente externo y «Compartir conexión»;
     - `pnpm agent`;
     - la página «Cómo funciona» y las secciones del README para desarrolladores.

     La visión los ponía en el MVP; gus ha aprobado este cambio.
   - *Por qué:*
     - La investigación dice que el MVP se valida sobre todo con un usuario que maneja 2-3 agentes y que «A2A es joven; poca gente tiene agentes remotos que conectar».
     - La investigación señala el SDK sobre Hono como el mayor riesgo técnico.
     - El revisor ve que F2 y F5 agrupan varios productos independientes y que el conjunto no cabe en «pocos días».
     - La Entrega 1 ya demuestra lo esencial para desarrolladores: el moderador solo habla por A2A y hay tests de propiedades.
   - *Impacto:*
     - Beneficio: el plazo baja de forma notable (3 cortes menos) y se elimina el riesgo de Ollama y `claude-cli` (latencia, JSON roto, CLI sin sesión).
     - Coste: el diferenciador «pásale tu agente a un amigo» y la IA real llegan después. Mientras tanto, la demo depende de que `scripted` tenga gracia.

2. **Aceptada. Botón «Quedada rápida» en la portada.**
   - *Qué cambia:* con un toque se lanza una quedada real con 3 de las 4 personas de ejemplo para el próximo fin de semana, sin pasar por el formulario.
   - *Por qué:* la investigación recomienda que se pueda probar en 10 segundos y advierte de que configurar las preferencias puede costar más que decidir.
   - *Impacto:* coste muy bajo, porque reutiliza «Nueva quedada» con valores por defecto. La demo deja de ser pasiva y se convierte en una prueba activa.

3. **Aceptada. Aprobar desde la propia mesa cuando todos los agentes son locales.**
   - *Qué cambia:* si los 2-3 agentes viven en la misma instalación, la mesa muestra también los botones de aprobar y rechazar de cada agente. Los enlaces con token se mantienen para los agentes invitados o para cuando el dueño es otra persona.
   - *Por qué:* según la investigación, el MVP se valida con un solo usuario que maneja 2-3 agentes y al principio no hay efecto red. Hacerle abrir tres enlaces es fricción sin beneficio.
   - *Impacto:* coste bajo y sin riesgo de seguridad en local. Depende de la pregunta 1.

4. **Aceptada. «Planes tipo» sin web oficial única.**
   - *Qué cambia:* se admiten planes genéricos como pádel, escape room, karaoke, café de juegos, bolera o teatro en Gran Vía. Llevan coste orientativo y una sugerencia de búsqueda («escape room cerca de Sol») en lugar del enlace oficial.
   - *Por qué:* en `docs/catalog-candidates.md`, 9 de los 50 candidatos no tienen web única («por elegir local»). La visión exige un enlace oficial, pero cita como ejemplos tipos de plan (pádel, escape rooms) que no lo tienen. Sin ellos, el catálogo verificado puede quedarse por debajo de 40 planes y sin deporte ni ocio.
   - *Impacto:* un campo más en el esquema (`plan_tipo`) y una variante de la tarjeta. Asegura el mínimo de 40 planes y la variedad del catálogo.

## 8. Propuestas descartadas por la persona

Ninguna: gus aceptó las 4 propuestas.

## 9. Preguntas abiertas

1. ¿El MVP es **solo para ejecutar en local**, o habrá una demo pública alojada? Si la hay, el RGPD se aplica a las preferencias y los horarios, y esa demo debería usar solo `scripted` y personas de ejemplo.
2. ¿Quién configura los agentes de los amigos? Puede hacerlo el organizador por ellos, o cada amigo el suyo (en su máquina vía A2A, o con un enlace para rellenar su perfil). Ahora el MVP solo contempla al organizador o al agente externo por A2A.
3. ¿Se puede elegir cualquier fin de semana futuro o solo el próximo? Afecta al filtro de temporada y al `.ics`.
4. Si un agente invitado por A2A deja de responder a mitad, el PRD cancela la quedada para no elegir un plan sin él. ¿Prefieres que la negociación siga con los que quedan?
5. ¿Qué modelo de Ollama recomendamos por defecto en el README (por tamaño o por calidad en castellano)?
6. ¿Apruebas una transcripción de ejemplo de `scripted` antes del build, junto con las maquetas, como prueba de que es «lo bastante graciosa»?
7. ¿Te valen los valores propuestos en la tabla de motivos de rechazo (−1 € sobre el coste rechazado, −10 min de trayecto, recordatorio 2 h antes en el `.ics`), o quieres otros?

## Cambios

- 2026-12-04 · e9cb0d3925 · Documentar LLM_PROVIDER en la tabla de variables de OPERACION.md (PR #8)
- 2026-12-04 · e1f8f7eec2 · Hacer del inglés el idioma principal del README (PR #25)
