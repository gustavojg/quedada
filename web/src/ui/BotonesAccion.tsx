'use client';

// Composición de la mesa: la pide src/app/mesa/MesaIsla.tsx con import() junto a EstadoAprobacion.
import { useCallback, useEffect, useState } from 'react';
import './aprobacion.css';
import { textoWhatsapp, type QuedadaVista } from '../lib/api';

/**
 * Llevar el plan aprobado al grupo (docs/design/mockups/mesa-id.html, `.cierre`): «Copiar para WhatsApp» (GET
 * /api/quedadas/<id>/texto y Async Clipboard API; si el portapapeles falla, el texto en un área de solo lectura)
 * y «Añadir al calendario» (enlace con `download` a /api/quedadas/<id>/plan.ics, con aspecto de botón). Solo con
 * la quedada aprobada.
 */

interface Portapapeles {
  writeText(texto: string): Promise<void>;
}

export type ResultadoCopia = { tipo: 'copiado' } | { tipo: 'fallo'; texto: string | null };

/** Pide el texto y lo copia. Si no llega el texto, `texto: null`; si no se puede copiar, el texto para copiarlo a mano. */
export async function copiarWhatsapp(id: string, leer: (id: string) => Promise<string>, clipboard: Portapapeles | undefined): Promise<ResultadoCopia> {
  let texto: string;
  try {
    texto = await leer(id);
  } catch {
    return { tipo: 'fallo', texto: null };
  }
  try {
    if (!clipboard) throw new Error('sin portapapeles');
    await clipboard.writeText(texto);
    return { tipo: 'copiado' };
  } catch {
    return { tipo: 'fallo', texto };
  }
}

export interface VistaBotonesAccionProps {
  id: string;
  resultado: ResultadoCopia | null;
  enCurso: boolean;
  onCopiar: () => void;
}

/** Vista sin estado de los botones de cierre. */
export function VistaBotonesAccion({ id, resultado, enCurso, onCopiar }: VistaBotonesAccionProps) {
  return (
    <section className="sf-cierre" aria-labelledby="cierre-t">
      <h2 className="sf-oculto" id="cierre-t">
        Llevar el plan al grupo
      </h2>
      <div className="sf-aprobacion__acciones">
        <button type="button" className="sf-boton sf-boton--primario" aria-busy={enCurso || undefined} onClick={onCopiar}>
          <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M8 8 H20 V20 H8 Z M4 16 V6 A2 2 0 0 1 6 4 H16" />
          </svg>
          Copiar para WhatsApp
        </button>
        <a className="sf-enlace-boton" href={`/api/quedadas/${encodeURIComponent(id)}/plan.ics`} download>
          <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M3 5 H21 V21 H3 Z M3 10 H21 M8 3 V7 M16 3 V7" />
          </svg>
          Añadir al calendario
        </a>
      </div>
      <p className="sf-cierre__copiado" role="status">
        {resultado?.tipo === 'copiado' ? 'Copiado, pégalo en el grupo' : ''}
      </p>
      {resultado?.tipo === 'fallo' ? (
        <>
          <p className="sf-aprobacion__alerta" role="alert" id="cierre-fallo">
            {resultado.texto === null ? 'No hemos podido traer el plan para copiarlo. Prueba otra vez.' : 'No hemos podido copiar. Selecciona el texto y cópialo.'}
          </p>
          {resultado.texto !== null ? (
            <textarea
              className="sf-cierre__respaldo"
              readOnly
              rows={8}
              aria-label="Texto del plan para WhatsApp"
              aria-describedby="cierre-fallo"
              value={resultado.texto}
              onFocus={(e) => e.currentTarget.select()}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}

export interface BotonesAccionProps {
  id: string;
  estado: QuedadaVista['estado'];
}

export function BotonesAccion({ id, estado }: BotonesAccionProps) {
  const [resultado, setResultado] = useState<ResultadoCopia | null>(null);
  const [enCurso, setEnCurso] = useState(false);

  useEffect(() => {
    if (resultado?.tipo !== 'copiado') return;
    const t = setTimeout(() => setResultado(null), 4000);
    return () => clearTimeout(t);
  }, [resultado]);

  const copiar = useCallback(() => {
    if (enCurso) return;
    setEnCurso(true);
    setResultado(null);
    void copiarWhatsapp(id, (x) => textoWhatsapp(x), globalThis.navigator?.clipboard).then((r) => {
      setResultado(r);
      setEnCurso(false);
    });
  }, [id, enCurso]);

  if (estado !== 'aprobada') return null;
  return <VistaBotonesAccion id={id} resultado={resultado} enCurso={enCurso} onCopiar={copiar} />;
}
