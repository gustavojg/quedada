/**
 * Umbral de aceptación (ARCHITECTURE §4.1 paso 5): `max(3, 9 − (r − 1) · (6 − t) / 2)` con ronda r ≥ 1 y
 * terquedad t en 1..5. Decrece con la ronda y más despacio con terquedad alta. Puro.
 */
export function umbral(r: number, t: number): number {
  return Math.max(3, 9 - ((r - 1) * (6 - t)) / 2);
}
