# 0006 — Dynamic routes over the static export, and content in files

## Context
Next's static export does not generate pages for ids that do not exist at build time (`/mesa/<id>`,
`/aprobar/<id>`, `/agentes/<id>`, `/historial/<id>`). F1 requires personalities and the catalogue to live in
schema-validated files, and the app to refuse to start if they break, naming the file and field.

## Decision
- `src/shells.ts` maps those routes to the `index.html` of a generic page in the export (`mesa/`, `aprobar/`,
  `agentes/editar/`); the id is read on the client from `location.pathname`. It is registered before
  `mountWeb` and only acts if the route does not exist as a file or directory of the export.
- `content/` (repo) holds personas, the catalogue (one JSON per plan), the `scripted` voices and the recorded
  demo, in JSON validated with zod in `src/contenido/`. Startup error:
  `<fichero>: <ruta.del.campo>: <motivo>`.

## Rejected alternatives
- Ids in the query (`/mesa/?id=`): the PRD sets the shape `…/aprobar/<id>#t=<token>`; the same pattern is
  used everywhere.
- Next SSR: the stack does not support it (`not_when`).
- YAML: one more dependency with no need; JSON is validated just as well and CONTRIBUTING explains it.

## Consequences
- Adding a page with an id = adding an entry to `shells.ts` and its test.
- Edits to sample personas go to the DB; «Restaurar» reads the file again.
