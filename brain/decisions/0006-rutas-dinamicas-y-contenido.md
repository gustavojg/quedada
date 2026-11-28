# 0006 — Rutas dinámicas sobre el export estático y contenido en ficheros

## Contexto
El export estático de Next no genera páginas para ids que no existen en el build (`/mesa/<id>`,
`/aprobar/<id>`, `/agentes/<id>`, `/historial/<id>`). F1 exige que personalidades y catálogo vivan en ficheros
validados con esquema y que la app no arranque si se rompen, diciendo fichero y campo.

## Decisión
- `src/shells.ts` mapea esas rutas al `index.html` de una página genérica del export (`mesa/`, `aprobar/`,
  `agentes/editar/`); el id se lee en cliente de `location.pathname`. Se registra antes de `mountWeb` y solo
  actúa si la ruta no existe como fichero o directorio del export.
- `content/` (repo) guarda personas, catálogo (un JSON por plan), voces de `scripted` y la demo grabada, en
  JSON validado con zod en `src/contenido/`. Error de arranque: `<fichero>: <ruta.del.campo>: <motivo>`.

## Alternativas descartadas
- Ids en query (`/mesa/?id=`): el PRD fija la forma `…/aprobar/<id>#t=<token>`; se usa el mismo patrón en todo.
- SSR de Next: el stack no lo soporta (`not_when`).
- YAML: una dependencia más sin necesidad; JSON se valida igual y CONTRIBUTING lo explica.

## Consecuencias
- Añadir una página con id = añadir una entrada a `shells.ts` y su test.
- Las ediciones de personas de ejemplo van a BD; «Restaurar» vuelve a leer el fichero.
