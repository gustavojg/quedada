import { describe, expect, it } from 'vitest';
import { cargarPersonas } from '../contenido/cargar.js';
import { construirCard } from './card.js';

const BASE_URL = 'http://127.0.0.1:3000';
const PROHIBIDAS = ['preferencias', 'lineas_rojas', 'presupuesto', 'presupuesto_max', 'franjas', 'intereses', 'terquedad', 'muletillas', 'color'];

function claves(v: unknown, acc: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => claves(x, acc));
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      acc.push(k);
      claves(x, acc);
    }
  return acc;
}

describe('construirCard', () => {
  const personas = cargarPersonas();

  for (const p of personas) {
    it(`card de ${p.id}: campos v1.x y sin datos personales`, () => {
      const card = construirCard(p, BASE_URL);
      expect(card.name).toBe(p.personalidad.nombre);
      expect(card.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(card.supportedInterfaces[0]).toMatchObject({
        url: `${BASE_URL}/agents/${p.id}/a2a`,
        protocolBinding: 'JSONRPC',
        protocolVersion: '1.0',
      });
      expect(card.capabilities).toEqual({ streaming: false, pushNotifications: false });
      expect(card.skills.map((s) => s.id)).toEqual(['negociar-quedada']);
      expect(card.securitySchemes.bearer.httpAuthSecurityScheme.scheme).toBe('Bearer');
      expect(card.securityRequirements).toEqual([{ schemes: { bearer: {} } }]);

      const json = JSON.stringify(card);
      for (const k of claves(JSON.parse(json))) expect(PROHIBIDAS).not.toContain(k);
      for (const m of p.personalidad.muletillas) expect(json).not.toContain(m);
      expect(json).not.toContain(p.personalidad.color);
      expect(json).not.toMatch(new RegExp(`[^0-9.]${p.preferencias.presupuesto_max}(?![0-9.])`));
      for (const i of p.preferencias.intereses) expect(json).not.toContain(i);
    });
  }

  it('la description depende del tono y es distinta entre tonos', () => {
    const descripciones = personas.map((p) => construirCard(p, BASE_URL).description);
    expect(new Set(descripciones).size).toBe(personas.length);
    const otraLucia = { ...personas[0]!, id: 'otra', personalidad: { ...personas[0]!.personalidad, nombre: 'Otra' } };
    expect(construirCard(otraLucia, BASE_URL).description).toBe(construirCard(personas[0]!, BASE_URL).description);
  });

  it('respeta un prefijo en la URL base sin barras dobles', () => {
    const card = construirCard(personas[0]!, 'http://h:1/ext/');
    expect(card.supportedInterfaces[0]!.url).toBe(`http://h:1/ext/agents/${personas[0]!.id}/a2a`);
  });
});
