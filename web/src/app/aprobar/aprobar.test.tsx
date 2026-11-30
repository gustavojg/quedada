import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it, vi } from 'vitest';
import { APP_NAME, NAV } from '../../config';
import * as api from '../../lib/api';
import type { DatosAprobacion, Fetch, QuedadaVista } from '../../lib/api';
import type { PlanFinal } from '../../lib/mesa-estado';
import { Frame } from '../../ui/Frame';
import { FormMotivos } from '../../ui/FormMotivos';
import { cargarVista, enviarVoto, idDeRutaAprobar, leerFragmento, VistaAprobar, type ApiAprobar, type Vista } from './AprobarIsla';

// vitest corre desde web/.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const html = async (el: ReactNode) => new Response((await prerender(el as ReactElement)).prelude).text();

const plan: PlanFinal = {
  plan_id: 'matadero',
  dia: 'sabado',
  fecha: '2026-11-28',
  hora_inicio: '13:00',
  duracion_min: 270,
  coste_pp: 14,
  zona: 'Matadero Madrid, Paseo de la Chopera 14',
  nombre: 'Matadero, Madrid Río y vermú en Lavapiés',
  como_llegar: 'Metro línea 3 de Lavapiés a Legazpi',
  en_casa: false,
  plan_tipo: false,
  revisado_el: '2026-11-20',
  motivo: 'acuerdo',
  propuesta_id: 'p1',
};
const datos = (extra: Partial<DatosAprobacion> = {}): DatosAprobacion => ({
  id: 'q1',
  estado: 'esperando_aprobaciones',
  version_plan: 1,
  reaperturas: 0,
  puede_rechazar: true,
  plan,
  participante: { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos' },
  ya_voto: false,
  ...extra,
});
const quedada: Pick<QuedadaVista, 'votos' | 'participantes'> = {
  votos: [
    { agente_id: 'lucia', decision: 'si' },
    { agente_id: 'dani', decision: 'si' },
  ],
  participantes: [
    { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '', orden: 0, local: true, temporales: [] },
    { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos', color: '', orden: 1, local: true, temporales: [] },
    { agente_id: 'dani', nombre: 'Dani', avatar: 'dani', color: '', orden: 2, local: true, temporales: [] },
  ],
};

/** fetch simulado con registro de llamadas (y de un orden compartido con history). */
function entorno(responder: (url: string, init?: RequestInit) => Response, hash = '#t=abc_DEF-1') {
  const orden: string[] = [];
  const llamadas: { url: string; init?: RequestInit }[] = [];
  const location = { pathname: '/aprobar/q1/', search: '', hash };
  const history = {
    replaceState: vi.fn((_d: unknown, _u: string, url: string) => {
      orden.push(`replaceState ${url}`);
      location.hash = '';
    }),
  };
  const f: Fetch = async (url, init) => {
    orden.push(`fetch ${url}`);
    llamadas.push({ url, init });
    return responder(url, init);
  };
  const apiFalsa: ApiAprobar = {
    leerAprobacion: (id, t) => api.leerAprobacion(id, t, f),
    votarPorEnlace: (id, t, v) => api.votarPorEnlace(id, t, v, f),
    leerQuedada: (id) => api.leerQuedada(id, f),
  };
  return { location, history, f, apiFalsa, orden, llamadas };
}
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { 'content-type': 'application/json' } });
const responder = (d: DatosAprobacion, q: unknown = quedada) => (url: string) => (url.startsWith('/api/aprobar/') ? json(d) : json(q));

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
const boton = (arbol: ReactElement[], texto: string) => arbol.find((e) => e.type === 'button' && textoDe(e).trim() === texto);

const ui = async () => {
  const [{ TarjetaPlanFinal }, { AvatarPersona }] = await Promise.all([import('../../ui/Billete'), import('../../ui/Hilo')]);
  return { TarjetaPlanFinal, AvatarPersona, FormMotivos };
};
const vista = async (v: Vista, extra: Partial<Parameters<typeof VistaAprobar>[0]> = {}) =>
  html(<VistaAprobar vista={v} ui={await ui()} onMeVale={() => {}} onAlternarNo={() => {}} onEnviarNo={() => {}} {...extra} />);
const SIN_BOTONES = (h: string) => {
  expect(h).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Me vale/);
  expect(h).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*No me vale/);
};
const INVALIDO = 'Este enlace no vale: está caducado o mal copiado. Pide uno nuevo a quien organiza.';

