'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import type { DatosAprobacion, DecisionVoto, LecturaAprobacion, QuedadaVista, ResultadoVotar, VotoEntrada } from '../../lib/api';
import { fraseFalta, TEXTO_LIMITE } from '../../lib/aprobacion';
import type { PlanFinal } from '../../lib/mesa-estado';
import type { FormMotivosProps } from '../../ui/FormMotivos';
import './aprobar.css';

// Mismo patrón que la mesa (src/app/mesa/MesaIsla.tsx): la ruta solo carga el estado de la isla.
// - Heading y Text (lo que pinta el esqueleto) con React.lazy dentro de <Suspense>: el HTML del build ya lo
//   trae y la hidratación lo conserva hasta que llega su chunk, sin salto de maquetación.
// - lib/api, el billete, el avatar y el formulario de motivos, con import() en paralelo al hidratar.
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const Text = lazy(() => import('@astryxdesign/core/Text').then((m) => ({ default: m.Text })));

const cargarLogica = () =>
  Promise.all([import('../../lib/api'), import('../../ui/Billete'), import('../../ui/Hilo'), import('../../ui/FormMotivos')]);

/**
 * Isla de /aprobar/<id>/ (docs/design/screens.yaml, /aprobar/id; docs/design/mockups/aprobar-id.html). Quien
 * vota llega con `/aprobar/<id>#t=<token>`:
 * - el token se lee del fragmento, se guarda solo en un ref (ni storage ni estado) y el fragmento se borra con
 *   history.replaceState en el mismo efecto, antes de cualquier fetch (no queda en el historial ni en la barra);
 * - viaja solo en `Authorization: Bearer` (lib/api.ts), nunca en la URL ni en el cuerpo;
 * - sin token, con uno manipulado o caducado, la vista es la del enlace no válido, sin ningún dato del plan.
 * Una columna de 480 px: «Votas por <agente>», el billete y «Me vale» / «No me vale» (con los motivos).
 */

/** Id de `/aprobar/<id>/`; null si la ruta no lo trae. */
export function idDeRutaAprobar(pathname: string): string | null {
  const m = /^\/aprobar\/([^/]+)\/?$/.exec(pathname);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]!);
  } catch {
    return null;
  }
}

const TOKEN = /^#t=([A-Za-z0-9_-]{1,256})$/;

interface LocationLike {
  pathname: string;
  search: string;
  hash: string;
}
interface HistoryLike {
  replaceState(data: unknown, unused: string, url: string): void;
}

/** Id y token del enlace. Borra el fragmento (sea cual sea) antes de devolver: aún no ha salido ningún fetch. */
export function leerFragmento(loc: LocationLike, hist: HistoryLike): { id: string | null; token: string | null } {
  const token = TOKEN.exec(loc.hash)?.[1] ?? null;
  if (loc.hash !== '') hist.replaceState(null, '', loc.pathname + loc.search);
  return { id: idDeRutaAprobar(loc.pathname), token };
}

/** Lo que necesita la isla de la API (inyectable en los tests). */
export interface ApiAprobar {
  leerAprobacion: (id: string, token: string) => Promise<LecturaAprobacion>;
  votarPorEnlace: (id: string, token: string, voto: VotoEntrada) => Promise<ResultadoVotar>;
  leerQuedada: (id: string) => Promise<QuedadaVista | null>;
}

type ConPlan = DatosAprobacion & { plan: PlanFinal };

export type Vista =
  | { tipo: 'cargando' }
  | { tipo: 'invalido' }
  | { tipo: 'error' }
  | { tipo: 'renegociando'; datos: DatosAprobacion }
  | { tipo: 'plan'; datos: ConPlan; frase: string; yaVoto: boolean; abierto: boolean; enviando: DecisionVoto | null; error: string | null }
  | { tipo: 'hecho'; datos: ConPlan; frase: string; decision: DecisionVoto };
export type VistaPlan = Extract<Vista, { tipo: 'plan' }>;

const ERROR_ENVIO = 'No hemos podido enviar tu voto. Prueba otra vez.';

