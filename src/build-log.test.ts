import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BUILD_LOG, buildEnv, findBuildFatal, runBuild } from './build-log.js';

const NORMAL = `▲ Next.js 16.4.4 (Turbopack)
  Creating an optimized production build ...
✓ Compiled successfully in 1972ms
  Generating static pages using 4 workers (0/3) ...
✓ Generating static pages using 4 workers (3/3) in 430ms
○  (Static)  prerendered as static content`;

describe('findBuildFatal', () => {
  it('devuelve la línea del SecurityFatalError', () => {
    const log = `${NORMAL}\n\n> Build error occurred\nError [SecurityFatalError]: Your version of Next.js is affected by a known security vulnerability.\n`;
    expect(findBuildFatal(log)).toBe('Error [SecurityFatalError]: Your version of Next.js is affected by a known security vulnerability.');
  });

  it('detecta también la variante UpgradeNudgeError del mismo nudge', () => {
    expect(findBuildFatal('Error [UpgradeNudgeError]: Next.js 16.5.0 is available.')).toContain('UpgradeNudgeError');
  });

  it('un log normal de next build devuelve null', () => {
    expect(findBuildFatal(NORMAL)).toBeNull();
  });

  it('el aviso que deja continuar el build no es fatal', () => {
    const warn = '⚠ Your version of Next.js is affected by a known security vulnerability. This command is continuing after the upgrade reminder.';
    expect(findBuildFatal(`${NORMAL}\n${warn}`)).toBeNull();
  });

  it('un log vacío devuelve null', () => {
    expect(findBuildFatal('')).toBeNull();
  });

  it('el log del build va en web/.next-build.log', () => {
    expect(BUILD_LOG).toBe('web/.next-build.log');
  });
});

describe('runBuild', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-log-'));
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
  const node = (code: string) => ({ cmd: process.execPath, args: ['-e', code], env: { ...process.env }, quiet: true });

  it('sale con 1 y deja el log si el hijo imprime SecurityFatalError aunque devuelva 0', async () => {
    const logPath = path.join(dir, 'fatal.log');
    const code = await runBuild({ ...node("console.log('SecurityFatalError: x')"), logPath });
    expect(code).toBe(1);
    expect(fs.readFileSync(logPath, 'utf8')).toContain('SecurityFatalError: x');
  });

  it('devuelve 0 con un hijo que imprime ok, y guarda stdout y stderr', async () => {
    const logPath = path.join(dir, 'ok.log');
    expect(await runBuild({ ...node("console.log('ok'); console.error('aviso')"), logPath })).toBe(0);
    const log = fs.readFileSync(logPath, 'utf8');
    expect(log).toContain('ok');
    expect(log).toContain('aviso');
  });

  it('propaga el código del hijo', async () => {
    expect(await runBuild({ ...node('process.exit(3)'), logPath: path.join(dir, 'exit.log') })).toBe(3);
  });

  it('crea el directorio del log si no existe', async () => {
    const logPath = path.join(dir, 'nuevo', 'b.log');
    await runBuild({ ...node("console.log('ok')"), logPath });
    expect(fs.existsSync(logPath)).toBe(true);
  });
});

describe('buildEnv', () => {
  it('quita las variables con las que Next detecta un agente y desactiva la telemetría', () => {
    const env = buildEnv({ PATH: '/bin', CLAUDECODE: '1', AI_AGENT: 'claude-code', CODEX_SANDBOX: 'x', CURSOR_AGENT: '1', HOME: '/h' });
    expect(env).toEqual({ PATH: '/bin', HOME: '/h', NEXT_TELEMETRY_DISABLED: '1' });
  });

  it('no muta el entorno de entrada', () => {
    const base = { CLAUDECODE: '1' };
    buildEnv(base);
    expect(base).toEqual({ CLAUDECODE: '1' });
  });
});
