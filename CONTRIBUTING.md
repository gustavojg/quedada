# Cómo contribuir

Las convenciones de código, tests y commits están en [`brain/conventions.md`](brain/conventions.md). Se trabaja
con TDD: primero un test que falla, luego el código mínimo para que pase, y un commit por cambio. Antes de abrir
un PR, `pnpm typecheck && pnpm test` en verde.

El contenido de `content/` es JSON validado con zod (`src/contenido/esquemas.ts`). Un error se informa como
`fichero: campo: motivo` (por ejemplo `ana.json: personalidad.terquedad: …`). Las personas se validan al
arrancar, así que una persona rota impide arrancar la app. El catálogo se valida con `cargarCatalogo()`; todavía
no se carga al arrancar.

## Añadir una personalidad

Crea `content/personas/<id>.json`. El `id` va en minúsculas, números y guiones, y debe coincidir con el nombre
del fichero. Campos (`Persona`):

- `id`
- `personalidad`:
  - `nombre`: 1 a 40 caracteres.
  - `avatar`: id del SVG, en minúsculas, números y guiones.
  - `color`: hex `#RRGGBB`.
  - `tono`: `entusiasta`, `perezoso`, `ahorrador`, `aventurero` o `neutro`.
  - `terquedad`: entero de 1 a 5.
  - `muletillas`: de 1 a 5 frases de hasta 60 caracteres.
- `preferencias`:
  - `presupuesto_max`: euros, ≥ 0.
  - `intereses`: de `cultura`, `naturaleza`, `comida`, `deporte`, `fiesta`, `tranquilo`.
  - `energia`: entero de 1 a 3.
  - `franjas`: `{ "sabado": [...], "domingo": [...] }` con franjas `{ "desde": "HH:MM", "hasta": "HH:MM" }` y
    `desde` anterior a `hasta`.
  - `ambiente`: `interior`, `exterior` o `igual`.
  - `lineas_rojas`: lista de `{ "tipo": "distancia_max", "minutos": N }`, `{ "tipo": "sin_coche" }`,
    `{ "tipo": "tipos_excluidos", "tipos": [...] }`, `{ "tipo": "coste_max", "euros": N }` o
    `{ "tipo": "ambiente_obligatorio", "ambiente": "interior" | "exterior" }`.

Por convención, como las personas de ejemplo, toda persona lleva la línea roja `sin_coche`. Para probarla:

```sh
pnpm vitest run src/contenido/cargar.test.ts
```

## Añadir un plan

Crea `content/catalogo/<slug>.json`. El `id` es el slug (minúsculas, números y guiones) y debe coincidir con el
nombre del fichero; no puede repetirse. Campos (`Plan`):

- `nombre`: 1 a 80 caracteres.
- `tipo`: slug del tipo de plan (`museo`, `paseo`…), en minúsculas, números, guiones o guiones bajos. Es lo que
  comparan `tipos_excluidos` de las personas.
- `intereses`: al menos uno de los de arriba.
- `zona` y `como_llegar`: texto no vacío; cómo llegar sin coche.
- `trayecto_min`: entero de 0 a 60, desde Sol en transporte público.
- `requiere_coche`: siempre `false`.
- `coste_pp`: euros por persona, ≥ 0.
- `duracion_min`: entero > 0. El plan entero tiene que caber en una franja del horario.
- `horario`: `{ "sabado": [...], "domingo": [...] }` con franjas como las de las personas.
- `temporada`: meses en los que se puede hacer, enteros de 1 a 12, al menos uno y sin repetir. Obligatoria.
- `ambiente`: `interior` o `exterior`.
- `energia`: entero de 1 a 3.
- `plan_tipo` y `en_casa`: booleanos; no pueden ser `true` los dos.
- `url_oficial`: URL `https`, obligatoria si no es plan tipo ni en casa.
- `busqueda_sugerida`: texto no vacío, obligatorio si `plan_tipo` es `true`.
- `revisado_el`: fecha real `YYYY-MM-DD` del día en que se comprobaron los datos. Obligatoria.

Reglas de contenido:

- Solo datos verificados contra la fuente oficial. Los candidatos de `docs/catalog-candidates.md` están sin
  verificar y no se copian tal cual.
- Precios y horarios son orientativos: se apuntan como estaban el día de `revisado_el`.
- Las descripciones son propias; no copies textos de otras webs.

Los datos inventados de `src/motor/fixtures.ts` son solo para tests y no van a `content/`.
