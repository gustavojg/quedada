# Brief de diseño — <producto>
Estado: borrador

<!--
Brief de diseño del producto. Lo escribe el agente de `sf design brief <producto>` (prompts/design-brief.md) y lo
aprueba la persona en la petición hitl de ese pipeline. Mientras no diga «aprobado», ninguna entrega de Delivery
que toque UI puede seguir (puerta design_brief_check).
- No cambies ni reordenes las cabeceras `##`: el validador (src/core/design-brief.ts) y el revisor visual las leen.
- Estado: `borrador` o `aprobado`. Solo lo cambia `sf design brief-approve`.
- No dejes marcadores de trabajo sin hacer: el validador los rechaza.
-->

## Objetivos y público
<!--
Para quién es (persona concreta, no "usuarios"), en qué momento abre el producto y qué debe conseguir (el verbo).
Objetivo medible del producto y qué manda en cada pantalla principal.
-->

## Competencia y referencias
<!--
Entre 3 y 5 productos o webs reales, cada uno con su URL https y qué se toma de él: estructura, tono, tipografía
o uso de imagen. Si la búsqueda web falló, escribe una línea «Aviso: referencias sin verificar» y no inventes URLs.
Formato: `- <URL https> — qué tomamos (estructura / tono / tipografía / imagen)`.
-->

## Estructura de pantallas y jerarquía
<!--
Pantallas principales en orden de recorrido, y en cada una qué módulo manda, qué va después y qué se esconde.
-->

## Plantillas UI/UX y adaptación
<!--
Plantillas o patrones de la industria de los que parte cada pantalla (con URL si existe) y qué se adapta y por qué.
-->

## Paleta
<!--
Tabla con token, hex y contraste calculado (razón N:1 frente a la superficie donde se usa; AA = 4.5:1 en texto):

| Token | Hex | Contraste |
| --- | --- | --- |
| --surface-0 | (hex) | — |
| --ink-1 | (hex) | N:1 sobre --surface-0 |
| --brand | (hex) | N:1 sobre --surface-0 |

Prohibido: la web oscura genérica (fondo casi negro, texto gris y un acento neón) que comparten todos los productos.
Solo se admite un tema oscuro si va acompañado de una línea:
Justificación del sector: <por qué este sector y este público lo piden>

Modo oscuro (línea fuera del comentario, `si` o `no`): `no` es el valor por defecto y también el que se asume si la
línea falta. Con `no` no puede haber bloque oscuro en los tokens ni en los mockups. Con `si` hace falta un bloque
oscuro COMPLETO y la línea «Justificación del sector:».
-->
Modo oscuro: no

## Tipografía
<!--
Familias concretas (nombre y fuente: Google Fonts, sistema, licencia) para titulares y texto, y la escala de tamaños
(p. ej. 14/16/20/28/40) con su interlineado.
-->

## Imágenes e iconografía
<!--
Plan de fotos o ilustraciones reales por pantalla principal, con su fuente y su licencia (propias del cliente,
Unsplash, ilustración propia...). Juego de iconos y licencia. Qué se ve mientras no exista la imagen.
-->

## Tono de los textos y lo que no debe parecer
<!--
Cómo habla el producto (registro, longitud, ejemplos de botones y mensajes) y lo que no debe parecer (p. ej. un
panel SaaS oscuro genérico, una plantilla de landing sin personalidad).
-->
