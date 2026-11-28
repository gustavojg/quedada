/**
 * Lógica pura de `pnpm lighthouse` (scripts/lighthouse.ts): leer el informe y darle forma de fila. La
 * medición es informativa (depende de la máquina, la red y el contenedor): nunca bloquea y no hay umbrales.
 */

export const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'] as const;
export type Category = (typeof CATEGORIES)[number];
export type Scores = Record<Category, number>;
export type FormFactor = 'mobile' | 'desktop';

const FORM_FACTOR_LABEL: Record<FormFactor, string> = { mobile: 'móvil', desktop: 'desktop' };

/** Cabecera de la tabla que imprime el script (y que se copia al README del producto). */
export const TABLE_HEADER = [
  '| Fecha | Comando | Perfil | URL | Rendimiento | Accesibilidad | Buenas prácticas | SEO |',
  '|---|---|---|---|---:|---:|---:|---:|',
].join('\n');

/**
 * Puntuaciones 0-100 de un resultado de Lighthouse: el de la API de Node (`{ lhr }`) o el lhr suelto
 * (JSON del CLI). Null si falta alguna categoría o su puntuación (p. ej. la medición falló).
 */
export function parseScores(result: unknown): Scores | null {
  if (!result || typeof result !== 'object') return null;
  const lhr = 'lhr' in result ? (result as { lhr: unknown }).lhr : result;
  const categories = (lhr as { categories?: Record<string, { score?: unknown }> } | null)?.categories;
  if (!categories || typeof categories !== 'object') return null;
  const out = {} as Scores;
  for (const c of CATEGORIES) {
    const score = categories[c]?.score;
    if (typeof score !== 'number' || !Number.isFinite(score)) return null;
    out[c] = Math.min(100, Math.max(0, Math.round(score * 100)));
  }
  return out;
}

export interface Row {
  date: Date;
  command: string;
  formFactor: FormFactor;
  url: string;
  scores: Scores;
}

/** Fila Markdown: fecha ISO, comando, perfil, URL y las cuatro categorías. */
export function formatRow(r: Row): string {
  return `| ${r.date.toISOString()} | \`${r.command}\` | ${FORM_FACTOR_LABEL[r.formFactor]} | ${r.url} | ${CATEGORIES.map((c) => r.scores[c]).join(' | ')} |`;
}

export type SkipReason = 'sin-chrome' | 'fallo';

/** Aviso cuando no se puede medir. Siempre código 0: Lighthouse no bloquea nunca. */
export function skipNotice(reason: SkipReason, detail = ''): { code: 0; message: string } {
  const why =
    reason === 'sin-chrome'
      ? 'no encuentro Chrome/Chromium (define CHROME_PATH o instala el de Playwright: pnpm exec playwright install chromium)'
      : 'la medición ha fallado';
  return { code: 0, message: `lighthouse: ${why}; es informativo, no bloquea${detail ? `. ${detail}` : ''}` };
}
