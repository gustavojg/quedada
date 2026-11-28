import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { robotsTxt, sitemapXml } from '../web/src/lib/site.js';
import { precompress } from './precompress.js';

/**
 * Hook tras `next build` (lo llama `pnpm build`): escribe en WEB_DIR lo que el export de Next no genera
 * a partir de datos del sitio. Hoy sitemap.xml y robots.txt con BASE_URL; añade aquí otros derivados
 * antes de la precompresión (.br/.gz de scripts/precompress.ts), que va siempre la última.
 */
const { webDir, baseUrl } = loadConfig();
if (!fs.existsSync(path.join(webDir, 'index.html'))) throw new Error(`postbuild: falta ${webDir}/index.html`);
fs.writeFileSync(path.join(webDir, 'sitemap.xml'), sitemapXml(baseUrl));
fs.writeFileSync(path.join(webDir, 'robots.txt'), robotsTxt(baseUrl));
console.log(`postbuild: sitemap.xml y robots.txt en ${webDir} (${baseUrl})`);
// Lo último, para que también se compriman sitemap.xml y robots.txt si pasan de 1 KB.
const written = precompress(webDir);
console.log(`postbuild: precompress escribió ${written.length} ficheros .br/.gz`);
