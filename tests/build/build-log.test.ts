import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILD_LOG, findBuildFatal, runBuild } from '../../src/build-log.js';

/** Log del build resuelto respecto al producto (este fichero vive en tests/build/), no respecto al cwd. */
const buildLogFile = (): string => path.resolve(import.meta.dirname, '..', '..', BUILD_LOG);

/**
 * `pnpm test:build`: el log del último `pnpm build` (scripts/build.ts) no trae errores fatales de Next, como el
 * SecurityFatalError de su aviso de actualización para agentes (ver src/build-log.ts y brain/operations.md).
 */
describe('log del build (web/.next-build.log)', () => {
  const file = buildLogFile();

  it('existe y no trae SecurityFatalError ni otro error fatal', () => {
    expect(fs.existsSync(file), `falta ${BUILD_LOG}: ejecuta \`pnpm build\` antes`).toBe(true);
    const fatal = findBuildFatal(fs.readFileSync(file, 'utf8'));
    expect(fatal, `${BUILD_LOG} trae un error fatal: ${fatal}`).toBeNull();
  });
});

/** No depende del log de un build previo: lanza runBuild sobre un tmpdir. */
describe('runBuild con comando inexistente', () => {
  it('resuelve 1 sin rechazar y reescribe el log con el error de spawn', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-log-'));
    const logPath = path.join(dir, 'web', '.next-build.log');
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    fs.writeFileSync(logPath, 'viejo');
    try {
      const code = await runBuild({ cmd: 'comando-que-no-existe-sf', args: [], env: { ...process.env }, logPath, quiet: true });
      expect(code).toBe(1);
      const log = fs.readFileSync(logPath, 'utf8');
      expect(log).not.toContain('viejo');
      expect(log).toMatch(/ENOENT|comando-que-no-existe-sf/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('la ruta del log del build se resuelve respecto a import.meta.dirname', () => {
    const product = path.resolve(import.meta.dirname, '..', '..');
    expect(buildLogFile()).toBe(path.resolve(import.meta.dirname, '..', '..', BUILD_LOG));
    expect(buildLogFile()).toBe(path.join(product, 'web', '.next-build.log'));
  });
});
