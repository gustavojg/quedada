import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

/**
 * Build: exportación estática a web/out, que sirve Hono (src/web.ts): un proceso, un puerto. `pnpm build`
 * precomprime después el export (.br/.gz, scripts/precompress.ts) y `pnpm test:build` comprueba el
 * presupuesto de bundle (perf-budget.json).
 * - productionBrowserSourceMaps: .map junto a cada chunk para depurar y para ver qué pesa en cada chunk
 *   (los .map solo los pide quien depura; no cuentan en el presupuesto ni se precomprimen).
 * - Navegadores objetivo: `browserslist` de web/package.json (Baseline «Widely available»), sin
 *   transpilado legacy. Next 16 emite igualmente su chunk de polyfills con noModule, que los navegadores
 *   con módulos ES no descargan.
 * - images.unoptimized: el export estático no tiene optimizador de imágenes en ejecución.
 * Dev (`pnpm dev` en la raíz): next dev en :3000 con recarga en caliente; /api y /health van al servidor
 * Hono en :3001 (`tsx watch`).
 *
 * Astryx: sin plugin de StyleX ni babel.config. Los componentes de @astryxdesign/core vienen precompilados
 * en astryx.css (ruta «Plain CSS» de `npx astryx docs styling-overview`), que importa src/app/globals.css.
 *
 * experimental.agentUpgrade: false (en build y en dev): desactiva el aviso de actualización para agentes de
 * Next 16.4.x, que detecta un agente por CLAUDECODE/AI_AGENT..., consulta los avisos de seguridad a npm y
 * aborta `next build` con SecurityFatalError (intermitente: el reintento pasa). La persona decide cuándo se
 * actualiza Next; al subir de versión, revisa que la clave siga existiendo. Ver STACK.md, «Build».
 */
const experimental: NextConfig['experimental'] = { agentUpgrade: false };

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    const api = process.env.API_URL ?? 'http://127.0.0.1:3001';
    return {
      experimental,
      async rewrites() {
        return [
          { source: '/api/:path*', destination: `${api}/api/:path*` },
          { source: '/health', destination: `${api}/health` },
        ];
      },
    };
  }
  return {
    output: 'export',
    trailingSlash: true,
    images: { unoptimized: true },
    productionBrowserSourceMaps: true,
    experimental,
  };
}
