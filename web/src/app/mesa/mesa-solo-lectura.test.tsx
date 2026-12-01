import type { ReactElement } from 'react';
import { prerender } from 'react-dom/static';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { QuedadaVista } from '../../lib/api';
import { aplicar, estadoInicial, type EstadoMesa, type PlanFinal } from '../../lib/mesa-estado';
import type { EventoMesa } from '../../lib/sse';
import { cargaLista, cargarLogica, esSoloLectura, VistaMesa, type CargaMesa } from './MesaIsla';

const html = async (el: ReactElement) => new Response((await prerender(el)).prelude).text();

const plan = (version: number): PlanFinal => ({
  plan_id: version === 1 ? 'san-miguel' : 'matadero',
  dia: 'sabado',
  fecha: '2026-11-28',
  hora_inicio: '13:00',
  duracion_min: 270,
  coste_pp: version === 1 ? 25 : 14,
  zona: 'Matadero Madrid',
  nombre: version === 1 ? 'Mercado de San Miguel' : 'Matadero, Madrid Río y vermú en Lavapiés',
  como_llegar: 'Metro L3, Legazpi',
  en_casa: false,
  plan_tipo: false,
  revisado_el: '2026-11-20',
  motivo: 'acuerdo',
  propuesta_id: version === 1 ? 'p1' : 'p3',
});
const opcion = (plan_id: string, coste_pp: number) => ({ plan_id, dia: 'sabado', hora_inicio: '13:00', duracion_min: 270, coste_pp, zona: 'Centro' });

const participantes = [
  { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '', orden: 0, local: true, temporales: [] },
  { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos', color: '', orden: 1, local: true, temporales: [] },
];
const quedada = (extra: Partial<QuedadaVista> = {}): QuedadaVista => ({
  id: 'abc',
  sabado: '2026-11-28',
  estado: 'aprobada',
  motivo_cierre: 'acuerdo',
  version_plan: 2,
  reaperturas: 1,
  rapida: true,
  max_rondas: 6,
  plan_final: plan(2),
  puede_votar_en_mesa: true,
  votos: [
    { agente_id: 'lucia', decision: 'si' },
    { agente_id: 'marcos', decision: 'si' },
  ],
  participantes,
  ...extra,
});

/**
 * Lo que reenvía el SSE de una quedada aprobada tras una reapertura, con los payloads reales de
 * src/moderador/negociacion.ts y src/quedadas/aprobacion.ts (`voto`: `{decision}`; `reapertura`:
 * `{reaperturas, motivos}`, con agente_id = quien rechaza).
 */
function eventos(): EventoMesa[] {
  let seq = 0;
  const ev = (tipo: EventoMesa['tipo'], ronda: number, version_plan: number, payload: unknown, agente_id: string | null = null): EventoMesa => ({
    seq: ++seq,
    tipo,
    ronda,
    version_plan,
    agente_id,
    payload,
    creado_el: '2026-11-27T19:00:00Z',
  });
  const agente = (nombre: string, voz: string, pid: string, plan_id: string, coste: number, aceptar?: string) => ({
    nombre,
    voz,
    opcion: opcion(plan_id, coste),
    propuesta_id: pid,
    puntuaciones: [],
    decision: aceptar ? { tipo: 'acepta', propuesta_id: aceptar } : { tipo: 'contraoferta' },
  });
  return [
    ev('moderador', 1, 0, { texto: 'Ronda 1. Cada uno trae su propuesta.' }),
    ev('agente', 1, 0, agente('Lucía', '¡Vermú en San Miguel!', 'p1', 'san-miguel', 25), 'lucia'),
    ev('agente', 1, 0, agente('Marcos', 'Si hay sitio para sentarse, vale.', 'p2', 'juegos', 0, 'p1'), 'marcos'),
    ev('plan_final', 1, 0, plan(1)),
    ev('cierre', 1, 0, { estado: 'esperando_aprobaciones', motivo: 'acuerdo' }),
    ev('voto', 0, 1, { decision: 'si' }, 'lucia'),
    ev('voto', 0, 1, { decision: 'no' }, 'marcos'),
    ev('reapertura', 0, 1, { reaperturas: 1, motivos: ['muy_caro'] }, 'marcos'),
    ev('moderador', 1, 1, { texto: 'Ronda 1. Se reabre la mesa.' }),
    ev('agente', 1, 1, agente('Lucía', 'Pues Matadero, que es gratis.', 'p3', 'matadero', 14), 'lucia'),
    ev('agente', 1, 1, agente('Marcos', 'Eso sí me vale.', 'p4', 'casa', 0, 'p3'), 'marcos'),
    ev('plan_final', 1, 1, plan(2)),
    ev('cierre', 1, 1, { estado: 'esperando_aprobaciones', motivo: 'acuerdo' }),
    ev('voto', 0, 2, { decision: 'si' }, 'lucia'),
    ev('voto', 0, 2, { decision: 'si' }, 'marcos'),
    ev('cierre', 0, 2, { estado: 'aprobada', motivo: 'acuerdo' }),
  ];
}
const VOCES = ['¡Vermú en San Miguel!', 'Si hay sitio para sentarse, vale.', 'Pues Matadero, que es gratis.', 'Eso sí me vale.'];

const reducir = (q: QuedadaVista, evs: EventoMesa[]): EstadoMesa =>
  evs.reduce(aplicar, estadoInicial(q.max_rondas, { votos: q.votos, reaperturas: q.reaperturas }));

const pintar = async (carga: CargaMesa, estado: EstadoMesa | null, soloLectura: boolean) =>
  html(
    <VistaMesa
      carga={carga}
      estado={estado}
      conexion={null}
      soloLectura={soloLectura}
      marcadorAbierto={false}
      onAlternarMarcador={() => {}}
      onReintentar={() => {}}
      onVotar={async () => ({ tipo: 'ok' })}
    />,
  );

/** Lo que pinta un `<button>` (sin etiquetas dentro). */
const botones = (h: string) => [...h.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, '').trim());