/** Lee el enlace y decide qué se ve. Sin id o sin token no hace ningún fetch. */
export async function cargarVista(id: string | null, token: string | null, api: ApiAprobar): Promise<Vista> {
  if (!id || !token) return { tipo: 'invalido' };
  let r: LecturaAprobacion;
  try {
    r = await api.leerAprobacion(id, token);
  } catch {
    return { tipo: 'error' };
  }
  if (r.tipo === 'invalido') return { tipo: 'invalido' };
  const { datos } = r;
  if (datos.estado === 'negociando' || !datos.plan) return { tipo: 'renegociando', datos };
  const conPlan = datos as ConPlan;
  // Mejora opcional: quién ha dicho ya que le vale (lectura pública, sin token). Si falla, se omite.
  const q = datos.ya_voto ? null : await api.leerQuedada(id).catch(() => null);
  const frase = fraseFalta(q, datos.participante.agente_id, conPlan.plan.dia);
  return { tipo: 'plan', datos: conPlan, frase, yaVoto: datos.ya_voto, abierto: false, enviando: null, error: null };
}

/** Manda el voto y devuelve la vista siguiente. `no_vale` (el enlace o la quedada cambiaron) relee el enlace. */
export async function enviarVoto(v: VistaPlan, token: string, voto: VotoEntrada, api: ApiAprobar): Promise<Vista> {
  let r: ResultadoVotar;
  try {
    r = await api.votarPorEnlace(v.datos.id, token, voto);
  } catch {
    return { ...v, enviando: null, error: ERROR_ENVIO };
  }
  switch (r.tipo) {
    case 'ok':
      return { tipo: 'hecho', datos: v.datos, frase: v.frase, decision: voto.decision };
    case 'ya_voto':
      return { ...v, yaVoto: true, abierto: false, enviando: null, error: null };
    case 'sin_reaperturas':
      return { ...v, datos: { ...v.datos, puede_rechazar: false }, abierto: false, enviando: null, error: null };
    case 'errores':
      return { ...v, enviando: null, error: r.errores.map((e) => e.motivo).join(' ') || ERROR_ENVIO };
    default:
      return cargarVista(v.datos.id, token, api);
  }
}

export interface UiAprobar {
  TarjetaPlanFinal: ComponentType<{ plan: PlanFinal; ronda?: number; id?: string }>;
  AvatarPersona: ComponentType<{ avatar: string; pequeno?: boolean }>;
  FormMotivos: ComponentType<FormMotivosProps>;
}

export interface VistaAprobarProps {
  vista: Vista;
  ui: UiAprobar | null;
  onMeVale: () => void;
  onAlternarNo: () => void;
  onEnviarNo: (motivos: string[], comentario: string | null) => void;
  onReintentar?: () => void;
}

const ICONO_CHECK = (
  <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M5 12.5 L10 17 L19 7" />
  </svg>
);

/** Billete roto del enlace no válido: ningún dato del plan ni de quién vota. */
function vistaInvalida() {
  return (
    <section className="sf-aprobar__columna" aria-labelledby="aprobar-t">
      <Heading level={1} id="aprobar-t">
        Enlace no válido
      </Heading>
      <article className="sf-billete sf-billete--roto" aria-labelledby="aprobar-invalido">
        <svg className="sf-billete__roto" viewBox="0 0 120 64" aria-hidden="true" focusable="false">
          <path d="M4 10 H54 L48 20 L56 30 L48 40 L56 50 L50 58 H4 Z" />
          <path d="M64 6 H116 V54 H66 L60 44 L68 34 L60 24 L68 14 Z" transform="rotate(6 90 30)" />
        </svg>
        <p className="sf-billete__error" id="aprobar-invalido">
          <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M6 6 L18 18 M18 6 L6 18" />
          </svg>
          <span>Este enlace no vale: está caducado o mal copiado. Pide uno nuevo a quien organiza.</span>
        </p>
      </article>
    </section>
  );
}

/**
 * Vista sin estado de /aprobar: la isla le pasa la vista y los manejadores. Los textos son los de
 * docs/design/screens.yaml y el mockup aprobar-id.html.
 */
