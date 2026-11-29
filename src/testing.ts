import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp, type Deps } from './app.js';
import { openDb } from './db.js';
import type { Mail } from './mailer.js';

/**
 * App lista para tests con app.request(): BD en memoria, mailer que guarda en `sent`, reloj fijo e IP fija.
 * Por defecto WEB_DIR es un directorio temporal vacío; pasa `webDir` para probar contra web/out.
 * `config` se mezcla con los valores por defecto (`llmProvider: 'scripted'`).
 */
export function testApp(over: Partial<Omit<Deps, 'config'>> & { webDir?: string; config?: Partial<Deps['config']> } = {}) {
  const sent: Mail[] = [];
  const webDir = over.webDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
  const { config, ...resto } = over;
  const deps: Deps = {
    db: openDb(':memory:'),
    mailer: { send: async (m) => void sent.push(m) },
    now: () => new Date('2026-01-01T10:00:00Z'),
    clientIp: () => '203.0.113.1',
    commit: 'abc1234',
    ...resto,
    config: { webDir, baseUrl: 'http://127.0.0.1:3000', llmProvider: 'scripted', ...config },
  };
  return { app: createApp(deps), deps, sent, webDir };
}
