'use client';

import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { crearQuedada, listarAgentes, proximosFines, type AgenteResumen } from '../../lib/api';
import './nueva.css';

// La ruta solo carga el estado de la isla (perf-budget.json). Heading y Text de Astryx (imports directos) van
// con React.lazy dentro de <Suspense>: el HTML del build los sigue pintando y la hidratación lo conserva hasta
// que llega su chunk, que reutiliza el que ya carga el marco en vez de duplicarlo dentro de la isla. El avatar
// (src/ui/Hilo.tsx) solo se pinta cuando llegan los agentes; mientras llega su chunk, su hueco lo ocupa un
// esqueleto del mismo tamaño.
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const Text = lazy(() => import('@astryxdesign/core/Text').then((m) => ({ default: m.Text })));
const AvatarPersona = lazy(() => import('../../ui/Hilo').then((m) => ({ default: m.AvatarPersona })));

/**
 * Isla de «Nueva quedada» (docs/design/screens.yaml, /nueva/): elegir 2 o 3 agentes y el fin de semana y
 * empezar. Cada tarjeta de agente es una casilla nativa con su etiqueta (Espacio marca), los fines de semana un
 * grupo de radios (flechas) y «Empezar» un botón de envío (Enter). La selección se conserva si falla.
 *
 * SelectableCard y Button de Astryx 0.7.16 existen, pero su CSS (~8 KB tras la purga) y su JS dejaban todas
 * las rutas por encima de perf-budget.json; los controles nativos con clases `sf-*` dan el mismo teclado
 * (casilla: Espacio; radios: flechas; envío: Enter) sin ese peso. «Empezar» usa aria-disabled para seguir
 * siendo enfocable y anunciar por qué no se puede pulsar (el contador va en aria-describedby).
 */

/** Validación de la selección: 2 o 3 agentes. Pura, para el contador y para «Empezar». */
export function estadoSeleccion(n: number): { valida: boolean; texto: string } {
  return n >= 2 && n <= 3 ? { valida: true, texto: `${n} de 3 elegidos` } : { valida: false, texto: `Elige 2 o 3 agentes (llevas ${n})` };
}

const TONO: Record<string, string> = {
  entusiasta: 'La entusiasta',
  perezoso: 'El del sofá',
  ahorrador: 'La de presupuesto ajustado',
  aventurero: 'El aventurero',
  neutro: 'Sin manías',
};

const CHIP = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
/** «sáb, 5 dic» de un sábado YYYY-MM-DD (fecha civil: se formatea en UTC para no cambiar de día). */
const etiquetaFinde = (iso: string) => CHIP.format(new Date(`${iso}T12:00:00Z`));

type Carga = { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'lista'; agentes: AgenteResumen[]; fines: string[] };

const ERROR_EMPEZAR = 'No hemos podido empezar la quedada. Prueba otra vez.';