describe('ruta y fragmento', () => {
  it('idDeRutaAprobar lee /aprobar/<id>/', () => {
    expect(idDeRutaAprobar('/aprobar/abc_-1/')).toBe('abc_-1');
    expect(idDeRutaAprobar('/aprobar/abc')).toBe('abc');
    expect(idDeRutaAprobar('/aprobar/')).toBeNull();
    expect(idDeRutaAprobar('/aprobar/a/b/')).toBeNull();
    expect(idDeRutaAprobar('/mesa/abc/')).toBeNull();
  });

  it('(a) borra el hash con replaceState antes del primer fetch y el token solo va en Authorization', async () => {
    const e = entorno(responder(datos()));
    const { id, token } = leerFragmento(e.location, e.history);
    expect(e.location.hash).toBe('');
    expect(e.history.replaceState).toHaveBeenCalledWith(null, '', '/aprobar/q1/');
    expect(e.orden).toEqual(['replaceState /aprobar/q1/']);
    await cargarVista(id, token, e.apiFalsa);
    expect(e.orden[0]).toBe('replaceState /aprobar/q1/');
    expect(e.orden[1]).toBe('fetch /api/aprobar/q1');
    expect(new Headers(e.llamadas[0]!.init?.headers).get('authorization')).toBe('Bearer abc_DEF-1');
    for (const l of e.llamadas) expect(l.url).not.toContain('abc_DEF-1');
  });

  it('conserva la query al borrar el hash', () => {
    const e = entorno(responder(datos()));
    e.location.search = '?x=1';
    leerFragmento(e.location, e.history);
    expect(e.history.replaceState).toHaveBeenCalledWith(null, '', '/aprobar/q1/?x=1');
  });

  it('un hash con otra forma no da token (y también se borra)', () => {
    for (const hash of ['#t=', '#t=a b', '#x=abc', `#t=${'a'.repeat(257)}`]) {
      const e = entorno(() => json({}), hash);
      expect(leerFragmento(e.location, e.history).token).toBeNull();
      expect(e.location.hash).toBe('');
    }
  });
});

describe('estados de /aprobar/<id>', () => {
  it('(b) 401: billete roto con el texto literal, sin botones ni datos del plan', async () => {
    const e = entorno(() => json({ error: 'Enlace no válido' }, 401));
    const v = await cargarVista('q1', 'abc', e.apiFalsa);
    expect(v).toEqual({ tipo: 'invalido' });
    const h = await vista(v);
    expect(h).toContain(INVALIDO);
    expect(h).toContain('sf-billete--roto');
    SIN_BOTONES(h);
    expect(h).not.toContain(plan.nombre);
    expect(h).not.toContain('Marcos');
  });

  it('(c) sin hash: lo mismo y fetch no se llama', async () => {
    const e = entorno(() => json(datos()), '');
    const { id, token } = leerFragmento(e.location, e.history);
    expect(e.history.replaceState).not.toHaveBeenCalled();
    const v = await cargarVista(id, token, e.apiFalsa);
    expect(e.llamadas).toHaveLength(0);
    expect(await vista(v)).toContain(INVALIDO);
  });

  it('(d) negociando: «Se está renegociando…»', async () => {
    const e = entorno(responder(datos({ estado: 'negociando', plan: null })));
    const v = await cargarVista('q1', 'abc', e.apiFalsa);
    expect(v.tipo).toBe('renegociando');
    const h = await vista(v);
    expect(h).toContain('Se está renegociando. Vuelve a abrir este enlace en un rato.');
    expect(h).toMatch(/<h1[^>]*>Votas por Marcos<\/h1>/);
    SIN_BOTONES(h);
  });

  it('(e) ya_voto: «Ya votaste esta versión del plan.» sin botones', async () => {
    const e = entorno(responder(datos({ ya_voto: true })));
    const v = await cargarVista('q1', 'abc', e.apiFalsa);
    const h = await vista(v);
    expect(h).toContain('Ya votaste esta versión del plan.');
    expect(h).toContain(plan.nombre);
    SIN_BOTONES(h);
  });

  it('(f) puede_rechazar=false: «No me vale» desactivado y descrito por el texto del límite', async () => {
    const e = entorno(responder(datos({ puede_rechazar: false, reaperturas: 2 })));
    const h = await vista(await cargarVista('q1', 'abc', e.apiFalsa));
    const no = /<button[^>]*>No me vale<\/button>/.exec(h)?.[0] ?? '';
    expect(no).toContain('disabled=""');
    const desc = /aria-describedby="([^"]+)"/.exec(no)?.[1];
    expect(h).toMatch(new RegExp(`id="${desc}"[^>]*>Ya se ha renegociado dos veces: solo queda decir si te vale.<`));
    expect(h).toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Me vale<\/button>/);
  });

  it('cargando: «Votas por…» y billete en esqueleto', async () => {
    const h = await vista({ tipo: 'cargando' });
    expect(h).toMatch(/<h1[^>]*>Votas por…<\/h1>/);
    expect(h).toContain('sf-esqueleto');
    expect(h).toContain('aria-busy="true"');
    SIN_BOTONES(h);
  });

  it('error de red al leer: aviso con reintento', async () => {
    const e = entorno(() => json({}, 500));
    const v = await cargarVista('q1', 'abc', e.apiFalsa);
    expect(v.tipo).toBe('error');
    const h = await vista(v);
    expect(h).toContain('role="alert"');
    expect(h).toMatch(/<button[^>]*>Reintentar<\/button>/);
  });
});

