import { describe, expect, it } from 'vitest';
import { generarEnlaces, leerAprobacion, listarQuedadas, textoWhatsapp, votarEnMesa, votarPorEnlace, type Fetch } from './api.js';

/** fetch simulado: guarda cada llamada y responde con lo que diga `responder`. */
function falso(responder: (url: string, init?: RequestInit) => Response) {
  const llamadas: { url: string; init?: RequestInit }[] = [];
  const f: Fetch = async (url, init) => {
    llamadas.push({ url, init });
    return responder(url, init);
  };
  return { f, llamadas };
}
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } });
const cabecera = (init: RequestInit | undefined, nombre: string) => new Headers(init?.headers).get(nombre);

const DATOS = {
  id: 'q1',
  estado: 'esperando_aprobaciones',
  version_plan: 1,
  reaperturas: 0,
  puede_rechazar: true,
  plan: null,
  participante: { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos' },
  ya_voto: false,
};

describe('leerAprobacion', () => {
  it('manda el token en Authorization: Bearer y nunca en la URL ni en el cuerpo', async () => {
    const { f, llamadas } = falso(() => json(DATOS));
    const r = await leerAprobacion('q1', 'abc', f);
    expect(r).toEqual({ tipo: 'ok', datos: DATOS });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]!.url).toBe('/api/aprobar/q1');
    expect(cabecera(llamadas[0]!.init, 'authorization')).toBe('Bearer abc');
    expect(llamadas[0]!.url).not.toContain('abc');
    expect(llamadas[0]!.init?.body).toBeUndefined();
  });

  it('401 da `invalido`', async () => {
    const { f } = falso(() => json({ error: 'Enlace no válido' }, 401));
    expect(await leerAprobacion('q1', 'abc', f)).toEqual({ tipo: 'invalido' });
  });

  it('500 lanza', async () => {
    const { f } = falso(() => json({}, 500));
    await expect(leerAprobacion('q1', 'abc', f)).rejects.toThrow();
  });
});

describe('votarPorEnlace', () => {
  const voto = { decision: 'no' as const, motivos: ['muy_caro'], comentario: 'Con 10 € llego.' };

  it('200 da `ok`; el token va en la cabecera y el cuerpo solo lleva el voto', async () => {
    const { f, llamadas } = falso(() => json({ estado: 'negociando', reabre: true }));
    expect(await votarPorEnlace('q1', 'abc', voto, f)).toEqual({ tipo: 'ok' });
    const { url, init } = llamadas[0]!;
    expect(url).toBe('/api/aprobar/q1/voto');
    expect(init?.method).toBe('POST');
    expect(cabecera(init, 'authorization')).toBe('Bearer abc');
    expect(JSON.parse(String(init?.body))).toEqual(voto);
    expect(url + String(init?.body)).not.toContain('abc');
  });

  it('distingue 409 ya votado, 409 sin reaperturas, otro 409, 401 y 422', async () => {
    const con = (r: Response) => votarPorEnlace('q1', 'abc', voto, falso(() => r).f);
    expect(await con(json({ error: 'ya votó esta versión del plan' }, 409))).toEqual({ tipo: 'ya_voto' });
    expect(await con(json({ error: 'no quedan reaperturas' }, 409))).toEqual({ tipo: 'sin_reaperturas' });
    expect(await con(json({ error: 'la quedada no está esperando aprobaciones' }, 409))).toEqual({ tipo: 'no_vale' });
    expect(await con(json({ error: 'Enlace no válido' }, 401))).toEqual({ tipo: 'no_vale' });
    const errores = [{ campo: 'motivos', motivo: 'marca al menos un motivo' }];
    expect(await con(json(errores, 422))).toEqual({ tipo: 'errores', errores });
  });

  it('500 lanza', async () => {
    await expect(votarPorEnlace('q1', 'abc', voto, falso(() => json({}, 500)).f)).rejects.toThrow();
  });
});

describe('enlaces, voto en la mesa y texto', () => {
  it('generarEnlaces hace POST /enlaces y devuelve la lista', async () => {
    const enlaces = [{ agente_id: 'marcos', nombre: 'Marcos', url: 'http://localhost:3000/aprobar/q1#t=xyz' }];
    const { f, llamadas } = falso(() => json({ enlaces }));
    expect(await generarEnlaces('q1', f)).toEqual(enlaces);
    expect(llamadas[0]).toMatchObject({ url: '/api/quedadas/q1/enlaces', init: { method: 'POST' } });
  });

  it('votarEnMesa hace POST /votos con agente y decisión, sin token', async () => {
    const { f, llamadas } = falso(() => json({ estado: 'esperando_aprobaciones', reabre: false }));
    expect(await votarEnMesa('q1', 'lucia', 'si', undefined, f)).toEqual({ tipo: 'ok' });
    const { url, init } = llamadas[0]!;
    expect(url).toBe('/api/quedadas/q1/votos');
    expect(JSON.parse(String(init?.body))).toEqual({ agente_id: 'lucia', decision: 'si' });
    expect(cabecera(init, 'authorization')).toBeNull();
    const otro = falso(() => json({ estado: 'negociando', reabre: true }));
    await votarEnMesa('q1', 'marcos', 'no', ['lejos'], otro.f);
    expect(JSON.parse(String(otro.llamadas[0]!.init?.body))).toEqual({ agente_id: 'marcos', decision: 'no', motivos: ['lejos'] });
  });

  it('votarEnMesa distingue los 409', async () => {
    const con = (r: Response) => votarEnMesa('q1', 'lucia', 'si', undefined, falso(() => r).f);
    expect(await con(json({ error: 'ya votó esta versión del plan' }, 409))).toEqual({ tipo: 'ya_voto' });
    expect(await con(json({ error: 'no quedan reaperturas' }, 409))).toEqual({ tipo: 'sin_reaperturas' });
    expect(await con(json({ error: 'x' }, 403))).toEqual({ tipo: 'no_vale' });
  });

  it('textoWhatsapp hace GET /texto y devuelve el texto', async () => {
    const { f, llamadas } = falso(() => new Response('Plan: Prado', { status: 200 }));
    expect(await textoWhatsapp('q1', f)).toBe('Plan: Prado');
    expect(llamadas[0]!.url).toBe('/api/quedadas/q1/texto');
  });
});

describe('listarQuedadas', () => {
  const FILA = {
    id: 'q1',
    sabado: '2026-11-28',
    estado: 'aprobada',
    motivo_cierre: 'acuerdo',
    rapida: true,
    creada_el: '2026-11-27T19:00:00.000Z',
    max_rondas: 6,
    rondas: 3,
    participantes: [{ agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '#A86F00', orden: 0 }],
    plan: { nombre: 'Prado', dia: 'sabado', fecha: '2026-11-28', hora_inicio: '18:00', coste_pp: 0, zona: 'Centro', motivo: 'acuerdo' },
  };

  it('hace GET /api/quedadas y devuelve las filas', async () => {
    const { f, llamadas } = falso(() => json([FILA]));
    expect(await listarQuedadas(f)).toEqual([FILA]);
    expect(llamadas[0]!.url).toBe('/api/quedadas');
    expect(llamadas[0]!.init?.method ?? 'GET').toBe('GET');
  });

  it('lista vacía da []', async () => {
    expect(await listarQuedadas(falso(() => json([])).f)).toEqual([]);
  });

  it('si la respuesta no es 200, lanza', async () => {
    await expect(listarQuedadas(falso(() => json({ error: 'x' }, 500)).f)).rejects.toThrow();
  });
});