afterEach(() => vi.unstubAllGlobals());

describe('la transcripción: /historial/<id>/ es la mesa en solo lectura', () => {
  it('la isla pasa a solo lectura cuando location.pathname empieza por /historial/', () => {
    vi.stubGlobal('location', { pathname: '/historial/abc/' });
    expect(esSoloLectura()).toBe(true);
    vi.stubGlobal('location', { pathname: '/mesa/abc/' });
    expect(esSoloLectura()).toBe(false);
  });

  it('(a) trae todas las burbujas, el rótulo del rechazo con su motivo y el billete', async () => {
    const q = quedada();
    const h = await pintar(cargaLista(q, await cargarLogica()), reducir(q, eventos()), true);
    for (const voz of VOCES) expect(h).toContain(voz);
    expect(h).toContain('Marcos dice «No me vale»: es muy caro.');
    expect(h).toContain('sf-billete');
    expect(h).toContain('Matadero, Madrid Río y vermú en Lavapiés');
    // Cómo votó cada agente, en texto.
    expect(h.match(/Ha aprobado/g)?.length).toBeGreaterThanOrEqual(2);
    // Título de la quedada y «Solo lectura.» en el subtítulo.
    expect(h).toMatch(/<h1[^>]*>(?:(?!<\/h1>)[\s\S])*Matadero, Madrid Río y vermú en Lavapiés/);
    expect(h).toContain('Solo lectura.');
    // Un hilo que no cambia no es una región viva.
    expect(h).not.toContain('role="log"');
  });

  it('(b) sin «Me vale», «No me vale», «Copiar enlace» ni enlaces de aprobación', async () => {
    // Aún esperando votos y con voto en la mesa: en solo lectura no se vota igualmente.
    const q = quedada({ estado: 'esperando_aprobaciones', votos: [] });
    const e = reducir(q, eventos().slice(0, -3));
    const h = await pintar(cargaLista(q, await cargarLogica()), e, true);
    const b = botones(h);
    expect(b).not.toContain('Me vale');
    expect(b).not.toContain('No me vale');
    expect(h).not.toContain('Copiar enlace');
    expect(h).not.toContain('Generar enlaces');
    expect(h).not.toContain('Copiar para WhatsApp');
    expect(h).not.toMatch(/href="[^"]*\/aprobar\//);
    expect(h).toContain('Falta su voto');
  });

  it('(c) lleva el enlace «Historial» sobre el título', async () => {
    const q = quedada();
    const h = await pintar(cargaLista(q, await cargarLogica()), reducir(q, eventos()), true);
    const enlace = /<a[^>]*href="\/historial\/"[^>]*>Historial<\/a>/.exec(h);
    expect(enlace).not.toBeNull();
    expect(h.indexOf(enlace![0])).toBeLessThan(h.search(/<h1/));
  });

  it('(d) cancelada sin hilo: «Esta quedada se canceló antes de empezar.»', async () => {
    const q = quedada({ estado: 'cancelada', motivo_cierre: 'agente_no_responde', plan_final: null, votos: [], reaperturas: 0, version_plan: 0 });
    const h = await pintar(cargaLista(q, await cargarLogica()), reducir(q, []), true);
    expect(h).toContain('Esta quedada se canceló antes de empezar.');
    expect(h).toContain('No hay mensajes ni plan que releer.');
    expect(h).not.toContain('Cada uno trae su propuesta');
  });

  it('(e) si no existe: «No encontramos esta quedada.» y «Volver al Historial»', async () => {
    const h = await pintar({ tipo: 'no-encontrada' }, null, true);
    expect(h).toContain('No encontramos esta quedada.');
    expect(h).toMatch(/<a[^>]*href="\/historial\/"[^>]*>Volver al Historial<\/a>/);
    expect(h).not.toContain('Ir a Inicio');
  });

  it('el subtítulo sale del día y la fecha del plan final, no del sábado de la quedada', async () => {
    const q = quedada({ plan_final: { ...plan(2), dia: 'domingo', fecha: '2026-11-29' } });
    const h = await pintar(cargaLista(q, await cargarLogica()), reducir(q, eventos()), true);
    const sub = /Domingo 29 de noviembre[^<]*Solo lectura\./.exec(h);
    expect(sub).not.toBeNull();
    expect(sub![0]).not.toContain('2026');
    expect(h).not.toContain('Sábado 28 de noviembre');
    expect(h).not.toMatch(/Sábado[^<]*Solo lectura\./);
  });

  it('(f) en /mesa/<id>/ sigue todo igual: botones de voto, enlaces y sin «Solo lectura.»', async () => {
    const q = quedada({ estado: 'esperando_aprobaciones', votos: [] });
    const e = reducir(q, eventos().slice(0, -3));
    const h = await pintar(cargaLista(q, await cargarLogica()), e, false);
    const b = botones(h);
    expect(b).toContain('Me vale');
    expect(b).toContain('No me vale');
    expect(b).toContain('Marcador');
    expect(h).toContain('Generar enlaces');
    expect(h).toContain('role="log"');
    expect(h).not.toContain('Solo lectura.');
    expect(h).not.toMatch(/<a[^>]*href="\/historial\/"[^>]*>Historial<\/a>/);
    expect(h).toMatch(/<h1[^>]*>(?:(?!<\/h1>)[\s\S])*¿Qué hacemos el sábado\?/);
    const falta = await pintar({ tipo: 'no-encontrada' }, null, false);
    expect(falta).toMatch(/<a[^>]*href="\/"[^>]*>Ir a Inicio<\/a>/);
    expect(falta).not.toContain('Volver al Historial');
  });
});
