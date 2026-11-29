import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig: commit servido', () => {
  it('lee SF_COMMIT', () => {
    expect(loadConfig({ SF_COMMIT: 'abc1234' }).commit).toBe('abc1234');
  });

  it('da null si SF_COMMIT no está', () => {
    expect(loadConfig({}).commit).toBeNull();
  });

  it('da null si SF_COMMIT está vacía', () => {
    expect(loadConfig({ SF_COMMIT: '' }).commit).toBeNull();
  });
});

describe('loadConfig: LLM_PROVIDER', () => {
  it('por defecto scripted', () => {
    expect(loadConfig({}).llmProvider).toBe('scripted');
  });

  it('lee el valor pedido tal cual (el aviso y la caída a scripted son de crearProveedor)', () => {
    expect(loadConfig({ LLM_PROVIDER: 'ollama' }).llmProvider).toBe('ollama');
  });
});

describe('loadConfig: valores por defecto y BASE_URL (zod 4)', () => {
  it('aplica los defaults con el entorno vacío', () => {
    const c = loadConfig({});
    expect(c).toMatchObject({ host: '127.0.0.1', port: 3000, baseUrl: 'http://127.0.0.1:3000', mail: { transport: 'file' } });
  });

  it('PORT llega como texto y se convierte a número', () => {
    expect(loadConfig({ PORT: '8080' }).port).toBe(8080);
  });

  it('quita las barras finales de BASE_URL', () => {
    expect(loadConfig({ BASE_URL: 'https://ejemplo.test/app//' }).baseUrl).toBe('https://ejemplo.test/app');
  });

  it('rechaza un BASE_URL que no es una URL, nombrando el campo', () => {
    expect(() => loadConfig({ BASE_URL: 'no es una url' })).toThrow(/BASE_URL[\s\S]*Invalid URL/);
  });
});