export function VistaAprobar({ vista, ui, onMeVale, onAlternarNo, onEnviarNo, onReintentar }: VistaAprobarProps) {
  if (vista.tipo === 'invalido') return vistaInvalida();
  if (vista.tipo === 'error')
    return (
      <section className="sf-aprobar__columna" aria-labelledby="aprobar-t">
        <Heading level={1} id="aprobar-t">
          Votas por…
        </Heading>
        <p className="sf-aprobar__alerta" role="alert">
          No hemos podido abrir el enlace. Revisa la conexión y prueba otra vez.
        </p>
        <button type="button" className="sf-boton" onClick={onReintentar}>
          Reintentar
        </button>
      </section>
    );

  const cargando = vista.tipo === 'cargando' || !ui;
  const datos = vista.tipo === 'cargando' ? null : vista.datos;
  const frase = vista.tipo === 'plan' || vista.tipo === 'hecho' ? vista.frase : null;
  const plan = vista.tipo === 'plan' || vista.tipo === 'hecho' ? vista.datos.plan : null;

  return (
    <section className="sf-aprobar__columna" aria-labelledby="aprobar-t" aria-busy={cargando || undefined}>
      <div className="sf-aprobar__persona">
        {ui && datos ? <ui.AvatarPersona avatar={datos.participante.avatar} /> : <span className="sf-esqueleto sf-esqueleto--avatar-lg" aria-hidden="true" />}
        <div className="sf-aprobar__quien">
          <Heading level={1} id="aprobar-t">
            {datos ? `Votas por ${datos.participante.nombre}` : 'Votas por…'}
          </Heading>
          <Text type="supporting" as="p">
            {frase ?? 'Sin cuenta: este enlace es tu voto.'}
          </Text>
        </div>
      </div>

      {vista.tipo === 'renegociando' ? (
        <p className="sf-aprobar__rotulo">Se está renegociando. Vuelve a abrir este enlace en un rato.</p>
      ) : ui && plan ? (
        <ui.TarjetaPlanFinal plan={plan} id="aprobar-billete" />
      ) : (
        <span className="sf-esqueleto sf-aprobar__esqueleto-billete" aria-hidden="true" />
      )}

      {vista.tipo === 'plan' || vista.tipo === 'hecho' ? votoPropio(vista, ui, onMeVale, onAlternarNo, onEnviarNo) : null}
    </section>
  );
}

/** «¿Te vale?»: los dos botones, el formulario de motivos y los avisos (hecho, ya votado, error, límite). */
function votoPropio(
  vista: VistaPlan | Extract<Vista, { tipo: 'hecho' }>,
  ui: UiAprobar | null,
  onMeVale: () => void,
  onAlternarNo: () => void,
  onEnviarNo: (motivos: string[], comentario: string | null) => void,
) {
  const hecho =
    vista.tipo === 'hecho'
      ? vista.decision === 'si'
        ? 'Hecho. Tu voto: me vale.'
        : 'Hecho. Tu voto: no me vale; tu agente vuelve a la mesa con tu motivo.'
      : '';
  const votar = vista.tipo === 'plan' && !vista.yaVoto;
  const enviando = vista.tipo === 'plan' && vista.enviando !== null;
  const limite = !vista.datos.puede_rechazar;
  return (
    <section className="sf-aprobar__voto" aria-labelledby="aprobar-voto-t" aria-busy={enviando || undefined}>
      <h2 className="sf-aprobar__subtitulo" id="aprobar-voto-t">
        ¿Te vale?
      </h2>
      {/* Región viva fija: el «Hecho» se anuncia al cambiar su texto. */}
      <p className="sf-aprobar__estado" role="status">
        {hecho ? (
          <>
            {ICONO_CHECK}
            <span>{hecho}</span>
          </>
        ) : null}
      </p>
      {vista.tipo === 'plan' && vista.yaVoto ? (
        <p className="sf-aprobar__aviso">
          {ICONO_CHECK}
          <span>Ya votaste esta versión del plan.</span>
        </p>
      ) : null}
      {votar ? (
        <>
          <div className="sf-aprobar__acciones">
            <button type="button" className="sf-boton sf-boton--primario sf-aprobar__boton" disabled={enviando} onClick={onMeVale}>
              {ICONO_CHECK}
              Me vale
            </button>
            <button
              type="button"
              className="sf-boton sf-aprobar__boton"
              aria-expanded={vista.abierto}
              aria-controls="aprobar-motivos"
              aria-describedby={limite ? 'aprobar-limite' : undefined}
              disabled={limite || enviando}
              onClick={onAlternarNo}
            >
              No me vale
            </button>
          </div>
          {limite ? (
            <p className="sf-aprobar__meta" id="aprobar-limite">
              {TEXTO_LIMITE}
            </p>
          ) : null}
          {vista.error ? (
            <p className="sf-aprobar__alerta" role="alert">
              {vista.error}
            </p>
          ) : null}
          {ui ? (
            <ui.FormMotivos id="aprobar-motivos" hidden={!vista.abierto || limite} enviando={vista.enviando === 'no'} onEnviar={onEnviarNo} />
          ) : null}
          <p className="sf-aprobar__meta">
            {`Reaperturas: ${vista.datos.reaperturas} de 2. Si no te vale, tu agente vuelve a la mesa con tu motivo.`}
          </p>
        </>
      ) : null}
    </section>
  );
}

