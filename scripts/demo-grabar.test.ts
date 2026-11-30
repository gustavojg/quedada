import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { grabarDemo, serializarDemo, RUTA_DEMO } from './demo-grabar.js';

// Cada grabación es una negociación real con 4 agentes.
vi.setConfig({ testTimeout: 30_000 });

describe('pnpm demo:grabar', () => {
  it('es determinista: dos grabaciones dan el mismo JSON', async () => {
    const a = serializarDemo(await grabarDemo());
    const b = serializarDemo(await grabarDemo());
    expect(a).toBe(b);
  });

  it('content/demo/ejemplo.json está al día (byte a byte)', async () => {
    const actual = serializarDemo(await grabarDemo());
    expect(fs.readFileSync(RUTA_DEMO, 'utf8')).toBe(actual);
  });

  it('seq consecutivo desde 1, plan_final del sábado y acaba en cierre', async () => {
    const d = await grabarDemo();
    expect(d.eventos.map((e) => e.seq)).toEqual(d.eventos.map((_, i) => i + 1));
    const plan = d.eventos.find((e) => e.tipo === 'plan_final');
    expect(plan).toBeDefined();
    expect((plan!.payload as { fecha: string }).fecha).toBe('2026-11-28');
    expect(d.eventos.at(-1)!.tipo).toBe('cierre');
    expect(d.eventos.some((e) => e.tipo === 'voto' || e.tipo === 'reapertura')).toBe(false);
  });

  it('4 participantes y rondas dentro del máximo (≤ 6)', async () => {
    const d = await grabarDemo();
    expect(d.participantes).toHaveLength(4);
    expect(d.participantes.map((p) => Object.keys(p).sort())).toEqual(
      d.participantes.map(() => ['agente_id', 'avatar', 'color', 'nombre', 'orden']),
    );
    expect(d.max_rondas).toBeLessThanOrEqual(6);
    expect(Math.max(...d.eventos.map((e) => e.ronda))).toBeLessThanOrEqual(d.max_rondas);
  });

  it('no filtra preferencias, líneas rojas, persona_json, tokens ni hashes', async () => {
    const texto = serializarDemo(await grabarDemo());
    for (const prohibido of ['preferencias', 'lineas_rojas', 'persona_json', 'token', 'hash']) expect(texto).not.toContain(prohibido);
  });
});
