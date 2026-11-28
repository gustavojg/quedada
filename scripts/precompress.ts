import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Precompresión del export (la llama scripts/postbuild.ts): junto a cada fichero de texto escribe `<f>.br`
 * (brotli calidad 11) y `<f>.gz` (gzip nivel 9), que src/web.ts sirve según Accept-Encoding. Se hace en el
 * build y no al vuelo porque la calidad máxima es lenta y así cada petición solo lee un fichero.
 * Quedan fuera los .map (solo los pide quien depura), las imágenes y fuentes (ya comprimidas) y lo que
 * pesa menos de 1 KB, donde la compresión apenas ahorra.
 */
const TEXT = new Set(['.html', '.js', '.css', '.svg', '.json', '.txt', '.xml']);
const MIN_BYTES = 1024;

export function precompress(webDir: string): string[] {
  const written: string[] = [];
  const files = fs.readdirSync(webDir, { recursive: true, encoding: 'utf8' }) as string[];
  for (const rel of files) {
    const file = path.join(webDir, rel);
    if (!TEXT.has(path.extname(file)) || !fs.statSync(file).isFile()) continue;
    const data = fs.readFileSync(file);
    if (data.length < MIN_BYTES) continue;
    const br = zlib.brotliCompressSync(data, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length,
        [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
      },
    });
    const gz = zlib.gzipSync(data, { level: 9 });
    // Si comprimido no ocupa menos, se sirve el original.
    if (br.length < data.length) {
      fs.writeFileSync(`${file}.br`, br);
      written.push(`${file}.br`);
    }
    if (gz.length < data.length) {
      fs.writeFileSync(`${file}.gz`, gz);
      written.push(`${file}.gz`);
    }
  }
  return written;
}
