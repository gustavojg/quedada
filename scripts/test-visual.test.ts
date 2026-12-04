import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../playwright.visual.config.js';
import { argumentosDocker, imagenPlaywright } from './test-visual.js';

const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
  scripts: Record<string, string>;
  devDependencies: Record<string, string>;
};

describe('pnpm test:visual (ADR 0007)', () => {
  it('compone la imagen de Playwright con la versión exacta de @playwright/test', () => {
    expect(imagenPlaywright(pkg)).toBe('mcr.microsoft.com/playwright:v1.65.1-noble');
    expect(imagenPlaywright({ devDependencies: { '@playwright/test': '1.70.0' } })).toBe('mcr.microsoft.com/playwright:v1.70.0-noble');
  });

  it.each(['^1.65.1', '~1.65.1', '1.65', 'latest', '>=1.65.1', undefined])('falla si @playwright/test no es una versión exacta (%s)', (v) => {
    expect(() => imagenPlaywright({ devDependencies: v === undefined ? {} : { '@playwright/test': v } })).toThrow(/exacta/);
  });

  it('docker run --rm con el repo montado y playwright test con la config visual', () => {
    const args = argumentosDocker(pkg, '/ruta/al/repo');
    expect(args.slice(0, 2)).toEqual(['run', '--rm']);
    expect(args).toContain('mcr.microsoft.com/playwright:v1.65.1-noble');
    const v = args.indexOf('-v');
    expect(args[v + 1]).toBe('/ruta/al/repo:/work');
    expect(args[args.indexOf('-w') + 1]).toBe('/work');
    const comando = args.at(-1)!;
    expect(comando).toContain('playwright test -c playwright.visual.config.ts');
    // node_modules del host (otra plataforma) no se mezcla con el del contenedor.
    expect(args).toContain('/work/node_modules');
    // Sin variables de entorno del host: nada de secretos dentro del contenedor.
    expect(args).not.toContain('-e');
    expect(args).not.toContain('--env-file');
    // Chromium necesita memoria compartida, pero no el IPC del host.
    expect(args).not.toContain('--ipc=host');
    expect(args).toContain('--shm-size=1g');
  });

  it('pasa --update-snapshots y rechaza argumentos que no son opciones simples', () => {
    expect(argumentosDocker(pkg, '/r', ['--update-snapshots']).at(-1)).toMatch(/playwright test -c playwright\.visual\.config\.ts --update-snapshots$/);
    expect(() => argumentosDocker(pkg, '/r', ['--grep=x; rm -rf /'])).toThrow(/argumento/);
    expect(() => argumentosDocker(pkg, '/r', ['$(id)'])).toThrow(/argumento/);
  });

  it('package.json declara test:visual con tsx scripts/test-visual.ts', () => {
    expect(pkg.scripts['test:visual']).toBe('tsx scripts/test-visual.ts');
  });
});

describe('playwright.visual.config.ts', () => {
  it('tolerancias, sin reintentos, locale, zona horaria, escala 1 y movimiento reducido', () => {
    expect(config.testDir).toBe('tests/visual');
    expect(config.retries).toBe(0);
    expect(config.expect?.toHaveScreenshot).toMatchObject({ threshold: 0.2, maxDiffPixelRatio: 0.01 });
    expect(config.use).toMatchObject({ locale: 'es-ES', timezoneId: 'Europe/Madrid', deviceScaleFactor: 1, reducedMotion: 'reduce' });
  });

  it('arranca el mismo servidor que el e2e con su propio DATA_DIR', () => {
    const ws = Array.isArray(config.webServer) ? config.webServer[0]! : config.webServer!;
    expect(ws.command).toBe('pnpm start');
    expect(ws.env?.DATA_DIR).toBe('data/visual');
    expect(ws.env?.DATA_DIR).not.toBe('data/e2e');
  });
});
