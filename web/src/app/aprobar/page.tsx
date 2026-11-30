import type { Metadata } from 'next';
import { APP_NAME } from '../../config';
import { AprobarIsla } from './AprobarIsla';

export const metadata: Metadata = { title: `Aprobar el plan · ${APP_NAME}` };

/**
 * Aprobar el plan (docs/design/screens.yaml, /aprobar/id; docs/design/mockups/aprobar-id.html). El export
 * estático solo tiene /aprobar/; src/shells.ts sirve este HTML para /aprobar/<id>/ y la isla lee el id de la
 * ruta y el token del fragmento. Quien vota llega desde un enlace, sin cuenta: `.sf-aprobar` oculta la
 * navegación (globals.css, `:has()`). En el build se pinta el estado de carga, que reserva el sitio del billete.
 */
export default function Aprobar() {
  return (
    <div className="sf-aprobar">
      <AprobarIsla />
    </div>
  );
}
