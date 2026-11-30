'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { AgenteEntrada } from '../../../lib/agente';
import type { FichaAgente } from '../../../lib/api';
import '../agentes.css';

// Patrón de src/app/nueva/NuevaIsla.tsx (perf-budget.json): Heading, Text, FormAgente y el diálogo de borrar
// con React.lazy, y el cliente de la API con import() (como src/app/BotonesPortada.tsx).
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const Text = lazy(() => import('@astryxdesign/core/Text').then((m) => ({ default: m.Text })));
const FormAgente = lazy(() => import('../../../ui/FormAgente').then((m) => ({ default: m.FormAgente })));
const DialogoBorrar = lazy(() => import('../../../ui/TarjetaPersona').then((m) => ({ default: m.DialogoBorrar })));
const api = () => import('../../../lib/api');

/** Id de `/agentes/<id>/` (un único segmento); null si falta o hay más de uno. Pura, para el test. */
export function idDeRutaAgente(pathname: string): string | null {
  const m = /^\/agentes\/([^/]+)\/?$/.exec(pathname);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]!);
  } catch {
    return null;
  }
}

/**
 * Isla de «Editar agente» (/agentes/<id>/, servida por el shell agentes/editar/index.html de src/shells.ts).
 * Carga la ficha y pinta FormAgente completo con «Guardar cambios». Si es de ejemplo, «Restaurar original»
 * (vuelve a su versión de content/personas); si es propio, «Borrar» con el mismo <dialog> de confirmación que
 * «Mis agentes». Si no existe, «Este agente ya no existe.» con enlace a /agentes/. Las quedadas empezadas no
 * cambian: llevan su persona congelada.
 */

type Carga = { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'no_existe' } | { tipo: 'lista'; ficha: FichaAgente };

const entrada = (f: FichaAgente): AgenteEntrada => structuredClone({ personalidad: f.personalidad, preferencias: f.preferencias });

export function EditarAgenteIsla() {
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [valor, setValor] = useState<AgenteEntrada | null>(null);
  const [version, setVersion] = useState(0);
  const [tiposPlan, setTiposPlan] = useState<string[]>([]);
  const [aviso, setAviso] = useState('');
  const [borrando, setBorrando] = useState(false);
  const id = useRef<string | null>(null);

  const mostrar = (ficha: FichaAgente) => {
    setCarga({ tipo: 'lista', ficha });
    setValor(entrada(ficha));
    setVersion((v) => v + 1);
  };

  const cargar = useCallback(() => {
    id.current = idDeRutaAgente(location.pathname);
    if (!id.current) return setCarga({ tipo: 'no_existe' });
    setCarga({ tipo: 'cargando' });
    const ruta = id.current;
    api()
      .then((m) => m.leerAgente(ruta))
      .then((f) => (f ? mostrar(f) : setCarga({ tipo: 'no_existe' })))
      .catch(() => setCarga({ tipo: 'error' }));
    api()
      .then((m) => m.leerCatalogoLineasRojas())
      .then((c) => setTiposPlan(c.tipos_plan))
      .catch(() => setTiposPlan([]));
  }, []);
  useEffect(cargar, [cargar]);

  async function guardar(v: AgenteEntrada) {
    if (!id.current) return null;
    const { plantilla: _, ...cuerpo } = v;
    const r = await (await api()).guardarAgente(id.current, cuerpo);
    if (r.ok) {
      setCarga({ tipo: 'lista', ficha: r.agente });
      setAviso(`Guardado: ${r.agente.personalidad.nombre}. Las quedadas ya empezadas no cambian.`);
      return null;
    }
    if ('errores' in r) return r.errores;
    setCarga({ tipo: 'no_existe' });
    return null;
  }

  async function restaurar() {
    if (!id.current) return;
    try {
      const r = await (await api()).restaurarAgente(id.current);
      if (r.ok) {
        mostrar(r.agente);
        setAviso(`Restaurado: ${r.agente.personalidad.nombre} vuelve a su versión original.`);
      } else if (r.motivo === 'no_existe') setCarga({ tipo: 'no_existe' });
    } catch {
      setAviso('No se ha restaurado. Revisa la conexión y vuelve a pulsar «Restaurar original».');
    }
  }

  async function cerrarDialogo(confirmado: boolean) {
    setBorrando(false);
    if (!confirmado || !id.current) return;
    try {
      const r = await (await api()).borrarAgente(id.current);
      if (r.ok || r.motivo === 'no_existe') location.assign('/agentes/');
      else setAviso('Los agentes de ejemplo no se borran: puedes restaurarlos.');
    } catch {
      setAviso('No se ha borrado. Revisa la conexión y vuelve a pulsar Borrar.');
    }
  }

  const ficha = carga.tipo === 'lista' ? carga.ficha : null;

  return (
    <Suspense>
      <section className="sf-pagina sf-crear" aria-labelledby="editar-t">
        <div className="sf-agentes__cabeza">
          <Heading level={1} id="editar-t">
            {ficha ? `Editar a ${ficha.personalidad.nombre}` : 'Editar agente'}
          </Heading>
          {ficha ? (
            <p className={`sf-origen${ficha.origen === 'propio' ? ' sf-origen--tuyo' : ''}`}>{ficha.origen === 'ejemplo' ? 'Ejemplo' : 'Tuyo'}</p>
          ) : null}
        </div>
        <p className="sf-agentes__aviso" role="status">
          {aviso}
        </p>

        {carga.tipo === 'cargando' ? (
          <div className="sf-crear__cargando" aria-busy="true" aria-label="Cargando el agente">
            <span className="sf-esqueleto sf-esqueleto--avatar" />
            <span className="sf-esqueleto sf-esqueleto--linea" />
            <span className="sf-esqueleto sf-esqueleto--linea sf-esqueleto--corta" />
          </div>
        ) : carga.tipo === 'error' ? (
          <div className="sf-aviso" role="alert">
            <Text as="p">No hemos podido cargar este agente.</Text>
            <button type="button" className="sf-boton" onClick={cargar}>
              Reintentar
            </button>
          </div>
        ) : carga.tipo === 'no_existe' ? (
          <div className="sf-vacio">
            <Text as="p">Este agente ya no existe.</Text>
            <a className="sf-enlace-boton" href="/agentes/">
              Volver a Mis agentes
            </a>
          </div>
        ) : valor && ficha ? (
          <Suspense fallback={<span className="sf-esqueleto sf-esqueleto--linea" aria-busy="true" />}>
            <FormAgente
              key={version}
              modo="completo"
              valor={valor}
              onCambio={setValor}
              onGuardar={guardar}
              tiposPlan={tiposPlan}
              textoGuardar="Guardar cambios"
              acciones={
                ficha.origen === 'ejemplo' ? (
                  <button type="button" className="sf-boton sf-boton--terciario" onClick={() => void restaurar()}>
                    Restaurar original
                  </button>
                ) : (
                  <button type="button" className="sf-boton sf-boton--terciario" onClick={() => setBorrando(true)}>
                    Borrar
                  </button>
                )
              }
            />
          </Suspense>
        ) : null}
        {ficha?.origen === 'propio' ? (
          <Suspense fallback={null}>
            <DialogoBorrar nombre={borrando ? ficha.personalidad.nombre : null} onCerrar={(c) => void cerrarDialogo(c)} />
          </Suspense>
        ) : null}
      </section>
    </Suspense>
  );
}
