'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { QuedadaVista } from '../../lib/api';
import type { EstadoMesa } from '../../lib/mesa-estado';
import type { EstadoConexion, EventoMesa } from '../../lib/sse';
import type { NotaDe } from '../../ui/Hilo';
import type { FinalRondas } from '../../ui/Marcador';
import './mesa.css';

// La ruta solo carga el estado de la isla (perf-budget.json). Lo demás va en chunks aparte, con import
// directo y sin barrel:
// - Lo que pinta el estado de carga (Heading y Text de Astryx, el esqueleto del hilo y la línea de rondas)
//   usa React.lazy dentro de <Suspense>: el HTML del build lo sigue pintando (SSR del export estático) y la
//   hidratación lo conserva hasta que llega su chunk, sin salto de maquetación. Es lo que hace next/dynamic,
//   sin sus ~4 KB de runtime.
// - Lo que solo hace falta con la quedada en la mano (lib/api.ts, el reducer de lib/mesa-estado.ts, el
//   cliente SSE de lib/sse.ts y las composiciones del hilo, el marcador y el billete) se pide con import()
//   en paralelo al hidratar; GET /api/quedadas/<id> sale en cuanto llega lib/api.ts.
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const Text = lazy(() => import('@astryxdesign/core/Text').then((m) => ({ default: m.Text })));
const EsqueletoHilo = lazy(() => import('../../ui/Hilo').then((m) => ({ default: m.EsqueletoHilo })));
const LineaRondas = lazy(() => import('../../ui/Marcador').then((m) => ({ default: m.LineaRondas })));

const leerQuedada = (id: string) => import('../../lib/api').then((api) => api.leerQuedada(id));
const cargarLogica = () =>
  Promise.all([
    import('../../lib/mesa-estado'),
    import('../../lib/sse'),
    import('../../ui/Hilo'),
    import('../../ui/Marcador'),
    import('../../ui/Billete'),
  ]);
type Logica = Awaited<ReturnType<typeof cargarLogica>>;

/**
 * Única isla de la mesa (docs/design/screens.yaml, /mesa/id; docs/design/mockups/mesa-id.html). Lee el id de
 * la ruta, pide la quedada y sigue los eventos por SSE (web/src/lib/sse.ts: reconexión con ?desde= sin
 * duplicados), los aplica con el reducer puro de web/src/lib/mesa-estado.ts y pinta lo que hay sin recargar.
 * El hilo es una región viva educada (role="log"). En móvil el marcador es un panel que abre «Marcador» y
 * cierra Esc; desde 1024 px es una columna fija. Las preferencias de los agentes no aparecen nunca.
 */

/** Id de `/mesa/<id>/` (o `/historial/<id>/`, que comparte shell); null si la ruta no lo trae. */
export function idDeRuta(pathname: string): string | null {
  const m = /^\/(?:mesa|historial)\/([^/]+)\/?$/.exec(pathname);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]!);
  } catch {
    return null;
  }
}

type Carga = { tipo: 'cargando' } | { tipo: 'no-encontrada' } | { tipo: 'error' } | { tipo: 'lista'; q: QuedadaVista; m: Logica[0]; ui: Logica[2] & Logica[3] & Logica[4] };

const finDe = (e: EstadoMesa): FinalRondas | null => (e.plan ? e.plan.motivo : e.sinPlan ? 'sin_plan' : null);

const TEXTO_CANCELADA: Record<string, string> = {
  agente_no_responde: 'La quedada se ha cancelado: un agente no responde.',
  error_interno: 'La quedada se ha cancelado por un fallo nuestro. Prueba a empezar otra.',
};

