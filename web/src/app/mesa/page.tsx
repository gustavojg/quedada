import type { Metadata } from 'next';
import { APP_NAME } from '../../config';
import { MesaIsla } from './MesaIsla';

export const metadata: Metadata = { title: `La mesa · ${APP_NAME}` };

/**
 * La mesa (pantalla ancla; docs/design/mockups/mesa-id.html y docs/design/screens.yaml, /mesa/id). El export
 * estático solo tiene /mesa/; src/shells.ts sirve este HTML para /mesa/<id>/ y /historial/<id>/, y la isla
 * lee el id de la ruta. En el build se pinta el estado de carga, que reserva el sitio de la cabecera.
 */
export default function Mesa() {
  return <MesaIsla />;
}
