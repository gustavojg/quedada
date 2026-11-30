import type { Metadata } from 'next';
import { APP_NAME } from '../../../config';
import { EditarAgenteIsla } from './EditarAgenteIsla';

export const metadata: Metadata = { title: `Editar agente · ${APP_NAME}` };

/**
 * «Editar agente» (brain/design.md, «Páginas y módulos»: /agentes/:id). El export estático no sabe de ids:
 * src/shells.ts sirve este index.html (agentes/editar/index.html) para /agentes/<id>/ y la isla lee el id de
 * location.pathname. Página de servidor dentro de Frame.
 */
export default function EditarAgente() {
  return <EditarAgenteIsla />;
}
