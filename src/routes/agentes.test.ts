import { describe, expect, it } from 'vitest';
import { testApp } from '../testing.js';

describe('GET /api/agentes', () => {
  it('lista las 4 personas sembradas con nombre, avatar, color, tono y origen', async () => {
    const { app } = testApp();
    const res = await app.request('/api/agentes');
    expect(res.status).toBe(200);
    const { agentes } = (await res.json()) as { agentes: Record<string, unknown>[] };
    expect(agentes.map((a) => a.id).sort()).toEqual(['ana', 'dani', 'lucia', 'marcos']);
    const lucia = agentes.find((a) => a.id === 'lucia')!;
    expect(lucia).toEqual({ id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '#A86F00', tono: 'entusiasta', origen: 'ejemplo' });
    for (const a of agentes) expect(Object.keys(a).sort()).toEqual(['avatar', 'color', 'id', 'nombre', 'origen', 'tono']);
  });

  it('no expone preferencias, líneas rojas ni tokens', async () => {
    const { app } = testApp();
    const texto = await (await app.request('/api/agentes')).text();
    for (const s of ['preferencias', 'lineas_rojas', 'presupuesto', 'token', 'muletillas', 'terquedad']) expect(texto).not.toContain(s);
  });
});
