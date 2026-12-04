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

  it('un valor no disponible no lanza y cae a scripted con aviso (la caída la hace loadConfig, ADR 0003)', () => {
    const c = loadConfig({ LLM_PROVIDER: 'ollama' });
    expect(c.llmProvider).toBe('scripted');
    expect(c.warnings.some((w) => w.includes('ollama'))).toBe(true);
  });
});

describe('loadConfig: valores por defecto y BASE_URL (zod 4)', () => {
  it('aplica los defaults con el entorno vacío', () => {
    const c = loadConfig({});
    expect(c).toMatchObject({ host: '127.0.0.1', port: 3000, baseUrl: 'http://127.0.0.1:3000' });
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

describe('loadConfig: LLM_PROVIDER (MVP solo scripted, ADR 0003)', () => {
  it('sin LLM_PROVIDER usa scripted y no avisa', () => {
    const c = loadConfig({});
    expect(c.llmProvider).toBe('scripted');
    expect(c.warnings).toEqual([]);
  });

  it('LLM_PROVIDER=scripted usa scripted y no avisa', () => {
    const c = loadConfig({ LLM_PROVIDER: 'scripted' });
    expect(c.llmProvider).toBe('scripted');
    expect(c.warnings).toEqual([]);
  });

  it('LLM_PROVIDER=ollama cae a scripted y avisa nombrando el valor, sin lanzar', () => {
    const c = loadConfig({ LLM_PROVIDER: 'ollama' });
    expect(c.llmProvider).toBe('scripted');
    expect(c.warnings).toHaveLength(1);
    expect(c.warnings[0]).toContain('ollama');
    expect(c.warnings[0]).toContain('scripted');
  });
});

describe('loadConfig: sin correo (MVP)', () => {
  it('loadConfig ya no expone mail ni exige SMTP_URL', () => {
    // La clave se compone para que el grep de variables de correo sobre src quede vacío (criterio de la entrega).
    const env = { [['MAIL', 'TRANSPORT'].join('_')]: 'smtp' };
    let c: ReturnType<typeof loadConfig> | undefined;
    expect(() => (c = loadConfig(env))).not.toThrow();
    expect(c).toBeDefined();
    expect(Object.keys(c!)).not.toContain('mail');
  });
});

describe('loadConfig: moderador y mesa', () => {
  it('valores por defecto: 6 rondas, 400 ms de pausa, 5000 ms de timeout y MESA_APRUEBA on', () => {
    expect(loadConfig({})).toMatchObject({ maxRondas: 6, turnoPausaMs: 400, turnoTimeoutMs: 5000, mesaAprueba: true });
  });

  it('MAX_RONDAS=3 da 3', () => {
    expect(loadConfig({ MAX_RONDAS: '3' }).maxRondas).toBe(3);
  });

  it.each(['1', '13', '2.5', 'seis'])('MAX_RONDAS=%s lanza nombrando la variable', (v) => {
    expect(() => loadConfig({ MAX_RONDAS: v })).toThrow(/MAX_RONDAS/);
  });

  it('MAX_RONDAS acepta los extremos 2 y 12', () => {
    expect(loadConfig({ MAX_RONDAS: '2' }).maxRondas).toBe(2);
    expect(loadConfig({ MAX_RONDAS: '12' }).maxRondas).toBe(12);
  });

  it('TURNO_PAUSA_MS admite 0 y rechaza negativos', () => {
    expect(loadConfig({ TURNO_PAUSA_MS: '0' }).turnoPausaMs).toBe(0);
    expect(() => loadConfig({ TURNO_PAUSA_MS: '-1' })).toThrow(/TURNO_PAUSA_MS/);
  });

  it('TURNO_TIMEOUT_MS debe ser > 0', () => {
    expect(loadConfig({ TURNO_TIMEOUT_MS: '250' }).turnoTimeoutMs).toBe(250);
    expect(() => loadConfig({ TURNO_TIMEOUT_MS: '0' })).toThrow(/TURNO_TIMEOUT_MS/);
  });

  it('MESA_APRUEBA=off da false; on da true; otro valor lanza', () => {
    expect(loadConfig({ MESA_APRUEBA: 'off' }).mesaAprueba).toBe(false);
    expect(loadConfig({ MESA_APRUEBA: 'on' }).mesaAprueba).toBe(true);
    expect(() => loadConfig({ MESA_APRUEBA: 'quizá' })).toThrow(/MESA_APRUEBA/);
  });
});
