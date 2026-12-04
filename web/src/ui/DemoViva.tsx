'use client';

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { EstadoMesa } from '../lib/mesa-estado';
import type { DemoGrabada, Reproduccion } from '../lib/replay';

/**
 * La mesa de ejemplo de la portada (docs/design/mockups/inicio.html y docs/design/screens.yaml, ruta /):
 * reproduce en el navegador, sin API, la negociación grabada en content/demo/ejemplo.json (`pnpm demo:grabar`)
 * con el mismo reducer y las mismas composiciones que la mesa. El hilo es una región viva educada
 * (role="log") de alto fijo: lo que llega no empuja la página (CLS). Con prefers-reduced-motion se ve el
 * final directamente.
 *
 * La carga ./DemoPortada (la isla de la portada) con React.lazy, así que este módulo y todo lo que importa van
 * en chunks aparte del JS de la portada (perf-budget.json); sus estilos, en ./demoportada.css, los enlaza la
 * isla. Aquí, con import directo y sin barrel (como src/app/mesa/MesaIsla.tsx): lo que pinta la carga
 * (Heading, el esqueleto y la línea de rondas) con React.lazy, que el export estático deja en el HTML; el
 * reducer, el reproductor, el hilo y el billete con import() al hidratar; y el JSON de la demo con su propio
 * import(), así que si no carga queda el billete final estático de la demo.
 */
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const EsqueletoHilo = lazy(() => import('./Hilo').then((m) => ({ default: m.EsqueletoHilo })));
const LineaRondas = lazy(() => import('./Marcador').then((m) => ({ default: m.LineaRondas })));

export const cargarLogica = () => Promise.all([import('../lib/mesa-estado'), import('../lib/replay'), import('./Hilo'), import('./Billete')]);
export type LogicaDemo = Awaited<ReturnType<typeof cargarLogica>>;
const cargarDemo = () => import('../../../content/demo/ejemplo.json').then((m) => m.default as unknown as DemoGrabada);

type Vista =
  | { tipo: 'cargando' }
  | { tipo: 'respaldo'; l: LogicaDemo }
  | { tipo: 'viva'; l: LogicaDemo; demo: DemoGrabada; mesa: EstadoMesa; emitidos: number };

/** Estado de la demo al empezar o, con `completa`, tras todos sus eventos (velocidad 0, síncrono). */
function vivaDesde(l: LogicaDemo, demo: DemoGrabada, completa: boolean): Vista {
  let mesa = l[0].estadoInicial(demo.max_rondas);
  let emitidos = 0;
  if (completa) l[1].reproducir(demo.eventos, (e) => ((mesa = l[0].aplicar(mesa, e)), emitidos++), { velocidad: 0 });
  return { tipo: 'viva', l, demo, mesa, emitidos };
}

export interface DemoVivaProps {
  /** 1 por defecto; 0 enseña el final ya (tests, capturas). Con prefers-reduced-motion también es 0. */
  velocidad?: number;
  /** Datos ya cargados (tests): `demo: null` es «el JSON no ha cargado». */
  inicial?: { demo: DemoGrabada | null; logica: LogicaDemo };
}

