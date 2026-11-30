'use client';

import { useState } from 'react';
import type { Fetch } from '../lib/api';

/**
 * Isla de la portada: «Quedada rápida» (POST /api/quedadas/rapida y a la mesa) y «Crear una quedada»
 * (enlace a /nueva/). Controles nativos con las clases `sf-*` de globals.css, sin Astryx Button (peso; ver
 * NuevaIsla). Estado de error de docs/design/screens.yaml (/): aviso bajo el botón, con icono y texto, y el
 * botón otra vez activo.
 */
export const ERROR_RAPIDA = 'No hemos podido empezar la quedada. Prueba otra vez.';

export type ResultadoRapida = { ok: true; id: string } | { ok: false; error: string };
export interface EstadoBotones {
  enviando: boolean;
  error: string | null;
}

export async function empezarRapida(f?: Fetch): Promise<ResultadoRapida> {
  try {
    // import() diferido: el cliente de la API no entra en el JS de la portada (perf-budget.json).
    const { quedadaRapida } = await import('../lib/api');
    const r = await quedadaRapida(f);
    return r.ok ? { ok: true, id: r.id } : { ok: false, error: ERROR_RAPIDA };
  } catch {
    return { ok: false, error: ERROR_RAPIDA };
  }
}

/** Estado tras pedir la quedada: si va bien se sigue «empezando» hasta que carga la mesa; si no, aviso y activo. */
export const trasEmpezar = (r: ResultadoRapida): EstadoBotones => (r.ok ? { enviando: true, error: null } : { enviando: false, error: r.error });

export function BotonesPortada({ inicial = { enviando: false, error: null } }: { inicial?: EstadoBotones }) {
  const [{ enviando, error }, setEstado] = useState<EstadoBotones>(inicial);

  async function empezar() {
    if (enviando) return;
    setEstado({ enviando: true, error: null });
    const r = await empezarRapida();
    setEstado(trasEmpezar(r));
    if (r.ok) location.assign(`/mesa/${encodeURIComponent(r.id)}/`);
  }

  return (
    <div className="sf-portada-botones">
      <div className="sf-portada-botones__rapida">
        <button type="button" className="sf-boton sf-boton--primario" aria-busy={enviando || undefined} onClick={empezar}>
          {enviando ? 'Empezando…' : 'Quedada rápida'}
        </button>
        {error ? (
          <p role="alert" className="sf-portada__error">
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="sf-icono">
              <path d="M12 3 L22 20 H2 Z M12 10 V14 M12 17 V17.01" />
            </svg>
            {error}
          </p>
        ) : null}
      </div>
      <a className="sf-enlace-boton" href="/nueva/">
        Crear una quedada
      </a>
    </div>
  );
}