export function NuevaIsla() {
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [sabado, setSabado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    setCarga({ tipo: 'cargando' });
    Promise.all([listarAgentes(), proximosFines()])
      .then(([agentes, fines]) => {
        setCarga({ tipo: 'lista', agentes, fines });
        setSabado((s) => s ?? fines[0] ?? null);
      })
      .catch(() => setCarga({ tipo: 'error' }));
  }, []);
  useEffect(cargar, [cargar]);

  const seleccion = estadoSeleccion(elegidos.length);
  const puedeEmpezar = seleccion.valida && sabado !== null && !enviando;

  const alternar = (id: string, marcado: boolean) =>
    setElegidos((xs) => (marcado ? (xs.includes(id) ? xs : [...xs, id]) : xs.filter((x) => x !== id)));

  async function empezar(e: FormEvent) {
    e.preventDefault();
    if (!puedeEmpezar || !sabado) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await crearQuedada(elegidos, sabado);
      if (r.ok) {
        location.assign(`/mesa/${encodeURIComponent(r.id)}/`);
        return;
      }
      setError(ERROR_EMPEZAR);
    } catch {
      setError(ERROR_EMPEZAR);
    }
    setEnviando(false);
  }

  return (
    <Suspense>
      <section className="sf-pagina" aria-labelledby="nueva-t">
        <Heading level={1} id="nueva-t">
          Nueva quedada
        </Heading>
        <Text as="p">Elige quién se sienta a la mesa y para qué fin de semana. Ellos negocian; vosotros solo decís si os vale.</Text>
        <form className="sf-nueva" onSubmit={empezar} noValidate>
          <fieldset className="sf-elegir" aria-describedby="nueva-contador">
            <legend>¿Quiénes van a la mesa?</legend>
            {carga.tipo === 'cargando' ? (
              <ul className="sf-elegir__rejilla sf-elegir--cargando" aria-busy="true" aria-label="Cargando agentes">
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="sf-elegir__esqueleto" aria-hidden="true">
                    <span className="sf-esqueleto sf-esqueleto--avatar" />
                    <span className="sf-esqueleto sf-esqueleto--linea" />
                  </li>
                ))}
              </ul>
            ) : carga.tipo === 'error' ? (
              <div className="sf-aviso" role="alert">
                <Text as="p">No hemos podido cargar los agentes. Prueba otra vez.</Text>
                <button type="button" className="sf-boton" onClick={cargar}>
                  Reintentar
                </button>
              </div>
            ) : carga.agentes.length === 0 ? (
              <div className="sf-vacio">
                <Text as="p">No hay agentes. Restaura los de ejemplo o crea uno.</Text>
                <a className="sf-enlace-boton" href="/agentes/nuevo/">
                  Crear agente
                </a>
              </div>
            ) : (
              <ul className="sf-elegir__rejilla">
                {carga.agentes.map((a) => (
                  <li key={a.id}>
                    <label className="sf-elegir__agente">
                      <input
                        type="checkbox"
                        name="agentes"
                        value={a.id}
                        checked={elegidos.includes(a.id)}
                        onChange={(e) => alternar(a.id, e.currentTarget.checked)}
                      />
                      <Suspense fallback={<span className="sf-esqueleto sf-esqueleto--avatar" aria-hidden="true" />}>
                        <AvatarPersona avatar={a.avatar} />
                      </Suspense>
                      <span className="sf-elegir__texto">
                        <Text weight="bold">{a.nombre}</Text>
                        <Text type="supporting">{TONO[a.tono] ?? a.tono}</Text>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          <fieldset className="sf-fines">
            <legend>¿Qué fin de semana?</legend>
            <div className="sf-chips">
              {carga.tipo === 'lista'
                ? carga.fines.map((f, i) => (
                    <label key={f} className="sf-chip">
                      <input type="radio" name="sabado" value={f} checked={sabado === f} onChange={() => setSabado(f)} />
                      <span>{i === 0 ? `Este finde (${etiquetaFinde(f)})` : etiquetaFinde(f)}</span>
                    </label>
                  ))
                : [0, 1, 2, 3].map((i) => <span key={i} className="sf-chip sf-chip--esqueleto sf-esqueleto" aria-hidden="true" />)}
            </div>
          </fieldset>

          <div className="sf-barra">
            {error ? (
              <p className="sf-barra__error" role="alert">
                {error}
              </p>
            ) : null}
            <p id="nueva-contador" className={`sf-barra__estado${seleccion.valida ? '' : ' sf-barra__estado--falta'}`} aria-live="polite">
              {seleccion.texto}
            </p>
            <button type="submit" className="sf-boton sf-boton--primario" aria-disabled={!puedeEmpezar} aria-describedby="nueva-contador" aria-busy={enviando}>
              {enviando ? 'Empezando…' : 'Empezar'}
            </button>
          </div>
        </form>
      </section>
    </Suspense>
  );
}
