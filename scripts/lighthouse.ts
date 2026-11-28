import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { formatRow, parseScores, skipNotice, TABLE_HEADER, type FormFactor } from './lighthouse-lib.js';

/**
 * `pnpm lighthouse` (tras `pnpm build`): mide la portada con Lighthouse en móvil y desktop contra
 * `pnpm start` y imprime una fila por perfil (fecha, comando, categorías 0-100). Es INFORMATIVO: depende de
 * la máquina, la red y el contenedor, así que sale siempre con código 0. Si no hay Chrome/Chromium o la
 * medición falla, lo avisa por stderr. Las cifras se copian a mano al README del producto («Registro de
 * Lighthouse»); no hay umbrales ni tests sobre ellas.
 *
 * Chrome: CHROME_PATH si está definida; si no, el Chromium de Playwright (`pnpm exec playwright install
 * chromium`, o /ms-playwright en el contenedor sf-agent). No se ejecuta en `pnpm test`.
 */
const root = path.resolve(import.meta.dirname, '..');
const PORT = Number(process.env.LIGHTHOUSE_PORT ?? 3200);
const URL = `http://127.0.0.1:${PORT}/`;
const COMMAND = 'pnpm lighthouse';

function warn(message: string): never {
  console.error(message);
  process.exit(0);
}

async function chromePath(): Promise<string | null> {
  const env = process.env.CHROME_PATH;
  if (env) return fs.existsSync(env) ? env : null;
  try {
    const { chromium } = await import('@playwright/test');
    const p = chromium.executablePath();
    return p && fs.existsSync(p) ? p : null;
  } catch {
    return null;
  }
}

async function waitHealth(server: ChildProcess, timeoutMs = 30_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (server.exitCode !== null) throw new Error(`pnpm start terminó con código ${server.exitCode}`);
    try {
      if ((await fetch(`${URL}health`)).ok) return;
    } catch {
      // aún arrancando
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`pnpm start no responde en ${URL}health tras ${timeoutMs / 1000} s`);
}

function measure(formFactor: FormFactor, chrome: string): unknown {
  const args = [
    'exec',
    'lighthouse',
    URL,
    '--output=json',
    '--output-path=stdout',
    '--quiet',
    '--only-categories=performance,accessibility,best-practices,seo',
    '--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage',
    ...(formFactor === 'desktop' ? ['--preset=desktop'] : []),
  ];
  const r = spawnSync('pnpm', args, { cwd: root, env: { ...process.env, CHROME_PATH: chrome }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`lighthouse (${formFactor}) salió con ${r.status}: ${(r.stderr ?? '').trim().split('\n').slice(-3).join(' ')}`);
  return JSON.parse(r.stdout);
}

if (!fs.existsSync(path.join(root, 'web', 'out', 'index.html'))) warn(skipNotice('fallo', 'falta web/out: ejecuta `pnpm build` antes').message);
const chrome = await chromePath();
if (!chrome) warn(skipNotice('sin-chrome').message);

const server = spawn('pnpm', ['start'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: 'data/lighthouse', NODE_ENV: 'production' },
  stdio: 'ignore',
  detached: true,
});
const stop = () => {
  try {
    if (server.pid) process.kill(-server.pid, 'SIGTERM');
  } catch {
    // ya terminado
  }
};
process.on('exit', stop);

try {
  await waitHealth(server);
  const rows: string[] = [];
  for (const ff of ['mobile', 'desktop'] as const) {
    const scores = parseScores(measure(ff, chrome as string));
    if (!scores) throw new Error(`informe de Lighthouse (${ff}) sin las cuatro puntuaciones`);
    rows.push(formatRow({ date: new Date(), command: COMMAND, formFactor: ff, url: URL, scores }));
  }
  console.log([TABLE_HEADER, ...rows].join('\n'));
} catch (e) {
  console.error(skipNotice('fallo', e instanceof Error ? e.message : String(e)).message);
} finally {
  stop();
}
process.exit(0);