type Ui = UiAprobar & { api: Awaited<ReturnType<typeof cargarLogica>>[0] };

export function AprobarIsla() {
  // undefined hasta el primer efecto; después, el id y el token del enlace (el token no sale de aquí).
  const fragmento = useRef<{ id: string | null; token: string | null } | undefined>(undefined);
  const [vista, setVista] = useState<Vista>({ tipo: 'cargando' });
  const [ui, setUi] = useState<Ui | null>(null);
  const [intento, setIntento] = useState(0);

  const apiDe = useCallback(
    (u: Ui): ApiAprobar => ({ leerAprobacion: u.api.leerAprobacion, votarPorEnlace: u.api.votarPorEnlace, leerQuedada: u.api.leerQuedada }),
    [],
  );

  useEffect(() => {
    // Antes de cualquier fetch: leer el token y borrar el fragmento de la barra y del historial. El ref
    // sobrevive al doble efecto de StrictMode, así que el fragmento ya borrado no deja sin token.
    fragmento.current ??= leerFragmento(window.location, window.history);
    const { id, token } = fragmento.current;
    let vivo = true;
    // Los chunks traen también los estilos del billete roto y del voto; sin token no sale ningún fetch.
    cargarLogica()
      .then(async ([api, billete, hilo, motivos]) => {
        const u: Ui = { api, TarjetaPlanFinal: billete.TarjetaPlanFinal, AvatarPersona: hilo.AvatarPersona, FormMotivos: motivos.FormMotivos };
        const v = await cargarVista(id, token, apiDe(u));
        if (!vivo) return;
        setUi(u);
        setVista(v);
      })
      .catch(() => vivo && setVista({ tipo: 'error' }));
    return () => {
      vivo = false;
    };
  }, [intento, apiDe]);

  const votar = useCallback(
    (voto: VotoEntrada) => {
      const token = fragmento.current?.token;
      if (!ui || !token || vista.tipo !== 'plan' || vista.enviando) return;
      const enVuelo: VistaPlan = { ...vista, enviando: voto.decision, error: null };
      setVista(enVuelo);
      void enviarVoto(enVuelo, token, voto, apiDe(ui)).then(setVista);
    },
    [ui, vista, apiDe],
  );

  return (
    <Suspense>
      <VistaAprobar
        vista={vista}
        ui={ui}
        onMeVale={() => votar({ decision: 'si' })}
        onAlternarNo={() => setVista((v) => (v.tipo === 'plan' ? { ...v, abierto: !v.abierto } : v))}
        onEnviarNo={(motivos, comentario) => votar({ decision: 'no', motivos, comentario })}
        onReintentar={() => {
          setVista({ tipo: 'cargando' });
          setIntento((n) => n + 1);
        }}
      />
    </Suspense>
  );
}
