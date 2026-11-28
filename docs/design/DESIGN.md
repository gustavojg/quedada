# DESIGN — quedada

<!--
docs/design/DESIGN.md: reglas de aplicación de los mockups. Las cabeceras «##» son estables.
Pantalla ancla: La mesa (/mesa/id en screens.yaml; en el producto, /mesa/:id), mockups/mesa-id.html. El resto de pantallas de screens.yaml se compone
con su rejilla, cabecera, pie, ritmo y tipografía.
-->

## Módulos por página
- La mesa `/mesa/id` (ancla; en el producto, `/mesa/:id`): cabecera de la quedada (título, participantes, línea de rondas), marcador,
  hilo, billete del plan, aprobación por agente, enlaces para votar (plegados) y cierre. Debajo, en el
  mockup, sus estados vacío y error.
- Portada `/`: hero con «Quedada rápida» y la demo de la mesa, garantías con cifras, personajes, cómo va en
  3 pasos, qué planes salen, FAQ en acordeón y banda para desarrolladores.
- Nueva quedada `/nueva/`: elige 2 o 3 agentes, elige finde en chips y barra con «Empezar».
- Mis agentes y Crear o Editar agente: cabecera con «Crear agente», rejilla de personajes; formulario en
  pasos con «Más ajustes» plegado.
- Historial y Transcripción: filas con fecha, avatares, plan, estado y mini línea de rondas; la
  transcripción es la mesa en solo lectura.
- Aprobar `/aprobar/:id`: una columna de 480 px con quién vota, el billete y los dos botones.

## Orden y densidad
- Una sola acción principal (botón ladrillo) por pantalla. En la mesa es «Me vale» mientras falte algún
  voto y «Copiar para WhatsApp» cuando todos aprueban; el otro va como secundario.
- En 360 px los módulos se apilan en el mismo orden del DOM que en 1280 px: cabecera, marcador, hilo,
  billete, aprobación, enlaces, cierre. En 1280 el marcador pasa a la columna lateral sin cambiar el orden
  de tabulación.
- Densidad media: 12 px entre burbujas, 24 px alrededor de cada rótulo de ronda, 48 px entre bloques.
- La voz de los agentes va a 18 px (`--font-size-lg`); el cuerpo a 16 px; horas, metadatos y rótulos a 14 px.
  Las cifras (puntuaciones, euros, horas) van con cifras tabulares.
- El detalle de cada propuesta va plegado en su burbuja (`<details>`); las preferencias de los agentes no
  aparecen nunca en la mesa.
- En móvil, al llegar el plan, una barra inferior fija repite el estado («Falta: Marcos») y la acción
  principal; el mockup la dibuja a 360 px, pegada al pie del bloque, para que la primera pantalla tenga
  su acción principal. Repite el «Me vale» del bloque de aprobación: es la misma acción, no una segunda.
- Si no hay plan posible, la mesa da el motivo sin nombrar las líneas rojas de nadie («cada propuesta
  choca con algo que alguien de la mesa no acepta») y enlaza a Mis agentes.
- Estados obligatorios de cada pantalla (screens.yaml): con datos, vacío y error, visibles a 360 y 1280.
  Los avisos y errores llevan siempre icono y palabra, y un borde completo de 1 px; nunca solo color.

## Imágenes y sustitutos
No hay fotos. Todo es SVG propio, en trazo de 2 px y formas planas, con colores solo de los tokens:
- Logotipo: tres trazos en tinta que llegan a una estación de destino cuadrada en ladrillo, y «quedada» en
  la tipografía de titulares. Variante monocroma en tinta para el pie y favicon cuadrado solo con el
  símbolo.
- Avatares: círculo con borde en tinta y un rasgo que se reconoce sin color (girasol de Lucía, párpados a
  media asta de Marcos, gorro de Dani, hucha de Ana).
- Línea de rondas: estaciones de 12 px unidas por un trazo de 4 px; hechas en tinta, la actual o el destino
  en ladrillo, las no usadas huecas.
- Donde falte una ilustración, un bloque con el color de fondo de marca (`--color-background-muted`) y el
  titular; nunca imágenes de banco ni generadas.

## Modo oscuro
Modo oscuro: no

Los mockups fijan `color-scheme: light` y no heredan la preferencia del sistema (ADR 0017, apartado C).
El valor lo fija «Modo oscuro» del `brain/design-brief.md` (`si` → «entregado», `no` → «no»); sin brief
aprobado, `no`.
