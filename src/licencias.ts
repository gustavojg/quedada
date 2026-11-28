/**
 * Test de licencias (PRD §3.5, ARCHITECTURE §8): interpreta `pnpm licenses list --prod --json`
 * (objeto licencia → paquetes[]) y devuelve las dependencias de producción fuera de la lista blanca.
 * Puro: sin procesos ni ficheros (los lanza `scripts/licencias.ts`).
 */

export const LISTA_BLANCA = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD', 'MIT-0']);

/** OFL-1.1 solo para fuentes (ADR 0007). */
const esFuente = (paquete: string) => /font/i.test(paquete);

export interface Excepcion {
  paquete: RegExp;
  licencia: string;
  motivo: string;
}

/**
 * Excepciones revisadas a mano: paquete y licencia exactos. Cualquier otra combinación sigue fallando.
 * Ambas son transitivas de `next` (paquete `web`) y estaban ya antes del spike.
 */
export const EXCEPCIONES: Excepcion[] = [
  {
    paquete: /^@img\/sharp-libvips-[a-z0-9-]+$/,
    licencia: 'LGPL-3.0-or-later',
    motivo: 'binario nativo de libvips que sharp (optimización de imágenes de next) enlaza dinámicamente, sin modificar',
  },
  {
    paquete: /^caniuse-lite$/,
    licencia: 'CC-BY-4.0',
    motivo: 'datos de compatibilidad de navegadores (browserslist), atribución en su propio paquete',
  },
];

export interface Violacion {
  paquete: string;
  licencia: string;
}

/** Expresión SPDX → ¿aceptable? OR: alguna alternativa vale; AND: todas. WITH y lo desconocido no valen. */
function spdxAceptable(expr: string, ok: (id: string) => boolean): boolean {
  const tokens = expr.match(/\(|\)|[^\s()]+/g) ?? [];
  let i = 0;
  const atomo = (): boolean => {
    const t = tokens[i++];
    if (t === '(') {
      const v = or();
      if (tokens[i++] !== ')') throw new Error('paréntesis');
      return v;
    }
    if (!t || t === ')' || t === 'AND' || t === 'OR' || t === 'WITH') throw new Error('token');
    if (tokens[i] === 'WITH') {
      i += 2;
      return false;
    }
    return ok(t);
  };
  const and = (): boolean => {
    let v = atomo();
    while (tokens[i] === 'AND') {
      i++;
      v = atomo() && v;
    }
    return v;
  };
  const or = (): boolean => {
    let v = and();
    while (tokens[i] === 'OR') {
      i++;
      v = and() || v;
    }
    return v;
  };
  try {
    const v = or();
    return i === tokens.length && v;
  } catch {
    return false;
  }
}

export function evaluarLicencias(salida: unknown, excepciones: Excepcion[] = EXCEPCIONES): Violacion[] {
  if (!salida || typeof salida !== 'object' || Array.isArray(salida)) throw new Error('salida de pnpm licenses inesperada');
  if ('error' in salida) throw new Error('pnpm licenses devolvió un error');
  const violaciones: Violacion[] = [];
  for (const [grupo, paquetes] of Object.entries(salida)) {
    if (!Array.isArray(paquetes)) throw new Error(`salida de pnpm licenses inesperada en «${grupo}»`);
    for (const p of paquetes as { name?: unknown; versions?: unknown; license?: unknown }[]) {
      const nombre = typeof p?.name === 'string' ? p.name : '(sin nombre)';
      const licencia = (typeof p?.license === 'string' && p.license.trim()) || grupo.trim() || 'Unknown';
      const ok = (id: string) => LISTA_BLANCA.has(id) || (id === 'OFL-1.1' && esFuente(nombre));
      const exento = excepciones.some((e) => e.paquete.test(nombre) && e.licencia === licencia);
      if (licencia !== 'Unknown' && (spdxAceptable(licencia, ok) || exento)) continue;
      const versiones = Array.isArray(p?.versions) ? p.versions.join(', ') : '';
      violaciones.push({ paquete: versiones ? `${nombre}@${versiones}` : nombre, licencia });
    }
  }
  return violaciones;
}
