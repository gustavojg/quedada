import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it, vi } from 'vitest';
import type { Fetch } from '../lib/api';
import { textoWhatsapp } from '../lib/api';
import { leerEnlaces } from '../lib/aprobacion';
import { BotonesAccion, copiarWhatsapp, VistaBotonesAccion } from './BotonesAccion';
import { copiarEnlace, EnlacesAprobacion, generarYGuardar, VistaEnlaces } from './EnlacesAprobacion';
import { EstadoAprobacion, mensajeVoto, resumenVotos, VistaEstadoAprobacion, type ParticipanteAprobacion } from './EstadoAprobacion';
import { FormMotivos, procesarEnvio } from './FormMotivos';

const html = async (el: ReactElement) => new Response((await prerender(el)).prelude).text();

/** Elementos del árbol que devuelve una vista sin estado (no expande componentes). */
function nodos(n: ReactNode, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(n)) for (const x of n) nodos(x, out);
  else if (isValidElement(n)) {
    out.push(n);
    nodos((n.props as { children?: ReactNode }).children, out);
  }
  return out;
}
const textoDe = (n: ReactNode): string =>
  Array.isArray(n) ? n.map(textoDe).join('') : isValidElement(n) ? textoDe((n.props as { children?: ReactNode }).children) : typeof n === 'string' || typeof n === 'number' ? String(n) : '';

