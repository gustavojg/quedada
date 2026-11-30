'use client';

import { useState } from 'react';
import type { Fetch } from '../lib/api';

/**
 * Isla de la portada: «Quedada rápida» (POST /api/quedadas/rapida y a la mesa) y «Crear una quedada»
 * (enlace a /nueva/). Controles nativos con las clases `sf-*` de globals.css, sin Astryx Button (peso; ver
 * NuevaIsla). Estados de docs/design/screens.yaml (/): error bajo el botón y botón otra vez activo.
 */
export const ERROR_RAPIDA = 'No hemos podido empezar la quedada. Prueba otra vez.';

export async function empezarRapida(f?: Fetch): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    // import() diferido: el cliente de la API no entra en el JS de la portada (perf-budget.json).
    const { quedadaRapida } = await import('../lib/api');
    const r = await quedadaRapida(f);
    return r.ok ? { ok: true, id: r.id } : { ok: false, error: ERROR_RAPIDA };
  } catch {
    return { ok: false, error: ERROR_RAPIDA };
  }
}

export function BotonesPortada() {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function empezar() {
    if (enviando) return;
    setEnviando(true);
    setError(null);
    const r = await empezarRapida();
    if (r.ok) {
      location.assign(`/mesa/${encodeURIComponent(r.id)}/`);
      return;
    }
    setError(r.error);
    setEnviando(false);
  }

  return (
    <div className="sf-portada-botones">
      <div className="sf-portada-botones__rapida">
        <button type="button" className="sf-boton sf-boton--primario" aria-busy={enviando || undefined} onClick={empezar}>
          {enviando ? 'Empezando…' : 'Quedada rápida'}
        </button>
        {error ? <p role="alert">{error}</p> : null}
      </div>
      <a className="sf-enlace-boton" href="/nueva/">
        Crear una quedada
      </a>
    </div>
  );
}