export function DemoViva({ velocidad = 1, inicial }: DemoVivaProps) {
  const [vista, setVista] = useState<Vista>(() =>
    !inicial ? { tipo: 'cargando' } : inicial.demo ? vivaDesde(inicial.logica, inicial.demo, velocidad === 0) : { tipo: 'respaldo', l: inicial.logica },
  );
  const rep = useRef<Reproduccion | null>(null);
  const hilo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vivo = true;
    const datos = inicial ? Promise.resolve([inicial.logica, inicial.demo] as const) : Promise.all([cargarLogica(), cargarDemo().catch(() => null)]);
    datos
      .then(([l, demo]) => {
        if (!vivo) return;
        if (!demo) return setVista({ tipo: 'respaldo', l });
        const v = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : velocidad;
        // Se arranca de cero (también con velocidad 0, que lo aplica todo ya) para que «Ver otra vez» tenga
        // siempre una reproducción que reiniciar.
        setVista(vivaDesde(l, demo, false));
        rep.current = l[1].reproducir(
          demo.eventos,
          (e) => setVista((s) => (s.tipo === 'viva' ? { ...s, mesa: l[0].aplicar(s.mesa, e), emitidos: s.emitidos + 1 } : s)),
          { velocidad: v },
        );
      })
      // Sin el reducer ni el hilo no hay nada que pintar: se queda la carga.
      .catch(() => undefined);
    return () => {
      vivo = false;
      rep.current?.cancelar();
    };
    // Se carga una vez al montar.
  }, []);

  const ultimo = vista.tipo === 'viva' ? vista.mesa.ultimoSeq : 0;
  useEffect(() => {
    // Solo el hilo hace scroll (alto fijo): la página no se mueve.
    const el = hilo.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ultimo]);

  function verOtraVez() {
    if (vista.tipo !== 'viva' || !rep.current) return;
    const { l, demo } = vista;
    setVista({ tipo: 'viva', l, demo, mesa: l[0].estadoInicial(demo.max_rondas), emitidos: 0 });
    rep.current.reiniciar();
  }

  const mesa = vista.tipo === 'viva' ? vista.mesa : null;
  const plan = vista.tipo === 'respaldo' ? vista.l[1].PLAN_RESPALDO : mesa?.cierre ? mesa.plan : null;
  const maxRondas = vista.tipo === 'viva' ? vista.demo.max_rondas : 6;
  const ronda = plan && !mesa ? maxRondas : (mesa?.ronda ?? 0);
  const final = plan ? (plan.motivo === 'votacion' ? 'votacion' : 'acuerdo') : null;

  return (
    <section className="sf-demo" aria-labelledby="demo-titulo">
      <div className="sf-demo__cabeza">
        <Suspense fallback={<h2 id="demo-titulo">La mesa de ejemplo</h2>}>
          <Heading level={2} id="demo-titulo">
            La mesa de ejemplo
          </Heading>
        </Suspense>
        <button type="button" className="sf-boton sf-demo__otra" aria-disabled={vista.tipo !== 'viva' || undefined} onClick={verOtraVez}>
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="sf-demo__icono">
            <path d="M4 9 A8 8 0 0 1 19 7 M20 3 V8 H15 M20 15 A8 8 0 0 1 5 17 M4 21 V16 H9" />
          </svg>
          Ver otra vez
        </button>
      </div>
      {/* El export estático ya trae la línea pintada (prerender resuelve el lazy): sin fallback visible. */}
      <Suspense fallback={null}>
        <LineaRondas ronda={ronda} maxRondas={maxRondas} final={final} id="demo-rondas" />
      </Suspense>
      <div className="sf-demo__hilo" role="log" aria-live="polite" aria-label="Mensajes de la mesa de ejemplo" ref={hilo}>
        {vista.tipo === 'cargando' ? (
          // La franja de Lucía, Marcos y Dani en cada esqueleto la pone demoportada.css por orden.
          <div className="sf-demo__carga">
            <Suspense fallback={null}>
              <EsqueletoHilo />
            </Suspense>
          </div>
        ) : (
          <HiloDemo vista={vista} />
        )}
        {plan ? <BilleteDemo l={vista.tipo === 'cargando' ? null : vista.l} plan={plan} ronda={ronda} /> : null}
      </div>
    </section>
  );
}

function HiloDemo({ vista }: { vista: Exclude<Vista, { tipo: 'cargando' }> }) {
  if (vista.tipo !== 'viva') return null;
  const { BurbujaAgente, RotuloModerador, Pensando } = vista.l[2];
  const quien = (id: string) => vista.demo.participantes.find((p) => p.agente_id === id);
  // Quién habla después: «está pensando…» mientras llega su turno.
  const siguiente = vista.mesa.cierre ? undefined : vista.demo.eventos[vista.emitidos];
  const piensa = siguiente?.tipo === 'agente' && siguiente.agente_id ? quien(siguiente.agente_id) : undefined;
  return (
    <div className="sf-hilo">
      {vista.mesa.hilo.map((it) =>
        it.tipo === 'moderador' ? (
          <RotuloModerador key={it.seq} texto={it.texto} variante={it.variante} />
        ) : (
          <BurbujaAgente key={it.seq} id={`demo-b${it.seq}`} nombre={it.nombre} avatar={quien(it.agente_id)?.avatar ?? it.agente_id} voz={it.voz} hora={it.hora} />
        ),
      )}
      {piensa && vista.emitidos > 0 ? <Pensando nombre={piensa.nombre} avatar={piensa.avatar} /> : null}
    </div>
  );
}

function BilleteDemo({ l, plan, ronda }: { l: LogicaDemo | null; plan: NonNullable<EstadoMesa['plan']>; ronda: number }) {
  if (!l) return null;
  const { TarjetaPlanFinal } = l[3];
  return <TarjetaPlanFinal plan={plan} ronda={ronda} id="demo-billete" />;
}