function almacen(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const participantes: ParticipanteAprobacion[] = [
  { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', orden: 0, temporales: [] },
  { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos', orden: 1, temporales: [{ tipo: 'coste_max', euros: 14 }] },
  { agente_id: 'dani', nombre: 'Dani', avatar: 'dani', orden: 2, temporales: [] },
];
const base = {
  participantes,
  votos: { lucia: 'si', marcos: 'no' } as Record<string, 'si' | 'no'>,
  reaperturas: 0,
  puedeVotarEnMesa: true,
  abierto: null,
  enVuelo: null,
  errores: {},
  onVotar: () => {},
  onAlternar: () => {},
};
/** Trozo de HTML de la tarjeta de un agente (su <li>). */
const tarjeta = (h: string, nombre: string) => [...h.matchAll(/<li class="sf-aprobacion__voto"[\s\S]*?<\/li>/g)].map((m) => m[0]).find((li) => li.includes(`>${nombre}<`)) ?? '';

describe('EstadoAprobacion', () => {
  it('(a) estado por agente en texto con icono y el resumen en una región viva', async () => {
    const h = await html(<VistaEstadoAprobacion {...base} />);
    expect(tarjeta(h, 'Lucía')).toContain('Ha aprobado');
    expect(tarjeta(h, 'Marcos')).toContain('Ha rechazado');
    expect(tarjeta(h, 'Dani')).toContain('Falta su voto');
    for (const n of ['Lucía', 'Marcos', 'Dani']) expect(tarjeta(h, n)).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(h).toMatch(/<p[^>]*role="status"[^>]*aria-live="polite"[^>]*>Ha aprobado Lucía · Ha rechazado Marcos · Falta Dani<\/p>/);
    expect(h).toContain('Cada agente vota con lo que decida su dueño.');
    expect(h).toContain('Reaperturas: 0 de 2');
    expect(h).not.toContain('style=');
  });

  it('resumenVotos', () => {
    expect(resumenVotos(participantes, { lucia: 'si', dani: 'si' })).toBe('Han aprobado Lucía y Dani · Falta Marcos');
    expect(resumenVotos(participantes, {})).toBe('Faltan Lucía, Marcos y Dani');
    expect(resumenVotos(participantes, { lucia: 'si', marcos: 'si', dani: 'si' })).toBe('Han aprobado Lucía, Marcos y Dani');
  });

  it('(b) las temporales se ven en la tarjeta de su agente', async () => {
    const h = await html(<VistaEstadoAprobacion {...base} />);
    expect(tarjeta(h, 'Marcos')).toContain('Hoy: máx. 14 €');
    expect(tarjeta(h, 'Lucía')).not.toContain('Hoy:');
  });

  it('(c) sin voto en la mesa no hay botones de voto', async () => {
    const h = await html(<VistaEstadoAprobacion {...base} puedeVotarEnMesa={false} />);
    expect(h).not.toMatch(/<button/);
  });

  it('solo el agente que falta lleva «Me vale» y «No me vale», de 44 px', async () => {
    const h = await html(<VistaEstadoAprobacion {...base} />);
    expect(tarjeta(h, 'Lucía')).not.toContain('<button');
    expect(tarjeta(h, 'Dani')).toMatch(/<button[^>]*sf-boton[^>]*>(?:(?!<\/button>)[\s\S])*Me vale<\/button>/);
    expect(tarjeta(h, 'Dani')).toMatch(/<button[^>]*aria-expanded="false"[^>]*>No me vale<\/button>/);
  });

  it('(d) con 2 reaperturas «No me vale» está desactivado y descrito por el límite', async () => {
    const h = await html(<VistaEstadoAprobacion {...base} reaperturas={2} />);
    const no = /<button[^>]*>No me vale<\/button>/.exec(h)?.[0] ?? '';
    expect(no).toContain('disabled=""');
    const desc = /aria-describedby="([^"]+)"/.exec(no)?.[1];
    expect(h).toMatch(new RegExp(`id="${desc}"[^>]*>Ya se ha renegociado dos veces: solo queda decir si te vale.<`));
  });

  it('(e) «Me vale» llama a onVotar(agente, si); «No me vale» abre el formulario, que solo vota con motivo', async () => {
    const onVotar = vi.fn();
    const onAlternar = vi.fn();
    const arbol = nodos(VistaEstadoAprobacion({ ...base, onVotar, onAlternar, abierto: 'dani' }));
    const botones = arbol.filter((e) => e.type === 'button');
    (botones.find((b) => textoDe(b).trim() === 'Me vale')!.props as { onClick: () => void }).onClick();
    expect(onVotar).toHaveBeenCalledWith('dani', 'si');
    (botones.find((b) => textoDe(b).trim() === 'No me vale')!.props as { onClick: () => void }).onClick();
    expect(onAlternar).toHaveBeenCalledWith('dani');
    // Sin motivo, FormMotivos no llega a llamar (procesarEnvio no deja); con «Es muy caro», sí.
    expect(procesarEnvio([], '').ok).toBe(false);
    const form = arbol.find((e) => e.type === FormMotivos)!;
    expect(onVotar).toHaveBeenCalledTimes(1);
    (form.props as { onEnviar: (m: string[], c: string | null) => void }).onEnviar(['muy_caro'], null);
    expect(onVotar).toHaveBeenLastCalledWith('dani', 'no', ['muy_caro']);
    const h = await html(<VistaEstadoAprobacion {...base} abierto="dani" />);
    expect(h).toContain('¿Por qué no le vale a Dani?');
    expect(h).not.toContain('Comentario (opcional)');
  });

  it('un voto en vuelo pone aria-busy y desactiva sus botones; los errores salen en role=alert', async () => {
    const h = await html(<VistaEstadoAprobacion {...base} enVuelo="dani" errores={{ dani: 'Ya ha votado esta versión del plan.' }} />);
    const d = tarjeta(h, 'Dani');
    expect(d).toContain('aria-busy="true"');
    expect(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Me vale<\/button>/.exec(d)?.[0]).toContain('disabled=""');
    expect(d).toMatch(/role="alert"[^>]*>Ya ha votado esta versión del plan.</);
  });

  it('mensajeVoto traduce cada resultado', () => {
    expect(mensajeVoto({ tipo: 'ok' })).toBeNull();
    expect(mensajeVoto({ tipo: 'ya_voto' })).toBe('Ya ha votado esta versión del plan.');
    expect(mensajeVoto({ tipo: 'sin_reaperturas' })).toBe('Ya se ha renegociado dos veces: solo queda decir si te vale.');
    expect(mensajeVoto({ tipo: 'no_vale' })).toBe('Ya no se puede votar este plan: la mesa ha cambiado.');
    expect(mensajeVoto(new Error('red'))).toBe('No hemos podido enviar el voto. Prueba otra vez.');
  });

  it('el envoltorio con estado se pinta igual de entrada', async () => {
    const h = await html(<EstadoAprobacion participantes={participantes} votos={{}} reaperturas={1} puedeVotarEnMesa onVotar={async () => ({ tipo: 'ok' })} />);
    expect(h.match(/Falta su voto/g)).toHaveLength(3);
    expect(h).toContain('Reaperturas: 1 de 2');
  });
});

describe('EnlacesAprobacion', () => {
  const enlaces = [
    { agente_id: 'lucia', nombre: 'Lucía', url: 'http://localhost:3000/aprobar/q1#t=tokLUCIA_1' },
    { agente_id: 'marcos', nombre: 'Marcos', url: 'http://localhost:3000/aprobar/q1#t=tokMARCOS-2' },
  ];

  it('(f) genera y guarda en sessionStorage; al volver a montar se recuperan; «Copiar enlace» copia la URL exacta', async () => {
    const storage = almacen();
    const llamadas: string[] = [];
    const f: Fetch = async (url, init) => {
      llamadas.push(`${init?.method ?? 'GET'} ${url}`);
      return new Response(JSON.stringify({ enlaces }), { status: 200 });
    };
    const generados = await generarYGuardar('q1', storage, f);
    expect(llamadas).toEqual(['POST /api/quedadas/q1/enlaces']);
    expect(generados).toEqual(enlaces);
    // «Desmontar y montar»: lo que lee el componente al montar es lo guardado.
    expect(leerEnlaces(storage, 'q1')).toEqual(enlaces);

    const writeText = vi.fn(async () => {});
    expect(await copiarEnlace(enlaces[1]!, { writeText })).toBe(true);
    expect(writeText).toHaveBeenCalledWith('http://localhost:3000/aprobar/q1#t=tokMARCOS-2');
    expect(await copiarEnlace(enlaces[1]!, { writeText: async () => Promise.reject(new Error('no')) })).toBe(false);
    expect(await copiarEnlace(enlaces[1]!, undefined)).toBe(false);
  });

  it('la URL no se pinta en ningún atributo ni texto, salvo el input de respaldo', async () => {
    const vista = (extra = {}) => html(<VistaEnlaces enlaces={enlaces} generando={false} error={null} copiado={null} fallo={null} onGenerar={() => {}} onCopiar={() => {}} {...extra} />);
    const h = await vista();
    expect(h).not.toContain('tokLUCIA_1');
    expect(h).not.toContain('tokMARCOS-2');
    expect(h).not.toContain('#t=');
    expect(h.match(/<li[^>]*>/g)).toHaveLength(2);
    expect(h.match(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Copiar enlace<\/button>/g)).toHaveLength(2);
    expect(h).toMatch(/Generar enlaces/);
    expect(h).toContain('invalida los anteriores');
    const copiado = await vista({ copiado: 'lucia' });
    expect(copiado).toContain('Enlace copiado');
    const fallo = await vista({ fallo: 'marcos' });
    expect(fallo).toContain('No hemos podido copiar. Selecciona el enlace y cópialo.');
    expect(fallo).toMatch(/<input[^>]*readOnly=""[^>]*value="http:\/\/localhost:3000\/aprobar\/q1#t=tokMARCOS-2"|<input[^>]*value="http:\/\/localhost:3000\/aprobar\/q1#t=tokMARCOS-2"[^>]*readOnly=""/);
    expect(fallo).not.toContain('tokLUCIA_1');
  });

  it('«Copiar enlace» llama a onCopiar con su enlace y «Generar enlaces» a onGenerar', () => {
    const onCopiar = vi.fn();
    const onGenerar = vi.fn();
    const arbol = nodos(VistaEnlaces({ enlaces, generando: false, error: null, copiado: null, fallo: null, onGenerar, onCopiar }));
    const botones = arbol.filter((e) => e.type === 'button');
    (botones.find((b) => textoDe(b).includes('Generar enlaces'))!.props as { onClick: () => void }).onClick();
    expect(onGenerar).toHaveBeenCalledOnce();
    (botones.filter((b) => textoDe(b).includes('Copiar enlace'))[1]!.props as { onClick: () => void }).onClick();
    expect(onCopiar).toHaveBeenCalledWith(enlaces[1]);
  });

  it('solo se muestra con la quedada esperando aprobaciones', async () => {
    expect(await html(<EnlacesAprobacion id="q1" version={1} estado="aprobada" />)).toBe('');
    expect(await html(<EnlacesAprobacion id="q1" version={1} estado="negociando" />)).toBe('');
    expect(await html(<EnlacesAprobacion id="q1" version={1} estado="esperando_aprobaciones" />)).toContain('Generar enlaces');
  });
});

describe('BotonesAccion', () => {
  it('(g) no pinta nada si la quedada no está aprobada', async () => {
    expect(await html(<BotonesAccion id="q1" estado="esperando_aprobaciones" />)).toBe('');
    const h = await html(<BotonesAccion id="q1" estado="aprobada" />);
    expect(h).toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Copiar para WhatsApp<\/button>/);
    expect(h).toMatch(/<a[^>]*href="\/api\/quedadas\/q1\/plan.ics"[^>]*download=""[^>]*>(?:(?!<\/a>)[\s\S])*Añadir al calendario<\/a>|<a[^>]*download=""[^>]*href="\/api\/quedadas\/q1\/plan.ics"/);
  });

  it('(g) «Copiar para WhatsApp» pide /texto y copia ese texto', async () => {
    const urls: string[] = [];
    const f: Fetch = async (url) => {
      urls.push(url);
      return new Response('Quedada: Matadero\nSábado 28', { status: 200 });
    };
    const writeText = vi.fn(async () => {});
    const r = await copiarWhatsapp('q1', (id) => textoWhatsapp(id, f), { writeText });
    expect(urls).toEqual(['/api/quedadas/q1/texto']);
    expect(writeText).toHaveBeenCalledWith('Quedada: Matadero\nSábado 28');
    expect(r).toEqual({ tipo: 'copiado' });
    const h = await html(<VistaBotonesAccion id="q1" resultado={r} enCurso={false} onCopiar={() => {}} />);
    expect(h).toContain('Copiado, pégalo en el grupo');
  });

  it('(h) si el portapapeles rechaza, aparece el área de respaldo con el texto y una alerta', async () => {
    const r = await copiarWhatsapp('q1', async () => 'Quedada: Matadero', { writeText: async () => Promise.reject(new Error('denegado')) });
    expect(r).toEqual({ tipo: 'fallo', texto: 'Quedada: Matadero' });
    const h = await html(<VistaBotonesAccion id="q1" resultado={r} enCurso={false} onCopiar={() => {}} />);
    expect(h).toMatch(/role="alert"/);
    expect(h).toMatch(/<textarea[^>]*readOnly=""[^>]*>Quedada: Matadero<\/textarea>/);
    const sinTexto = await copiarWhatsapp('q1', async () => Promise.reject(new Error('red')), { writeText: async () => {} });
    expect(sinTexto).toEqual({ tipo: 'fallo', texto: null });
    const h2 = await html(<VistaBotonesAccion id="q1" resultado={sinTexto} enCurso={false} onCopiar={() => {}} />);
    expect(h2).toMatch(/role="alert"/);
    expect(h2).not.toContain('<textarea');
  });
});
