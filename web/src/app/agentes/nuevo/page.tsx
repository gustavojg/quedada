import type { Metadata } from 'next';
import { APP_NAME } from '../../../config';
import { NuevoAgenteIsla } from './NuevoAgenteIsla';

export const metadata: Metadata = { title: `Crear agente · ${APP_NAME}` };

/**
 * «Crear agente» (docs/design/screens.yaml, /agentes/nuevo/; sin mockup en docs/design/mockups). Página de
 * servidor dentro de Frame; los dos pasos y sus estados los pinta la isla NuevoAgenteIsla (perf-budget.json;
 * ver la nota de src/app/nueva/NuevaIsla.tsx).
 */
export default function CrearAgente() {
  return <NuevoAgenteIsla />;
}
