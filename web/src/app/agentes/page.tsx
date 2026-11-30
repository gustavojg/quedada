import type { Metadata } from 'next';
import { APP_NAME } from '../../config';
import { AgentesIsla } from './AgentesIsla';

export const metadata: Metadata = { title: `Mis agentes · ${APP_NAME}` };

/**
 * «Mis agentes» (docs/design/screens.yaml, /agentes/; sin mockup en docs/design/mockups). Página de servidor
 * dentro de Frame: el título, la rejilla de TarjetaPersona y sus estados los pinta la isla AgentesIsla, como
 * en /nueva/ (perf-budget.json; ver la nota de src/app/nueva/NuevaIsla.tsx).
 */
export default function MisAgentes() {
  return <AgentesIsla />;
}
