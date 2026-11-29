import { Interes, type LineaRoja, type Plan } from './esquemas.js';

/** Utilidades puras sobre el catálogo ya cargado; no leen disco. */

/** Tipos de plan presentes en el catálogo, únicos y ordenados. */
export function tiposDelCatalogo(planes: Plan[]): string[] {
  return [...new Set(planes.map((p) => p.tipo))].sort();
}

/** Intereses presentes en el catálogo, únicos y en el orden del enum `Interes`. */
export function interesesDelCatalogo(planes: Plan[]): Interes[] {
  const usados = new Set(planes.flatMap((p) => p.intereses));
  return Interes.options.filter((i) => usados.has(i));
}

/** Mensajes para cada tipo de `tipos_excluidos` que no esté en `tiposValidos`; vacío si todo es válido. */
export function validarTiposExcluidos(lineas: LineaRoja[], tiposValidos: string[]): string[] {
  const validos = new Set(tiposValidos);
  const errores: string[] = [];
  for (const l of lineas) {
    if (l.tipo !== 'tipos_excluidos') continue;
    for (const t of l.tipos) if (!validos.has(t)) errores.push(`tipos_excluidos: «${t}» no es un tipo del catálogo`);
  }
  return errores;
}
