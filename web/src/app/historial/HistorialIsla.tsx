'use client';

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { FilaHistorial } from '../../lib/api';
import type { EstadoVista, IconoEstado, VistaFila } from '../../lib/historial';
import './historial.css';

// La ruta solo carga el estado de la isla (perf-budget.json), como src/app/mesa/MesaIsla.tsx:
// - lo que pinta el estado de carga (Heading y Text de Astryx y la línea de rondas de las filas esqueleto) va
//   con React.lazy dentro de <Suspense>: el HTML del build lo trae (SSR del export estático) y la hidratación lo
//   conserva hasta que llega su chunk, sin salto;
// - lo que solo hace falta con las quedadas en la mano (lib/api.ts, la vista de lib/historial.ts y el avatar)
//   se pide con import() directo, sin barrel, en paralelo a GET /api/quedadas.
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const Text = lazy(() => import('@astryxdesign/core/Text').then((m) => ({ default: m.Text })));
const LineaRondas = lazy(() => import('../../ui/Marcador').then((m) => ({ default: m.LineaRondas })));

/**
 * Lo que pinta la lista: la vista de cada fila, el avatar y la mini línea. La tabla de escritorio es nativa y
 * no la Table de Astryx: la purga de astryx.css (web/postcss-astryx-purga.cjs) es global, e importar Table
 * sumaba ~100 KB de CSS a todas las rutas y rompía perf-budget.json.
 */
const cargarUi = () =>
  Promise.all([import('../../lib/historial'), import('../../ui/Hilo'), import('../../ui/Marcador')]).then(([historial, hilo, marcador]) => ({
    vistaFila: historial.vistaFila,
    AvatarPersona: hilo.AvatarPersona,
    LineaRondas: marcador.LineaRondas,
  }));
type UiHistorial = Awaited<ReturnType<typeof cargarUi>>;

export type CargaHistorial = { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'lista'; filas: VistaFila[]; ui: UiHistorial };

const listarPorDefecto = () => import('../../lib/api').then((api) => api.listarQuedadas());

/** Pide las quedadas y lo que las pinta; cualquier fallo (red, 5xx) es el estado de error. */
export async function cargarHistorial(listar: () => Promise<FilaHistorial[]> = listarPorDefecto): Promise<CargaHistorial> {
  try {
    const [filas, ui] = await Promise.all([listar(), cargarUi()]);
    return { tipo: 'lista', filas: filas.map(ui.vistaFila), ui };
  } catch {
    return { tipo: 'error' };
  }
}

export const TEXTO_VACIO = 'Aquí guardaremos vuestras quedadas. La primera tarda menos que el grupo en decir «me da igual».';
export const TEXTO_ERROR = 'No hemos podido cargar el historial.';

/** Iconos de docs/design/mockups/historial.html; decorativos: el estado va siempre en texto al lado. */
const TRAZOS: Record<IconoEstado | 'i-aviso' | 'i-repetir', string> = {
  'i-check': 'M5 12.5 L10 17 L19 7',
  'i-reloj': 'M12 3 A9 9 0 1 1 11.99 3 M12 7 V12 L15 14',
  'i-cerrar': 'M6 6 L18 18 M18 6 L6 18',
  'i-aviso': 'M12 3 L22 20 H2 Z M12 10 V14 M12 17 V17.01',
  'i-repetir': 'M4 9 A8 8 0 0 1 19 7 M20 3 V8 H15 M20 15 A8 8 0 0 1 5 17 M4 21 V16 H9',
};
function Icono({ id }: { id: keyof typeof TRAZOS }) {
  return (
    <svg className="sf-historial__icono" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <path d={TRAZOS[id]} />
    </svg>
  );
}

function Estado({ e }: { e: EstadoVista }) {
  return (
    <span className={`sf-historial__estado sf-historial__estado--${e.tono}`}>
      <Icono id={e.icono} />
      {e.texto}
    </span>
  );
}

function Personas({ v, ui }: { v: VistaFila; ui: UiHistorial }) {
  return (
    <span className="sf-historial__personas">
      {v.participantes.map((p) => (
        <ui.AvatarPersona key={p.agente_id} avatar={p.avatar} pequeno />
      ))}
      <Text type="supporting">{v.nombres}</Text>
    </span>
  );
}