describe('(g) caso feliz', () => {
  it('«Votas por Marcos», la frase de los demás, el billete y los dos botones de 56 px', async () => {
    const e = entorno(responder(datos()));
    const v = await cargarVista('q1', 'abc', e.apiFalsa);
    expect(e.llamadas.map((l) => l.url)).toEqual(['/api/aprobar/q1', '/api/quedadas/q1']);
    // La lectura pública de la quedada no lleva el token.
    expect(new Headers(e.llamadas[1]!.init?.headers).get('authorization')).toBeNull();
    const h = await vista(v);
    expect(h).toMatch(/<h1[^>]*>Votas por Marcos<\/h1>/);
    expect(h).toContain('Lucía y Dani ya han dicho que les vale. Falta tu voto para cerrar el sábado.');
    expect(h).toContain(plan.nombre);
    expect(h).not.toContain('Llegada en la ronda');
    expect(h).toMatch(/<button[^>]*sf-aprobar__boton[^>]*>(?:(?!<\/button>)[\s\S])*Me vale/);
    const no = /<button[^>]*>No me vale<\/button>/.exec(h)?.[0] ?? '';
    expect(no).toContain('sf-aprobar__boton');
    expect(no).toContain('aria-expanded="false"');
    const controla = /aria-controls="([^"]+)"/.exec(no)?.[1];
    expect(h).toMatch(new RegExp(`<form[^>]*id="${controla}"[^>]*hidden=""`));
    expect(read('src/ui/aprobacion.css')).toMatch(/--sf-boton-voto:\s*calc\(/);
  });

  it('sin votos previos o si falla la quedada: «Falta tu voto para cerrar el plan.»', async () => {
    const e = entorno((url) => (url.startsWith('/api/aprobar/') ? json(datos()) : json({}, 500)));
    const h = await vista(await cargarVista('q1', 'abc', e.apiFalsa));
    expect(h).toContain('Falta tu voto para cerrar el plan.');
  });

  it('los botones llaman a sus manejadores; el formulario abierto envía motivos y comentario', async () => {
    const e = entorno(responder(datos()));
    const v = await cargarVista('q1', 'abc', e.apiFalsa);
    const onMeVale = vi.fn();
    const onAlternarNo = vi.fn();
    const onEnviarNo = vi.fn();
    const arbol = nodos(VistaAprobar({ vista: v, ui: await ui(), onMeVale, onAlternarNo, onEnviarNo }));
    (boton(arbol, 'Me vale')!.props as { onClick: () => void }).onClick();
    expect(onMeVale).toHaveBeenCalledOnce();
    (boton(arbol, 'No me vale')!.props as { onClick: () => void }).onClick();
    expect(onAlternarNo).toHaveBeenCalledOnce();
    const form = arbol.find((x) => x.type === FormMotivos)!;
    (form.props as { onEnviar: (m: string[], c: string | null) => void }).onEnviar(['muy_caro'], 'Con 10 € llego.');
    expect(onEnviarNo).toHaveBeenCalledWith(['muy_caro'], 'Con 10 € llego.');
  });

  it('el POST lleva {decision, motivos, comentario} con el token en la cabecera y acaba en «Hecho»', async () => {
    const e = entorno((url) => (url.endsWith('/voto') ? json({ estado: 'negociando', reabre: true }) : responder(datos())(url)));
    const v = await cargarVista('q1', 'abc', e.apiFalsa);
    if (v.tipo !== 'plan') throw new Error(v.tipo);
    const hecho = await enviarVoto(v, 'abc', { decision: 'no', motivos: ['muy_caro'], comentario: 'Con 10 € llego.' }, e.apiFalsa);
    const post = e.llamadas.find((l) => l.url === '/api/aprobar/q1/voto')!;
    expect(JSON.parse(String(post.init?.body))).toEqual({ decision: 'no', motivos: ['muy_caro'], comentario: 'Con 10 € llego.' });
    expect(new Headers(post.init?.headers).get('authorization')).toBe('Bearer abc');
    expect(hecho.tipo).toBe('hecho');
    const h = await vista(hecho);
    expect(h).toMatch(/role="status"[^>]*>(?:(?!<\/p>)[\s\S])*Hecho. Tu voto: no me vale; tu agente vuelve a la mesa con tu motivo./);
    SIN_BOTONES(h);
    const si = await enviarVoto(v, 'abc', { decision: 'si' }, e.apiFalsa);
    expect(await vista(si)).toContain('Hecho. Tu voto: me vale.');
  });

  it('errores del voto: red → alerta y botón activo; 409 ya votado; 409 sin reaperturas desactiva «No me vale»', async () => {
    const base = await cargarVista('q1', 'abc', entorno(responder(datos())).apiFalsa);
    if (base.tipo !== 'plan') throw new Error(base.tipo);
    const con = (r: () => Response) => enviarVoto(base, 'abc', { decision: 'si' }, entorno(r).apiFalsa);

    const red = await con(() => {
      throw new TypeError('Failed to fetch');
    });
    expect(red).toMatchObject({ tipo: 'plan', enviando: null, error: 'No hemos podido enviar tu voto. Prueba otra vez.' });
    const h = await vista(red);
    expect(h).toMatch(/role="alert"[^>]*>[^<]*No hemos podido enviar tu voto. Prueba otra vez./);
    expect(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Me vale<\/button>/.exec(h)?.[0]).not.toContain('disabled');

    const ya = await con(() => json({ error: 'ya votó esta versión del plan' }, 409));
    const hy = await vista(ya);
    expect(hy).toContain('Ya votaste esta versión del plan.');
    SIN_BOTONES(hy);

    const limite = await con(() => json({ error: 'no quedan reaperturas' }, 409));
    const hl = await vista(limite);
    expect(/<button[^>]*>No me vale<\/button>/.exec(hl)?.[0]).toContain('disabled=""');
    expect(hl).toContain('Ya se ha renegociado dos veces: solo queda decir si te vale.');
  });

  it('enviando: los botones se desactivan y la sección avisa con aria-busy', async () => {
    const v = await cargarVista('q1', 'abc', entorno(responder(datos())).apiFalsa);
    if (v.tipo !== 'plan') throw new Error(v.tipo);
    const h = await vista({ ...v, enviando: 'si' });
    expect(h).toMatch(/<section[^>]*aria-busy="true"/);
    expect(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Me vale<\/button>/.exec(h)?.[0]).toContain('disabled=""');
  });
});

