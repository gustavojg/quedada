/**
 * Datos del sitio compartidos por la web y el servidor. Módulo PURO: sin React, sin Next, sin imports de
 * Node ni del navegador. El servidor lo importa por ruta relativa (`../web/src/lib/site.js`) y lo comprueba
 * el tsconfig de la raíz; si importa otro módulo de lib, con extensión `.js`.
 */
export const APP_NAME = 'quedada';

/** Titular y promesa de la portada (docs/DESIGN.md, «Portada»). */
export const TITULAR = 'Vuestros agentes discuten el plan. Vosotros solo decís «me vale».';
export const PROMESA =
  'Tres personajes negocian el sábado en Madrid por vosotros: qué, cuándo, dónde, cuánto y cómo llegar sin coche. Sin cuentas y sin que nadie haga de organizador.';

/** Rutas públicas que se exportan como página y van al sitemap (con barra final: trailingSlash). */
export const PAGES: readonly string[] = ['/', '/historial/'];

export function sitemapXml(baseUrl: string, pages: readonly string[] = PAGES): string {
  const urls = pages.map((p) => `  <url><loc>${baseUrl}${p}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function robotsTxt(baseUrl: string): string {
  return `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`;
}
