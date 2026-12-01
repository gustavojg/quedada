'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type Ref } from 'react';
import type { DecisionVoto, QuedadaVista, ResultadoVotar } from '../../lib/api';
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

/** Lo que pinta el final de la mesa: el billete (o el billete roto) y la aprobación con sus botones. */
export const cargarUiFinal = () =>
  Promise.all([
    import('../../ui/Billete'),
    import('../../ui/EstadoAprobacion'),
    import('../../ui/EnlacesAprobacion'),
    import('../../ui/BotonesAccion'),
  ]).then(([billete, estado, enlaces, botones]) => ({
    TarjetaPlanFinal: billete.TarjetaPlanFinal,
    SinPlan: billete.SinPlan,
    EstadoAprobacion: estado.EstadoAprobacion,
    EnlacesAprobacion: enlaces.EnlacesAprobacion,
    BotonesAccion: botones.BotonesAccion,
  }));
export type UiFinal = Awaited<ReturnType<typeof cargarUiFinal>>;

export const cargarLogica = () =>
  Promise.all([
    import('../../lib/mesa-estado'),
    import('../../lib/sse'),
    import('../../ui/Hilo'),
    import('../../ui/Marcador'),
    cargarUiFinal(),
    import('../../lib/api'),
    import('../../lib/aprobacion'),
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

export type CargaMesa =
  | { tipo: 'cargando' }
  | { tipo: 'no-encontrada' }
  | { tipo: 'error' }
  | { tipo: 'lista'; q: QuedadaVista; m: Logica[0]; ui: Logica[2] & Logica[3] & Logica[4]; api: Logica[5] };

/** La quedada lista para pintar, con la lógica y las composiciones que llegan con import(). */
export function cargaLista(q: QuedadaVista, [m, , hilo, marcador, final, api]: Logica): CargaMesa {
  return { tipo: 'lista', q, m, ui: { ...hilo, ...marcador, ...final }, api };
}

/**
 * /historial/<id>/ comparte el HTML de /mesa/ (src/shells.ts) y es la transcripción: la mesa en solo lectura,
 * sin votos, enlaces de aprobación ni acciones. Se decide por la ruta al hidratar.
 */
export const esSoloLectura = (pathname: string = globalThis.location?.pathname ?? ''): boolean => pathname.startsWith('/historial/');

/** sessionStorage, o null si el navegador no lo deja usar. */
const sesion = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};

interface DepsEvento {
  id: string;
  /** `version_plan` de la quedada que tiene la mesa (GET). */
  version: number;
  storage: Storage | null;
  /** `borrarEnlaces` de lib/aprobacion.ts (llega con import(), como el resto de la lógica). */
  borrar: (storage: Storage, id: string) => void;
  releer: () => Promise<void>;
}

/**
 * Efectos de la aprobación ante un evento del SSE (el estado lo lleva el reducer): una `reapertura` en directo
 * borra los enlaces guardados (son del plan anterior) y relee la quedada para traer las temporales nuevas; un
 * `cierre` final los borra. Una reapertura de una versión anterior (lo que reenvía el SSE al recargar) no toca nada.
 */
export function alEventoAprobacion(ev: EventoMesa, d: DepsEvento): void {
  if (ev.tipo === 'reapertura' && ev.version_plan >= d.version) {
    if (d.storage) d.borrar(d.storage, d.id);
    void d.releer();
  } else if (ev.tipo === 'cierre') {
    const estado = (ev.payload as { estado?: unknown } | null)?.estado;
    if (estado !== 'esperando_aprobaciones' && d.storage) d.borrar(d.storage, d.id);
  }
}

/**
 * Voto desde la mesa (POST /api/quedadas/<id>/votos, sin token). El resultado no se aplica a mano: llega por SSE
 * (`voto`, `reapertura`, `cierre`). Solo si la API dice que el voto ya no cabe (409 y similares) se relee la quedada.
 */
export async function votarDesdeMesa(
  id: string,
  agente_id: string,
  decision: DecisionVoto,
  motivos: string[] | undefined,
  d: { votar: (id: string, agente_id: string, decision: DecisionVoto, motivos?: string[]) => Promise<ResultadoVotar>; releer: () => Promise<void> },
): Promise<ResultadoVotar> {
  const r = await d.votar(id, agente_id, decision, motivos);
  if (r.tipo === 'ya_voto' || r.tipo === 'sin_reaperturas' || r.tipo === 'no_vale') void d.releer();
  return r;
}

export interface FinalMesaProps {
  id: string;
  q: QuedadaVista;
  e: EstadoMesa;
  ui: UiFinal;
  onVotar: (agente_id: string, decision: DecisionVoto, motivos?: string[]) => Promise<ResultadoVotar>;
  /** Transcripción (/historial/<id>/): solo el billete y cómo votó cada agente, sin botones ni enlaces. */
  soloLectura?: boolean;
}

/**
 * Final de la mesa (brain/design-brief.md: el billete con la aprobación por agente y después «Copiar para
 * WhatsApp» y «Añadir al calendario»). Sin estado: lo pinta la isla con lo que construye el reducer. Las
 * preferencias de los agentes no aparecen; solo las temporales visibles que devuelve la API.
 */
export function FinalMesa({ id, q, e, ui, onVotar, soloLectura = false }: FinalMesaProps) {
  const estado = e.cierre?.estado;
  const aprobando = e.plan !== null && (estado === 'esperando_aprobaciones' || estado === 'aprobada');
  const participantes = [...q.participantes]
    .sort((a, b) => a.orden - b.orden)
    .map((p) => ({ agente_id: p.agente_id, nombre: p.nombre, avatar: p.avatar, orden: p.orden, temporales: p.temporales ?? [] }));
  return (
    <>
      {e.plan ? <ui.TarjetaPlanFinal plan={e.plan} ronda={e.ronda} /> : null}
      {aprobando ? (
        <div className="sf-mesa__aprobacion">
          <ui.EstadoAprobacion
            participantes={participantes}
            votos={e.votos}
            // Tras un 409 «no quedan reaperturas» la isla relee la quedada pero el reducer no cambia hasta la
            // siguiente `reapertura`: manda el mayor de los dos para que «No me vale» se desactive ya.
            reaperturas={Math.max(e.reaperturas, q.reaperturas)}
            puedeVotarEnMesa={!soloLectura && q.puede_votar_en_mesa && estado === 'esperando_aprobaciones'}
            onVotar={onVotar}
          />
          {soloLectura ? null : (
            <>
              <ui.EnlacesAprobacion id={id} version={q.version_plan} estado={estado as QuedadaVista['estado']} />
              <ui.BotonesAccion id={id} estado={estado as QuedadaVista['estado']} />
            </>
          )}
        </div>
      ) : null}
      {e.sinPlan ? <ui.SinPlan info={e.sinPlan} /> : null}
    </>
  );
}

const finDe = (e: EstadoMesa): FinalRondas | null => (e.plan ? e.plan.motivo : e.sinPlan ? 'sin_plan' : null);

const TEXTO_CANCELADA: Record<string, string> = {
  agente_no_responde: 'La quedada se ha cancelado: un agente no responde.',
  error_interno: 'La quedada se ha cancelado por un fallo nuestro. Prueba a empezar otra.',
};

export interface VistaMesaProps {
  carga: CargaMesa;
  estado: EstadoMesa | null;
  conexion: EstadoConexion | null;
  /** Transcripción de /historial/<id>/ (esSoloLectura). */
  soloLectura: boolean;
  marcadorAbierto: boolean;
  onAlternarMarcador: () => void;
  onReintentar: () => void;
  onVotar: (agente_id: string, decision: DecisionVoto, motivos?: string[]) => Promise<ResultadoVotar>;
  botonMarcador?: Ref<HTMLButtonElement>;
}

/**
 * Lo que pinta la isla, sin estado. En solo lectura (la transcripción, docs/design/mockups/historial-id.html):
 * el enlace «Historial» sobre el título de la quedada, «Solo lectura.» en el subtítulo, el hilo completo (con
 * los rechazos y sus motivos) y el billete con cómo votó cada agente, sin «Me vale», «No me vale», enlaces de
 * aprobación ni acciones. Como el hilo no cambia, no es una región viva (role="log" solo en la mesa en
 * directo; guía `accessibility` de Modern Web Guidance); el detalle de cada propuesta sigue plegado en su
 * <details> (guía `accordion`).
 */
export function VistaMesa({
  carga,
  estado,
  conexion,
  soloLectura,
  marcadorAbierto,
  onAlternarMarcador,
  onReintentar,
  onVotar,
  botonMarcador,
}: VistaMesaProps) {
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
            soloLectura ? (
              <a className="sf-enlace-boton" href="/historial/">
                Volver al Historial
              </a>
            ) : (
              <a className="sf-enlace-boton" href="/">
                Ir a Inicio
              </a>
            )
          ) : (
            <button type="button" className="sf-boton" onClick={onReintentar}>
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
  // En la transcripción, una quedada cancelada sin ningún mensaje no tiene nada que releer.
  const canceladaSinHilo = soloLectura && q?.estado === 'cancelada' && e !== null && e.hilo.length === 0;
  const cancelada = e?.cierre?.estado === 'cancelada' && !canceladaSinHilo;
  // El «Ronda 1… está pensando» de la espera solo tiene sentido si la negociación sigue viva.
  const negociando = e !== null && !e.cierre && !e.plan && !e.sinPlan && (!soloLectura || q?.estado === 'negociando');
  // En la transcripción con plan, el subtítulo dice el día del plan (puede ser domingo), como el billete.
  const pf = soloLectura ? lista?.q.plan_final : null;
  const fecha = lista
    ? `${lista.m.nombreDia(pf ? pf.dia : 'sabado')} ${lista.m.fechaLarga(pf ? pf.fecha : lista.q.sabado).replace(/ de \d{4}$/, '')}, en Madrid y sin coche`
    : 'En Madrid y sin coche';

  const notasDe = (propuestaId: string): NotaDe[] => {
    const p = e?.propuestas.find((x) => x.id === propuestaId);
    if (!p) return [];
    return participantes
      .filter((x) => !p.autores.includes(x.agente_id) && p.puntuaciones[x.agente_id] !== undefined)
      .map((x) => ({ nombre: x.nombre, nota: p.puntuaciones[x.agente_id]! }));
  };

  const hilo =
    ui && e ? (
      <>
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
        {canceladaSinHilo ? (
          <>
            <ui.RotuloModerador texto="Esta quedada se canceló antes de empezar." variante="aviso" />
            <Text type="supporting" as="p">
              No hay mensajes ni plan que releer.
            </Text>
          </>
        ) : null}
        {cancelada ? (
          <ui.RotuloModerador texto={TEXTO_CANCELADA[e.cierre?.motivo ?? ''] ?? 'La quedada se ha cancelado.'} variante="aviso" />
        ) : null}
      </>
    ) : null;

  return (
    <Suspense>
      <div className="sf-mesa">
        <section className="sf-mesa__cabecera" aria-labelledby="mesa-t">
          <div className="sf-mesa__titulo">
            {soloLectura ? (
              <Text type="supporting" as="p">
                <a href="/historial/">Historial</a>
              </Text>
            ) : null}
            <Heading level={1} id="mesa-t">
              {soloLectura && q?.plan_final ? q.plan_final.nombre : '¿Qué hacemos el sábado?'}
            </Heading>
            <Text type="supporting" as="p">
              {soloLectura ? `${fecha}. Solo lectura.` : fecha}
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
            onClick={onAlternarMarcador}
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
          {hilo === null ? (
            <EsqueletoHilo />
          ) : soloLectura ? (
            <div className="sf-hilo">{hilo}</div>
          ) : (
            <div className="sf-hilo" role="log" aria-live="polite" aria-labelledby="mesa-hilo-t">
              {hilo}
            </div>
          )}
        </section>

        {lista && e ? <FinalMesa id={lista.q.id} q={lista.q} e={e} ui={lista.ui} onVotar={onVotar} soloLectura={soloLectura} /> : null}
      </div>
    </Suspense>
  );
}

export function MesaIsla() {
  const [carga, setCarga] = useState<CargaMesa>({ tipo: 'cargando' });
  // null hasta que llegan la quedada y el reducer; después, el estado que construye aplicar() evento a evento.
  const [estado, setEstado] = useState<EstadoMesa | null>(null);
  const [conexion, setConexion] = useState<EstadoConexion | null>(null);
  const [marcadorAbierto, setMarcadorAbierto] = useState(false);
  // El HTML del build es el mismo para /mesa/ y /historial/<id>/: el modo se decide al hidratar.
  const [soloLectura, setSoloLectura] = useState(false);
  const botonMarcador = useRef<HTMLButtonElement>(null);
  const [intento, setIntento] = useState(0);
  // Versión del plan que conoce la mesa y la relectura de la quedada (las usan los efectos de la aprobación).
  const version = useRef(0);
  const releerRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    setSoloLectura(esSoloLectura(location.pathname));
    const id = idDeRuta(location.pathname);
    if (!id) {
      setCarga({ tipo: 'no-encontrada' });
      return;
    }
    let vivo = true;
    let mesa: { cerrar(): void } | null = null;
    Promise.all([leerQuedada(id), cargarLogica()])
      .then(([q, logica]) => {
        if (!vivo) return;
        if (!q) return setCarga({ tipo: 'no-encontrada' });
        const [m, sse, , , , api, aprobacion] = logica;
        const inicial = () => m.estadoInicial(q.max_rondas, { votos: q.votos, reaperturas: q.reaperturas });
        version.current = q.version_plan;
        setEstado(inicial());
        setCarga(cargaLista(q, logica));
        // Tras una reapertura (o un voto que ya no cabe) se relee la quedada: temporales y versión nuevas.
        const releer = () =>
          api.leerQuedada(id).then(
            (nueva) => {
              if (!vivo || !nueva) return;
              version.current = nueva.version_plan;
              setCarga((c) => (c.tipo === 'lista' ? { ...c, q: nueva } : c));
            },
            () => {},
          );
        releerRef.current = releer;
        const onEvento = (ev: EventoMesa) => {
          setEstado((s) => m.aplicar(s ?? inicial(), ev));
          alEventoAprobacion(ev, { id, version: version.current, storage: sesion(), borrar: aprobacion.borrarEnlaces, releer });
        };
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

  const alternarMarcador = useCallback(() => setMarcadorAbierto((a) => !a), []);

  const votar = useCallback(
    (agente: string, decision: DecisionVoto, motivos?: string[]): Promise<ResultadoVotar> => {
      if (carga.tipo !== 'lista') return Promise.resolve({ tipo: 'no_vale' });
      return votarDesdeMesa(carga.q.id, agente, decision, motivos, { votar: carga.api.votarEnMesa, releer: () => releerRef.current() });
    },
    [carga],
  );

  return (
    <VistaMesa
      carga={carga}
      estado={estado}
      conexion={conexion}
      soloLectura={soloLectura}
      marcadorAbierto={marcadorAbierto}
      onAlternarMarcador={alternarMarcador}
      onReintentar={reintentar}
      onVotar={votar}
      botonMarcador={botonMarcador}
    />
  );
}
