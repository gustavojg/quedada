import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const leer = (f: string) => readFileSync(resolve(f), 'utf8');
const README = { en: 'README.md', es: 'README.es.md' } as const;
/** Formas típicas de una clave o contraseña pegada en un fichero. */
const SECRETOS = [/\bsk-[A-Za-z0-9_-]{8,}/, /\bAKIA[0-9A-Z]{12,}/, /-----BEGIN/, /password\s*=/i];

describe('README bilingüe', () => {
  it.each(Object.entries(README))('%s existe, arranca con `pnpm local` y declara MIT', (_, f) => {
    expect(existsSync(resolve(f)), f).toBe(true);
    const t = leer(f);
    expect(t).toContain('corepack enable && pnpm install && pnpm local');
    expect(t).toContain('http://127.0.0.1:3000');
    expect(t).toContain('MIT');
    expect(t).toContain('.env.example');
  });

  it('cada uno enlaza con el otro idioma desde la primera línea', () => {
    expect(leer(README.en).split('\n')[0]).toBe('English · [Español](README.es.md)');
    expect(leer(README.es).split('\n')[0]).toBe('[English](README.md) · Español');
  });

  it.each(Object.entries(README))('%s documenta pnpm test:visual con Docker, la imagen y --update-snapshots', (_, f) => {
    const t = leer(f);
    expect(t).toContain('pnpm test:visual');
    expect(t).toContain('Docker');
    expect(t).toContain('mcr.microsoft.com/playwright:v1.65.1-noble');
    expect(t).toContain('--update-snapshots');
    expect(t).toContain('gus');
  });

  it('package.json declara `local` (build y start en un solo comando)', () => {
    const pkg = JSON.parse(leer('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts.local).toBe('pnpm build && pnpm start');
  });

  it.each([README.es, README.en, '.env.example'])('%s no trae nada con forma de secreto', (f) => {
    const t = leer(f);
    for (const re of SECRETOS) expect(t, `${f}: ${re}`).not.toMatch(re);
  });

  it('.env.example no da valor a ninguna variable de secreto', () => {
    for (const linea of leer('.env.example').split('\n')) {
      const m = /^\s*([A-Z0-9_]+)\s*=(.*)$/.exec(linea);
      if (!m) continue;
      if (/SECRET|TOKEN|PASSWORD|PASS\b|API_KEY|PRIVATE/.test(m[1]!)) expect(m[2]!.trim(), m[1]).toBe('');
    }
  });
});
