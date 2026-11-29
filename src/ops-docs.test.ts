import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = resolve(import.meta.dirname, '..');
const leer = (ruta: string): string => readFileSync(resolve(raiz, ruta), 'utf8');

function variablesDeEnvExample(): string[] {
  return leer('.env.example')
    .split('\n')
    .map((l) => /^#?\s*([A-Z][A-Z0-9_]*)=/.exec(l)?.[1])
    .filter((n): n is string => Boolean(n));
}

function variablesDeLaTabla(): string[] {
  const lineas = leer('docs/OPERACION.md').split('\n');
  const inicio = lineas.findIndex((l) => l.trim() === '## Variables y secretos');
  const nombres: string[] = [];
  for (const l of lineas.slice(inicio + 1)) {
    if (l.startsWith('## ')) break;
    const m = /^\|\s*`([A-Z][A-Z0-9_]*)`\s*\|/.exec(l);
    if (m?.[1]) nombres.push(m[1]);
  }
  return nombres;
}

describe('docs/OPERACION.md: variables y secretos', () => {
  it('toda variable de .env.example está en la tabla de Variables y secretos', () => {
    const tabla = variablesDeLaTabla();
    const faltan = variablesDeEnvExample().filter((v) => !tabla.includes(v));
    expect(faltan).toEqual([]);
  });

  it('la tabla documenta LLM_PROVIDER', () => {
    expect(variablesDeLaTabla()).toContain('LLM_PROVIDER');
  });
});
