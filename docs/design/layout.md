# Layout — quedada

<!--
docs/design/layout.md (ADR 0017, apartado B). Es medible: el crítico visual comprueba estas cifras en la
captura y en el DOM. Las cabeceras «##» son estables. Fijado por la pantalla ancla, La mesa (/mesa/id, mockups/mesa-id.html), y
heredado por el resto de pantallas.
-->

## Rejilla
12 columnas con 24 px de separación (`--spacing-6`); ancho máximo de lectura 1120 px, centrado.
En la mesa a 1280 px: cabecera de la quedada a 12 columnas; hilo, billete, aprobación y cierre en las
columnas 1-8 (con el hilo limitado a 680 px de medida); marcador en las columnas 9-12, fijo al hacer scroll.
A 360 px todo va a una columna y el marcador es un panel que baja desde la cabecera.

## Espaciado
Escala de espaciado con tres niveles sobre la base de 4 px de Astryx; los rellenos internos de tarjeta y
control usan 12 o 16 px de esa misma base.
- Dentro del módulo: 12 px
- Entre módulos: 24 px
- Entre bloques de página: 48 px

El rótulo del moderador lleva 24 px arriba y abajo (entre módulos): marca el cambio de ronda; entre
burbujas de la misma ronda, 12 px.

## Eje de alineación
Un solo eje por página: el borde izquierdo de la columna 1. Arrancan en él la marca, el `<h1>`, los avatares
de la cabecera, la línea de rondas, el avatar de cada burbuja, el billete y los botones. La única excepción
es el rótulo del moderador, centrado sobre el hilo, porque no es la voz de nadie (la pizarra del camarero).

## Anchos por breakpoint
- 360 px: contenido a 328 px (16 px de margen a cada lado), una columna.
- 1280 px: contenido a 1120 px, rejilla completa de 12 columnas (hilo de 8 columnas, 738 px, con medida máxima de 680 px; marcador de 4 columnas, 357 px).