describe('(h) página /aprobar/', () => {
  it('es de servidor, con título, bajo Frame con <main id="contenido"> y sin estilos sueltos', async () => {
    expect(read('src/app/aprobar/page.tsx')).not.toMatch(/^\s*['"]use client['"]/);
    const { default: Page, metadata } = (await import('./page')) as { default: () => ReactElement; metadata: { title: string } };
    expect(metadata.title).toBe(`Aprobar el plan · ${APP_NAME}`);
    const h = await html(createElement(Frame, { brand: APP_NAME, nav: NAV, children: createElement(Page) }));
    expect(h).toMatch(/<main[^>]*id="contenido"/);
    expect(h).toContain('class="sf-aprobar"');
    expect(h).toMatch(/<h1[^>]*>Votas por…<\/h1>/);
    expect(h).not.toContain('style=');
    expect(h).not.toContain('<style');
  });

  it('globals.css oculta la navegación cuando la página es /aprobar', () => {
    expect(read('src/app/globals.css')).toMatch(/\.sf-frame:has\(\.sf-aprobar\)\s+\.sf-nav\s*\{\s*display:\s*none;?\s*\}/);
  });

  it('la isla guarda el token solo en un ref: ni storage ni estado', () => {
    const src = read('src/app/aprobar/AprobarIsla.tsx');
    expect(src).not.toMatch(/sessionStorage|localStorage/);
    expect(src).toMatch(/useRef/);
    expect(src).not.toMatch(/useRouter|next\/navigation/);
  });

  it.each(['src/ui/aprobacion.css', 'src/app/aprobar/aprobar.css'])('%s solo usa tokens: sin hex ni px sueltos', (f) => {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\d+px/);
  });
});
