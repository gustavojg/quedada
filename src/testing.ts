import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, type Deps } from './app.js';
import { openDb } from './db.js';
import { crearLogger } from './log.js';

/**
 * App lista para tests con app.request(): BD en memoria, reloj fijo e IP fija.
 * Por defecto WEB_DIR es un directorio temporal vacío; pasa `webDir` para probar contra web/out.
 * `config` se mezcla con los valores por defecto (`llmProvider: 'scripted'`, `turnoPausaMs: 0`…).
 * Las líneas del logger quedan en `lineas` (salvo que se pase otro `log`).
 */
export function testApp(over: Partial<Omit<Deps, 'config'>> & { webDir?: string; config?: Partial<Deps['config']> } = {}) {
  const webDir = over.webDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
  const { config, ...resto } = over;
  const lineas: string[] = [];
  const deps: Deps = {
    db: openDb(':memory:'),
    now: () => new Date('2026-01-01T10:00:00Z'),
    clientIp: () => '203.0.113.1',
    commit: 'abc1234',
    log: crearLogger((l) => lineas.push(l)),
    ...resto,
    config: {
      webDir,
      baseUrl: 'http://127.0.0.1:3000',
      llmProvider: 'scripted',
      maxRondas: 6,
      turnoPausaMs: 0,
      turnoTimeoutMs: 5000,
      mesaAprueba: true,
      ...config,
    },
  };
  return { app: createApp(deps), deps, webDir, lineas };
}