function Rondas({ v, ui }: { v: VistaFila; ui: UiHistorial }) {
  // Cancelada sin ninguna ronda: «Preparando la mesa» (lo que dice la línea en la ronda 0) no es verdad aquí.
  if (v.rondas.ronda <= 0 && v.estado.texto === 'Cancelada') return <Text type="supporting">Sin rondas</Text>;
  return <ui.LineaRondas ronda={v.rondas.ronda} maxRondas={v.rondas.maxRondas} final={v.rondas.final} />;
}

const Fecha = ({ v }: { v: VistaFila }) => (
  <time className="sf-historial__fecha" dateTime={v.fechaIso}>
    {v.fecha}
  </time>
);

const Enlace = ({ v }: { v: VistaFila }) => (
  <a className="sf-historial__enlace" href={v.href}>
    {v.titulo}
  </a>
);

/** Escritorio (contenedor > 720 px): tabla semántica; el único enlace de cada fila es el título del plan. */
function Tabla({ filas, ui }: { filas: VistaFila[]; ui: UiHistorial }) {
  return (
    <table className="sf-historial__tabla">
      <caption className="sf-oculto">Quedadas de esta instalación, de la más reciente a la más antigua</caption>
      <thead>
        <tr>
          <th scope="col">Fecha</th>
          <th scope="col">Plan y quién se sentó</th>
          <th scope="col">Cómo acabó</th>
          <th scope="col">Rondas</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((v) => (
          <tr key={v.id}>
            <td>
              <Fecha v={v} />
            </td>
            <th scope="row">
              <span className="sf-historial__plan">
                <Enlace v={v} />
                <Personas v={v} ui={ui} />
              </span>
            </th>
            <td>
              <Estado e={v.estado} />
            </td>
            <td>
              <Rondas v={v} ui={ui} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Móvil: una tarjeta por quedada; el enlace del título se estira a toda la tarjeta. */
function Tarjetas({ filas, ui }: { filas: VistaFila[]; ui: UiHistorial }) {
  return (
    <ul className="sf-historial__tarjetas">
      {filas.map((v) => (
        <li key={v.id}>
          <article className="sf-historial__tarjeta" aria-labelledby={`historial-${v.id}`}>
            <Heading level={2} id={`historial-${v.id}`}>
              <Enlace v={v} />
            </Heading>
            <Fecha v={v} />
            <Personas v={v} ui={ui} />
            <Estado e={v.estado} />
            <Rondas v={v} ui={ui} />
          </article>
        </li>
      ))}
    </ul>
  );
}

/**
 * «Quedada rápida» del vacío: POST /api/quedadas/rapida (quedadaRapida de lib/api.ts) y a la mesa, con el mismo
 * comportamiento y textos que el botón de la portada (src/app/BotonesPortada.tsx). No importa BotonesPortada:
 * compartir ese módulo cambiaba el troceo de la portada y la sacaba de perf-budget.json.
 */
export const ERROR_RAPIDA = 'No hemos podido empezar la quedada. Prueba otra vez.';
function BotonRapida() {
  const [{ enviando, error }, setEstado] = useState<{ enviando: boolean; error: string | null }>({ enviando: false, error: null });
  async function empezar() {
    if (enviando) return;
    setEstado({ enviando: true, error: null });
    try {
      const r = await (await import('../../lib/api')).quedadaRapida();
      if (!r.ok) throw new Error('422');
      location.assign(`/mesa/${encodeURIComponent(r.id)}/`);
    } catch {
      setEstado({ enviando: false, error: ERROR_RAPIDA });
    }
  }
  return (
    <>
      <button type="button" className="sf-boton sf-boton--primario" aria-busy={enviando || undefined} onClick={() => void empezar()}>
        {enviando ? 'Empezando…' : 'Quedada rápida'}
      </button>
      {error ? (
        <p role="alert" className="sf-historial__error">
          <Icono id="i-aviso" />
          <span>{error}</span>
        </p>
      ) : null}
    </>
  );
}

const esqueletos = (
  <ul className="sf-historial__esqueletos" aria-busy="true" aria-label="Cargando el historial">
    {[0, 1, 2].map((i) => (
      <li key={i} className="sf-historial__esqueleto" aria-hidden="true">
        <span className="sf-esqueleto sf-esqueleto--linea sf-esqueleto--corta" />
        <span className="sf-esqueleto sf-esqueleto--linea" />
        <LineaRondas ronda={0} maxRondas={6} />
      </li>
    ))}
  </ul>
);

const cuenta = (n: number) => `${n} ${n === 1 ? 'quedada' : 'quedadas'} en esta instalación, de la más reciente a la más antigua.`;

export interface VistaHistorialProps {
  carga: CargaHistorial;
  onReintentar: () => void;
}

/**
 * Lo que pinta la isla, sin estado (docs/design/screens.yaml de main, /historial/):
 *   - loading: tres filas esqueleto con su mini línea de rondas en gris (aria-busy);
 *   - empty: la mesa con las sillas vacías, el texto literal y «Quedada rápida»;
 *   - error: icono, «No hemos podido cargar el historial.» y «Reintentar», que vuelve a cargar;
 *   - permissions: el organizador de la instalación local ve todas las quedadas;
 *   - keyboard: un enlace por fila (el título del plan); Tab las recorre y Enter abre la transcripción.
 * Se pintan las dos vistas y una container query deja ver una: la tabla por encima de 720 px de contenedor y
 * las tarjetas por debajo (la oculta, con display: none, sale del orden de Tab y del árbol accesible).
 * Guías de Modern Web Guidance: `responsive-table`, `card` (enlace estirado de una sola destinación) e
 * `interactions-in-complex-layouts`/`performance` (carga diferida de lo que no se ve al cargar).
 */
export function VistaHistorial({ carga, onReintentar }: VistaHistorialProps) {
  return (
    <Suspense>
      <Text type="supporting" as="p" hasTabularNumbers>
        {carga.tipo === 'lista' && carga.filas.length > 0
          ? cuenta(carga.filas.length)
          : 'Las quedadas de esta instalación, de la más reciente a la más antigua.'}
      </Text>
      {carga.tipo === 'cargando' ? (
        esqueletos
      ) : carga.tipo === 'error' ? (
        <div className="sf-aviso sf-historial__caja" role="alert">
          <p className="sf-historial__error">
            <Icono id="i-aviso" />
            <span>{TEXTO_ERROR}</span>
          </p>
          <button type="button" className="sf-boton" onClick={onReintentar}>
            <Icono id="i-repetir" />
            Reintentar
          </button>
        </div>
      ) : carga.filas.length === 0 ? (
        <div className="sf-vacio sf-historial__vacio sf-historial__caja">
          {/* Tablero y tres sillas vacías separadas de él, todas dentro del viewBox. */}
          <svg className="sf-historial__ilustracion" viewBox="0 8 192 120" aria-hidden="true" focusable="false">
            <circle className="sf-historial__silla" cx="40" cy="56" r="14" />
            <circle className="sf-historial__silla" cx="152" cy="56" r="14" />
            <circle className="sf-historial__silla" cx="96" cy="108" r="14" />
            <circle className="sf-historial__tablero" cx="96" cy="56" r="28" />
          </svg>
          <Text as="p">{TEXTO_VACIO}</Text>
          <BotonRapida />
        </div>
      ) : (
        <div className="sf-historial__lista">
          <Tabla filas={carga.filas} ui={carga.ui} />
          <Tarjetas filas={carga.filas} ui={carga.ui} />
        </div>
      )}
    </Suspense>
  );
}

/** Isla de /historial/: pide las quedadas al hidratar y vuelve a pedirlas con «Reintentar». */
export function HistorialIsla() {
  const [carga, setCarga] = useState<CargaHistorial>({ tipo: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    void cargarHistorial().then((c) => vivo && setCarga(c));
    return () => {
      vivo = false;
    };
  }, [intento]);

  const reintentar = useCallback(() => {
    setCarga({ tipo: 'cargando' });
    setIntento((n) => n + 1);
  }, []);

  return <VistaHistorial carga={carga} onReintentar={reintentar} />;
}