export function MesaIsla() {
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  // null hasta que llegan la quedada y el reducer; después, el estado que construye aplicar() evento a evento.
  const [estado, setEstado] = useState<EstadoMesa | null>(null);
  const [conexion, setConexion] = useState<EstadoConexion | null>(null);
  const [marcadorAbierto, setMarcadorAbierto] = useState(false);
  const botonMarcador = useRef<HTMLButtonElement>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const id = idDeRuta(location.pathname);
    if (!id) {
      setCarga({ tipo: 'no-encontrada' });
      return;
    }
    let vivo = true;
    let mesa: { cerrar(): void } | null = null;
    Promise.all([leerQuedada(id), cargarLogica()])
      .then(([q, [m, sse, hilo, marcador, billete]]) => {
        if (!vivo) return;
        if (!q) return setCarga({ tipo: 'no-encontrada' });
        setEstado(m.estadoInicial(q.max_rondas));
        setCarga({ tipo: 'lista', q, m, ui: { ...hilo, ...marcador, ...billete } });
        const onEvento = (ev: EventoMesa) => setEstado((s) => m.aplicar(s ?? m.estadoInicial(q.max_rondas), ev));
        mesa = sse.abrirMesa(id, { onEvento, onEstado: setConexion });
      })
      .catch(() => vivo && setCarga({ tipo: 'error' }));
    return () => {
      vivo = false;
      mesa?.cerrar();
    };
  }, [intento]);

  // Esc cierra el panel del marcador en móvil y devuelve el foco a su botón.
  useEffect(() => {
    if (!marcadorAbierto) return;
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMarcadorAbierto(false);
      botonMarcador.current?.focus();
    };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [marcadorAbierto]);

  const reintentar = useCallback(() => {
    setCarga({ tipo: 'cargando' });
    setEstado(null);
    setIntento((n) => n + 1);
  }, []);

  if (carga.tipo === 'no-encontrada' || carga.tipo === 'error') {
    const falta = carga.tipo === 'no-encontrada';
    return (
      <Suspense>
        <section className="sf-pagina sf-vacio" aria-labelledby="mesa-t">
          <Heading level={1} id="mesa-t">
            {falta ? 'No encontramos esta quedada.' : 'No hemos podido abrir la mesa.'}
          </Heading>
          <Text as="p">{falta ? 'Puede que el enlace esté mal copiado.' : 'Revisa la conexión y prueba otra vez.'}</Text>
          {falta ? (
            <a className="sf-enlace-boton" href="/">
              Ir a Inicio
            </a>
          ) : (
            <button type="button" className="sf-boton" onClick={reintentar}>
              Reintentar
            </button>
          )}
        </section>
      </Suspense>
    );
  }

  const lista = carga.tipo === 'lista' ? carga : null;
  const q = lista?.q ?? null;
  const ui = lista?.ui ?? null;
  const participantes = q ? [...q.participantes].sort((a, b) => a.orden - b.orden) : [];
  const avatarDe = (id: string) => participantes.find((p) => p.agente_id === id)?.avatar ?? id;
  const maxRondas = q?.max_rondas ?? 6;
  const e = lista ? estado : null;
  const final = e ? finDe(e) : null;
  const cancelada = e?.cierre?.estado === 'cancelada';
  const negociando = e !== null && !e.cierre && !e.plan && !e.sinPlan;

  const notasDe = (propuestaId: string): NotaDe[] => {
    const p = e?.propuestas.find((x) => x.id === propuestaId);
    if (!p) return [];
    return participantes
      .filter((x) => !p.autores.includes(x.agente_id) && p.puntuaciones[x.agente_id] !== undefined)
      .map((x) => ({ nombre: x.nombre, nota: p.puntuaciones[x.agente_id]! }));
  };

  return (
    <Suspense>
      <div className="sf-mesa">
        <section className="sf-mesa__cabecera" aria-labelledby="mesa-t">
          <div className="sf-mesa__titulo">
            <Heading level={1} id="mesa-t">
              ¿Qué hacemos el sábado?
            </Heading>
            <Text type="supporting" as="p">
              {lista ? `${lista.m.nombreDia('sabado')} ${lista.m.fechaLarga(lista.q.sabado).replace(/ de \d{4}$/, '')}, en Madrid y sin coche` : 'En Madrid y sin coche'}
            </Text>
          </div>
          <ul className="sf-mesa__participantes" aria-label="En la mesa">
            {ui
              ? participantes.map((p) => (
                  <li key={p.agente_id}>
                    <ui.AvatarPersona avatar={p.avatar} pequeno />
                    <Text weight="bold">{p.nombre}</Text>
                  </li>
                ))
              : [0, 1, 2].map((i) => (
                  <li key={i} aria-hidden="true">
                    <span className="sf-esqueleto sf-esqueleto--avatar-sm" />
                  </li>
                ))}
          </ul>
          <LineaRondas id="mesa-rondas" ronda={e?.ronda ?? 0} maxRondas={maxRondas} final={final} />
          <button
            ref={botonMarcador}
            type="button"
            className="sf-boton sf-mesa__abrir-marcador"
            aria-expanded={marcadorAbierto}
            aria-controls="mesa-marcador"
            onClick={() => setMarcadorAbierto((a) => !a)}
          >
            Marcador
          </button>
        </section>

        <div className="sf-mesa__conexion" role="status">
          {conexion === 'reconectando' ? (
            <p className="sf-aviso-conexion">
              <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M12 3 L22 20 H2 Z M12 10 V14 M12 17 V17.01" />
              </svg>
              <span>Se ha cortado la conexión. Reconectando… no te perderás nada.</span>
            </p>
          ) : null}
        </div>

        <div className="sf-mesa__marcador" id="mesa-marcador" data-abierto={marcadorAbierto}>
          {ui && e ? (
            <ui.Marcador
              ronda={e.ronda}
              maxRondas={maxRondas}
              participantes={participantes}
              propuestas={e.propuestas}
              elegida={e.plan?.propuesta_id ?? null}
            />
          ) : null}
        </div>

        <section className="sf-mesa__hilo" aria-labelledby="mesa-hilo-t">
          <h2 id="mesa-hilo-t" className="sf-oculto">
            Lo que se ha dicho en la mesa
          </h2>
          {ui && e ? (
            <div className="sf-hilo" role="log" aria-live="polite" aria-labelledby="mesa-hilo-t">
              {e.hilo.map((item) =>
                item.tipo === 'moderador' ? (
                  <ui.RotuloModerador key={item.seq} texto={item.texto} variante={item.variante} />
                ) : (
                  <ui.BurbujaAgente
                    key={item.seq}
                    id={`b-${item.seq}`}
                    nombre={item.nombre}
                    avatar={avatarDe(item.agente_id)}
                    voz={item.voz}
                    hora={item.hora}
                    propuesta={item.propuesta}
                    notas={item.propuesta ? notasDe(item.propuesta.id) : undefined}
                  />
                ),
              )}
              {e.hilo.length === 0 && negociando ? (
                <>
                  <ui.RotuloModerador texto="Ronda 1. Cada uno trae su propuesta." variante="ronda" />
                  {participantes[0] ? <ui.Pensando nombre={participantes[0].nombre} avatar={participantes[0].avatar} /> : null}
                </>
              ) : null}
              {cancelada ? (
                <ui.RotuloModerador texto={TEXTO_CANCELADA[e.cierre?.motivo ?? ''] ?? 'La quedada se ha cancelado.'} variante="aviso" />
              ) : null}
            </div>
          ) : (
            <EsqueletoHilo />
          )}
        </section>

        {ui && e?.plan ? <ui.TarjetaPlanFinal plan={e.plan} ronda={e.ronda} /> : null}
        {ui && e?.sinPlan ? <ui.SinPlan info={e.sinPlan} /> : null}
      </div>
    </Suspense>
  );
}
