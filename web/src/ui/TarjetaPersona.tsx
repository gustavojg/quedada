'use client';

import { lazy, useEffect, useRef, type ReactNode } from 'react';
import type { AgenteResumen } from '../lib/api';
import { TEXTO_TONO, type TonoEntrada } from '../lib/agente';
import './tarjetapersona.css';

// Mismo patrón que src/app/nueva/NuevaIsla.tsx: Heading y Text de Astryx con React.lazy para reutilizar el
// chunk del marco en vez de duplicarlo en la isla (perf-budget.json). Quien pinta la tarjeta pone el <Suspense>.
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const Text = lazy(() => import('@astryxdesign/core/Text').then((m) => ({ default: m.Text })));

/**
 * Tarjeta de un personaje en «Mis agentes» (brain/design.md, «Componentes» y «Patrones de pantalla»; tarjetas
 * con el rol junto al nombre, de Friday de Purrweb). Avatar, una franja de su color sin texto encima (el color
 * de un agente nunca lleva texto; la franja es un SVG decorativo), nombre, tono en texto, el resumen en mono,
 * «Ejemplo» o «Tuyo» en texto y las acciones terciarias:
 *   - «Editar» (enlace a /agentes/<id>/) para todos;
 *   - «Restaurar» solo en los de ejemplo;
 *   - «Borrar» solo en los propios (en los de ejemplo no existe en el DOM).
 * Sin estado: la pinta la isla de /agentes/ (src/app/agentes/AgentesIsla.tsx) con lazy cuando llegan los
 * datos, así que lleva 'use client' y está en la lista blanca de islas (src/setup.test.ts). El avatar llega
 * por prop para que la isla lo cargue con lazy (vive en src/ui/Hilo.tsx). Estilos en ./tarjetapersona.css,
 * que viaja con este chunk (solo tokens); «Ejemplo»/«Tuyo» usa `.sf-origen` de src/app/agentes/agentes.css.
 */
export interface TarjetaPersonaProps {
  agente: AgenteResumen;
  avatar: ReactNode;
  onRestaurar: () => void;
  /** Recibe el botón que lo pide (el foco vuelve ahí si se cancela). */
  onBorrar: (boton: HTMLButtonElement) => void;
  /** Acción en curso: los botones lo anuncian con aria-busy. */
  ocupado?: boolean;
}

export function TarjetaPersona({ agente: a, avatar, onRestaurar, onBorrar, ocupado = false }: TarjetaPersonaProps) {
  const idNombre = `persona-${a.id}`;
  const ejemplo = a.origen === 'ejemplo';
  return (
    <article className="sf-persona" aria-labelledby={idNombre}>
      <svg className="sf-persona__franja" aria-hidden="true" focusable="false" viewBox="0 0 100 4" preserveAspectRatio="none">
        <rect width="100" height="4" fill={a.color} />
      </svg>
      <div className="sf-persona__cabeza">
        {avatar}
        <div className="sf-persona__quien">
          <Heading level={2} id={idNombre}>
            {a.nombre}
          </Heading>
          <Text type="supporting">{TEXTO_TONO[a.tono as TonoEntrada] ?? a.tono}</Text>
        </div>
        <p className={`sf-origen${ejemplo ? '' : ' sf-origen--tuyo'}`}>{ejemplo ? 'Ejemplo' : 'Tuyo'}</p>
      </div>
      <p className="sf-persona__resumen">{a.resumen}</p>
      <div className="sf-persona__acciones">
        <a className="sf-enlace-boton sf-boton--terciario" href={`/agentes/${encodeURIComponent(a.id)}/`}>
          Editar<span className="sf-oculto"> a {a.nombre}</span>
        </a>
        {ejemplo ? (
          <button type="button" className="sf-boton sf-boton--terciario" onClick={onRestaurar} aria-busy={ocupado}>
            Restaurar<span className="sf-oculto"> a {a.nombre}</span>
          </button>
        ) : (
          <button type="button" className="sf-boton sf-boton--terciario" onClick={(e) => onBorrar(e.currentTarget)} aria-busy={ocupado}>
            Borrar<span className="sf-oculto"> a {a.nombre}</span>
          </button>
        )}
      </div>
    </article>
  );
}

/**
 * Vacío de «Mis agentes» cuando no hay propios (los de ejemplo siguen debajo): el velador visto desde arriba
 * con dos sillas ocupadas y una libre (SVG propio, sin fotos) y «Crear agente» como enlace secundario.
 */
export function VacioPropios({ texto }: { texto: ReactNode }) {
  return (
    <div className="sf-vacio sf-agentes__vacio">
      <svg className="sf-mesa-vacia" viewBox="0 0 120 96" aria-hidden="true" focusable="false">
        <circle className="sf-mesa-vacia__silla" cx="24" cy="30" r="12" />
        <circle className="sf-mesa-vacia__silla" cx="96" cy="30" r="12" />
        <circle className="sf-mesa-vacia__silla sf-mesa-vacia__silla--libre" cx="60" cy="82" r="12" />
        <circle className="sf-mesa-vacia__velador" cx="60" cy="44" r="26" />
      </svg>
      {texto}
      <a className="sf-enlace-boton" href="/agentes/nuevo/">
        Crear agente
      </a>
    </div>
  );
}

export interface DialogoBorrarProps {
  /** Nombre del agente a borrar; null con el diálogo cerrado. */
  nombre: string | null;
  /** Se llama al cerrarse: `true` si se ha pulsado «Borrar»; Esc o «Cancelar» dan `false`. */
  onCerrar: (confirmado: boolean) => void;
}

/**
 * Confirmación de borrar (docs/design/screens.yaml, /agentes/: «¿Borrar a Pepa? Las quedadas pasadas no
 * cambian.»). <dialog> nativo abierto con showModal(): el navegador atrapa el foco, Esc lo cierra y el foco
 * vuelve al botón que lo abrió (guía `dialog` de Modern Web Guidance; sin role="dialog", aria-modal ni trampa
 * de foco propia). Los botones van en <form method="dialog">; el foco empieza en «Cancelar», la acción segura.
 */
export function DialogoBorrar({ nombre, onCerrar }: DialogoBorrarProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (nombre !== null && !d.open) d.showModal();
    if (nombre === null && d.open) d.close();
  }, [nombre]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const alCerrar = () => {
      const confirmado = d.returnValue === 'borrar';
      d.returnValue = '';
      cerrar.current(confirmado);
    };
    d.addEventListener('close', alCerrar);
    return () => d.removeEventListener('close', alCerrar);
  }, []);

  return (
    <dialog ref={ref} className="sf-dialogo" aria-labelledby="borrar-t" aria-describedby="borrar-d">
      <h2 id="borrar-t" className="sf-dialogo__titulo">
        {`¿Borrar a ${nombre ?? ''}?`}
      </h2>
      <p id="borrar-d">Las quedadas pasadas no cambian.</p>
      <form method="dialog" className="sf-dialogo__botones">
        {/* Primero en el DOM: showModal() le da el foco (React no pinta el atributo autofocus en cliente). */}
        <button type="submit" value="cancelar" className="sf-boton">
          Cancelar
        </button>
        <button type="submit" value="borrar" className="sf-boton sf-boton--peligro">
          Borrar
        </button>
      </form>
    </dialog>
  );
}
