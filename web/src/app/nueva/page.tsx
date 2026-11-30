import type { Metadata } from 'next';
import { APP_NAME } from '../../config';
import { NuevaIsla } from './NuevaIsla';

export const metadata: Metadata = { title: `Nueva quedada · ${APP_NAME}` };

/**
 * «Nueva quedada» (docs/design/screens.yaml, /nueva/; sin mockup en docs/design/mockups). Página de servidor
 * dentro de Frame. El título, la elección de agentes y del finde y sus estados los pinta la isla NuevaIsla. El
 * HTML sale igual en el build, y así Heading y Text de Astryx no se duplican en el chunk de la ruta
 * (perf-budget.json; ver la nota de NuevaIsla.tsx).
 */
export default function NuevaQuedada() {
  return <NuevaIsla />;
}
