'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { borrarAgente, listarAgentes, restaurarAgente, type AgenteResumen } from '../../lib/api';
import { DialogoBorrar, TarjetaPersona } from '../../ui/TarjetaPersona';
import './agentes.css';

// Mismo patrón que src/app/nueva/NuevaIsla.tsx (perf-budget.json): Heading, Text y el avatar con React.lazy;
// el HTML del build los pinta y la hidratación lo conserva hasta que llega su chunk.
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const Text = lazy(() => import('@astryxdesign/core/Text').then((m) => ({ default: m.Text })));
const AvatarPersona = lazy(() => import('../../ui/Hilo').then((m) => ({ default: m.AvatarPersona })));

/**
 * Isla de «Mis agentes» (docs/design/screens.yaml de main, revisión 28b2787b0f6201b67f62390efc844413524a3540,
 * /agentes/; sin mockup en docs/design/mockups). Rejilla de TarjetaPersona (1 columna en móvil, 3 en
 * escritorio) con sus estados:
 *   - loading: 4 tarjetas esqueleto con avatar circular (aria-busy);
 *   - empty (sin propios; los de ejemplo siguen): la mesa con una silla libre y «Crear agente»;
 *   - error: «No hemos podido cargar tus agentes.» con «Reintentar»;
 *   - permissions: edita todos, restaura los de ejemplo y borra solo los propios;
 *   - keyboard: Tab por cada tarjeta y sus acciones; el <dialog> de borrar atrapa el foco y Esc lo cierra.
 * Lo que pasa (restaurado, borrado, fallo) se anuncia en una región viva.
 */

type Carga = { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'lista'; agentes: AgenteResumen[] };

/** Ilustración del vacío: el velador visto desde arriba con dos sillas ocupadas y una libre (SVG propio). */
function MesaSillaLibre() {
  return (
    <svg className="sf-mesa-vacia" viewBox="0 0 120 96" aria-hidden="true" focusable="false">
      <circle className="sf-mesa-vacia__silla" cx="24" cy="30" r="12" />
      <circle className="sf-mesa-vacia__silla" cx="96" cy="30" r="12" />
      <circle className="sf-mesa-vacia__silla sf-mesa-vacia__silla--libre" cx="60" cy="82" r="12" />
      <circle className="sf-mesa-vacia__velador" cx="60" cy="44" r="26" />
    </svg>
  );
}

export function AgentesIsla() {
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aBorrar, setABorrar] = useState<AgenteResumen | null>(null);
  const crear = useRef<HTMLAnchorElement>(null);

  const cargar = useCallback((inicial = true) => {
    if (inicial) setCarga({ tipo: 'cargando' });
    return listarAgentes()
      .then((agentes) => setCarga({ tipo: 'lista', agentes }))
      .catch(() => setCarga({ tipo: 'error' }));
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function restaurar(a: AgenteResumen) {
    setOcupado(a.id);
    try {
      const r = await restaurarAgente(a.id);
      setAviso(r.ok ? `Restaurado: ${r.agente.personalidad.nombre} vuelve a su versión original.` : 'Este agente ya no se puede restaurar.');
      await cargar(false);
    } catch {
      setAviso('No se ha restaurado. Revisa la conexión y vuelve a pulsar Restaurar.');
    }
    setOcupado(null);
  }

  async function cerrarDialogo(confirmado: boolean) {
    const a = aBorrar;
    setABorrar(null);
    if (!confirmado || !a) return;
    setOcupado(a.id);
    try {
      const r = await borrarAgente(a.id);
      setAviso(r.ok || r.motivo === 'no_existe' ? `Borrado: ${a.nombre}. Las quedadas pasadas no cambian.` : 'Los agentes de ejemplo no se borran: puedes restaurarlos.');
      await cargar(false);
      // Su tarjeta ya no está: el foco pasa a «Crear agente», arriba.
      crear.current?.focus();
    } catch {
      setAviso('No se ha borrado. Revisa la conexión y vuelve a pulsar Borrar.');
    }
    setOcupado(null);
  }

  const propios = carga.tipo === 'lista' ? carga.agentes.filter((a) => a.origen === 'propio').length : 0;

  return (
    <Suspense>
      <section className="sf-pagina sf-agentes" aria-labelledby="agentes-t">
        <div className="sf-agentes__cabeza">
          <Heading level={1} id="agentes-t">
            Mis agentes
          </Heading>
          <a ref={crear} className="sf-enlace-boton sf-boton--primario" href="/agentes/nuevo/">
            Crear agente
          </a>
        </div>
        <Text as="p">Los personajes que se sientan a la mesa. Edita cualquiera; los de ejemplo vuelven a su versión con «Restaurar».</Text>
        <p className="sf-agentes__aviso" role="status">
          {aviso}
        </p>

        {carga.tipo === 'cargando' ? (
          <ul className="sf-agentes__rejilla" aria-busy="true" aria-label="Cargando agentes">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="sf-persona sf-persona--esqueleto" aria-hidden="true">
                <span className="sf-esqueleto sf-esqueleto--avatar" />
                <span className="sf-esqueleto sf-esqueleto--linea" />
                <span className="sf-esqueleto sf-esqueleto--linea sf-esqueleto--corta" />
              </li>
            ))}
          </ul>
        ) : carga.tipo === 'error' ? (
          <div className="sf-aviso" role="alert">
            <Text as="p">No hemos podido cargar tus agentes.</Text>
            <button type="button" className="sf-boton" onClick={() => void cargar()}>
              Reintentar
            </button>
          </div>
        ) : (
          <>
            {propios === 0 ? (
              <div className="sf-vacio sf-agentes__vacio">
                <MesaSillaLibre />
                <Text as="p">Aún no tienes agente propio. Copia a uno de estos y cambia 3 cosas.</Text>
                <a className="sf-enlace-boton" href="/agentes/nuevo/">
                  Crear agente
                </a>
              </div>
            ) : null}
            <ul className="sf-agentes__rejilla">
              {carga.agentes.map((a) => (
                <li key={a.id}>
                  <TarjetaPersona
                    agente={a}
                    avatar={
                      <Suspense fallback={<span className="sf-esqueleto sf-esqueleto--avatar" aria-hidden="true" />}>
                        <AvatarPersona avatar={a.avatar} />
                      </Suspense>
                    }
                    ocupado={ocupado === a.id}
                    onRestaurar={() => void restaurar(a)}
                    onBorrar={() => setABorrar(a)}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        <DialogoBorrar nombre={aBorrar?.nombre ?? null} onCerrar={(c) => void cerrarDialogo(c)} />
      </section>
    </Suspense>
  );
}
