/** Candidata a la votación final: puntuaciones de cada participante, si tiene algún veto y su coste. */
export type Candidata = { id: string; puntuaciones: number[]; vetada: boolean; coste_pp: number };

export type Ganadora = { id: string; minima: number; texto: string };

const minima = (c: Candidata) => (c.puntuaciones.length ? Math.min(...c.puntuaciones) : 0);
const suma = (c: Candidata) => c.puntuaciones.reduce((s, p) => s + p, 0);

/**
 * Votación (ARCHITECTURE §4.1 paso 8): descarta las vetadas y gana la mayor puntuación mínima; desempate por
 * mayor suma, menor coste y menor id (lexicográfico). Sin ninguna sin veto devuelve null: la votación sobre
 * todas las opciones válidas la orquesta el moderador. Pura.
 */
export function votar(candidatas: Candidata[]): Ganadora | null {
  const vivas = candidatas.filter((c) => !c.vetada);
  if (vivas.length === 0) return null;
  const orden = [...vivas].sort(
    (x, y) =>
      minima(y) - minima(x) || suma(y) - suma(x) || x.coste_pp - y.coste_pp || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0),
  );
  const g = orden[0]!;
  const m = minima(g);
  return { id: g.id, minima: m, texto: `es el que menos disgusta al que más disgusta: puntuación mínima ${m}/10` };
}
