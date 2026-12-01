/**
 * `pnpm test:visual` (ADR 0007): ejecuta tests/visual/ dentro de la imagen Docker de Playwright de la misma
 * versión que `@playwright/test` (exacta), con el repo montado en /work. Dentro instala dependencias en un
 * volumen anónimo (el node_modules del host es de otra plataforma y no se toca), construye y lanza
 * `playwright test -c playwright.visual.config.ts`. Los argumentos extra (p. ej. `--update-snapshots`) pasan
 * tal cual si son opciones simples. No pasa variables de entorno del host al contenedor.
 *
 *   pnpm test:visual                      # compara con las referencias
 *   pnpm test:visual --update-snapshots   # regenera las referencias (commit aparte que aprueba gus)
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/** `mcr.microsoft.com/playwright:v<x.y.z>-noble`; lanza si @playwright/test no lleva una versión exacta. */
export function imagenPlaywright(pkg: PackageJson): string {
  const v = pkg.devDependencies?.['@playwright/test'] ?? pkg.dependencies?.['@playwright/test'];
  if (typeof v !== 'string' || !/^\d+\.\d+\.\d+$/.test(v)) {
    throw new Error(`@playwright/test necesita una versión exacta (x.y.z) para elegir la imagen; hay «${v ?? 'nada'}»`);
  }
  return `mcr.microsoft.com/playwright:v${v}-noble`;
}

/** Opciones que se pueden pasar a `playwright test` sin abrir la puerta a otra orden de shell. */
const ARG_SEGURO = /^--?[a-zA-Z][\w-]*(=[\w./:@-]+)?$|^[\w./-]+$/;

/** Argumentos de `docker` para correr las pruebas visuales con el repo de `repo` montado en /work. */
export function argumentosDocker(pkg: PackageJson, repo: string, extra: readonly string[] = []): string[] {
  for (const a of extra) if (!ARG_SEGURO.test(a)) throw new Error(`argumento no admitido para playwright test: «${a}»`);
  const comando = [
    'corepack enable',
    'pnpm install --frozen-lockfile',
    'pnpm build',
    ['pnpm exec playwright test -c playwright.visual.config.ts', ...extra].join(' '),
  ].join(' && ');
  return [
    'run',
    '--rm',
    // Chromium necesita memoria compartida; basta con ampliarla, sin compartir el IPC del host.
    '--shm-size=1g',
    '-v',
    `${repo}:/work`,
    // Volúmenes anónimos: el contenedor instala sus dependencias sin pisar las del host.
    '-v',
    '/work/node_modules',
    '-v',
    '/work/web/node_modules',
    '-w',
    '/work',
    imagenPlaywright(pkg),
    'bash',
    '-c',
    comando,
  ];
}

function main() {
  const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const pkg = JSON.parse(readFileSync(resolve(repo, 'package.json'), 'utf8')) as PackageJson;
  const r = spawnSync('docker', argumentosDocker(pkg, repo, process.argv.slice(2)), { stdio: 'inherit' });
  if (r.error) {
    console.error(`test:visual: no se ha podido lanzar docker (${r.error.message}). Hace falta Docker instalado y en marcha.`);
    process.exit(1);
  }
  process.exit(r.status ?? 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
