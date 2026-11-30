'use client';

// Composición de la mesa: la pide src/app/mesa/MesaIsla.tsx con import() junto a EstadoAprobacion.
import { useCallback, useEffect, useRef, useState } from 'react';
import './aprobacion.css';
import { generarEnlaces, type Fetch, type QuedadaVista } from '../lib/api';
import { borrarEnlaces, guardarEnlaces, leerEnlaces, type Enlace } from '../lib/aprobacion';

/**
 * Enlaces para votar desde el móvil (docs/design/mockups/mesa-id.html, `.enlaces`; ADR 0004). «Generar
 * enlaces» pide uno por agente (POST /api/quedadas/<id>/enlaces; invalida los anteriores) y cada fila lleva
 * «Copiar enlace» con el Async Clipboard API (guía «copy-button» de Modern Web Guidance: aviso en una región
 * viva fuera del botón y, si falla, la URL en un campo de solo lectura para copiarla a mano).
 *
 * Los tokens viven solo en la respuesta de /enlaces y en el sessionStorage de esta pestaña
 * (`quedada:enlaces:<id>`): la URL no se pinta en la página (salvo en el campo de respaldo), no va a SSE, al
 * estado de la mesa ni a ningún log. Se borran al cambiar la versión del plan (reapertura) o al cerrarse.
 */

interface Portapapeles {
  writeText(texto: string): Promise<void>;
}

/** Pide enlaces nuevos y los guarda en el almacén de la pestaña. */
export async function generarYGuardar(id: string, storage: Storage | null, f?: Fetch): Promise<Enlace[]> {
  const enlaces = await generarEnlaces(id, f);
  if (storage) guardarEnlaces(storage, id, enlaces);
  return enlaces;
}

/** true si se copió la URL exacta; false si no hay portapapeles o lo deniega. */
export async function copiarEnlace(enlace: Enlace, clipboard: Portapapeles | undefined): Promise<boolean> {
  try {
    if (!clipboard) return false;
    await clipboard.writeText(enlace.url);
    return true;
  } catch {
    return false;
  }
}

export interface VistaEnlacesProps {
  enlaces: readonly Enlace[] | null;
  generando: boolean;
  error: string | null;
  /** Agente cuyo enlace se acaba de copiar. */
  copiado: string | null;
  /** Agente cuyo enlace no se pudo copiar: se enseña su URL para copiarla a mano. */
  fallo: string | null;
  onGenerar: () => void;
  onCopiar: (enlace: Enlace) => void;
}

const ICONO_COPIAR = (
  <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M8 8 H20 V20 H8 Z M4 16 V6 A2 2 0 0 1 6 4 H16" />
  </svg>
);

/** Vista sin estado de los enlaces. */
export function VistaEnlaces({ enlaces, generando, error, copiado, fallo, onGenerar, onCopiar }: VistaEnlacesProps) {
  return (
    <section className="sf-enlaces" aria-labelledby="enlaces-t" aria-busy={generando || undefined}>
      <h2 className="sf-enlaces__titulo" id="enlaces-t">
        Enlaces para votar desde el móvil
      </h2>
      <p className="sf-aprobacion__meta" id="enlaces-aviso">
        Un enlace por agente para mandárselo a su dueño. Generar enlaces nuevos invalida los anteriores.
      </p>
      <button type="button" className="sf-boton" aria-describedby="enlaces-aviso" disabled={generando} onClick={onGenerar}>
        {enlaces?.length ? 'Generar enlaces nuevos' : 'Generar enlaces'}
      </button>
      {error ? (
        <p className="sf-aprobacion__alerta" role="alert">
          {error}
        </p>
      ) : null}
      {enlaces?.length ? (
        <ul className="sf-enlaces__lista">
          {enlaces.map((e) => (
            <li key={e.agente_id}>
              <span className="sf-aprobacion__nombre">{e.nombre}</span>
              <button type="button" className="sf-boton" aria-label={`Copiar enlace de ${e.nombre}`} onClick={() => onCopiar(e)}>
                {ICONO_COPIAR}
                Copiar enlace
              </button>
              <span className="sf-enlaces__copiado" role="status">
                {copiado === e.agente_id ? 'Enlace copiado' : ''}
              </span>
              {fallo === e.agente_id ? (
                <>
                  <p className="sf-aprobacion__alerta" role="alert" id={`enlace-fallo-${e.agente_id}`}>
                    No hemos podido copiar. Selecciona el enlace y cópialo.
                  </p>
                  <input
                    className="sf-enlaces__respaldo"
                    type="text"
                    readOnly
                    value={e.url}
                    aria-label={`Enlace de ${e.nombre}`}
                    aria-describedby={`enlace-fallo-${e.agente_id}`}
                    onFocus={(ev) => ev.currentTarget.select()}
                  />
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export interface EnlacesAprobacionProps {
  id: string;
  /** Versión del plan: si cambia (reapertura), los enlaces guardados se borran. */
  version: number;
  estado: QuedadaVista['estado'];
}

const sesion = (): Storage | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
};

export function EnlacesAprobacion({ id, version, estado }: EnlacesAprobacionProps) {
  const [enlaces, setEnlaces] = useState<Enlace[] | null>(null);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const version0 = useRef<number | null>(null);
  const esperando = estado === 'esperando_aprobaciones';

  // Al montar, recupera lo guardado; si la versión cambia o la quedada deja de esperar votos, lo borra.
  useEffect(() => {
    const storage = sesion();
    const cambio = version0.current !== null && version0.current !== version;
    version0.current = version;
    if (!esperando || cambio) {
      if (storage) borrarEnlaces(storage, id);
      setEnlaces(null);
      if (!esperando) return;
    }
    setEnlaces(storage ? leerEnlaces(storage, id) : null);
  }, [id, version, esperando]);

  // El aviso «Enlace copiado» se retira solo, para no dejar un mensaje viejo en la región viva.
  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(null), 4000);
    return () => clearTimeout(t);
  }, [copiado]);

  const generar = useCallback(() => {
    setGenerando(true);
    setError(null);
    setFallo(null);
    generarYGuardar(id, sesion())
      .then(setEnlaces, () => setError('No hemos podido generar los enlaces. Prueba otra vez.'))
      .finally(() => setGenerando(false));
  }, [id]);

  const copiar = useCallback((e: Enlace) => {
    setCopiado(null);
    void copiarEnlace(e, globalThis.navigator?.clipboard).then((ok) => {
      setFallo(ok ? null : e.agente_id);
      if (ok) setCopiado(e.agente_id);
    });
  }, []);

  if (!esperando) return null;
  return <VistaEnlaces enlaces={enlaces} generando={generando} error={error} copiado={copiado} fallo={fallo} onGenerar={generar} onCopiar={copiar} />;
}
