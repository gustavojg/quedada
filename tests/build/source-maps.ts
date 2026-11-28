import fs from 'node:fs';
import path from 'node:path';

/**
 * Helpers de los tests de build que leen los `.map` de los chunks de web/out/_next/static
 * (`productionBrowserSourceMaps`). Los usan islas.test.ts y astryx-cliente.test.ts.
 */

/** Directiva 'use client' al principio del fichero (tras comentarios), como en web/src/setup.test.ts. */
export const isClient = (src: string) => /^\s*(?:(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*['"]use client['"]/.test(src);

/**
 * `sources` del `.map` de un chunk JS (también con `sections`), o null si el chunk no tiene
 * sourceMappingURL, es un data: URL o el `.map` no existe.
 */
export function mapSources(abs: string): string[] | null {
  const code = fs.readFileSync(abs, 'utf8');
  const url = [...code.matchAll(/sourceMappingURL=([^\s*]+)/g)].pop()?.[1];
  if (!url || url.startsWith('data:')) return null;
  const file = path.join(path.dirname(abs), decodeURIComponent(url));
  if (!fs.existsSync(file)) return null;
  const map = JSON.parse(fs.readFileSync(file, 'utf8')) as { sources?: string[]; sections?: { map?: { sources?: string[] } }[] };
  return map.sources ?? (map.sections ?? []).flatMap((s) => s.map?.sources ?? []);
}
