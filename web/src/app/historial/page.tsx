import type { Metadata } from 'next';
import { APP_NAME } from '../../config';
import { HistorialIsla } from './HistorialIsla';

export const metadata: Metadata = { title: `Historial · ${APP_NAME}` };

/**
 * Historial (docs/design/mockups/historial.html y docs/design/screens.yaml de main, /historial/). Página de
 * servidor dentro de Frame con el título; la cuenta, las filas y sus estados (carga, vacío, error) los pinta la
 * isla HistorialIsla, lo único de cliente de la ruta. /historial/<id>/ es la mesa en solo lectura: src/shells.ts
 * sirve el HTML de /mesa/ y MesaIsla lo detecta por la ruta.
 */
export default function Historial() {
  return (
    <section className="sf-pagina sf-historial" aria-labelledby="historial-t">
      {/* <h1> nativo con los tokens de Heading (historial.css): Heading de Astryx es de cliente y, desde una page
          de servidor, metía su código en el chunk de la ruta y superaba perf-budget.json. */}
      <h1 id="historial-t" className="sf-historial__titulo">
        Historial
      </h1>
      <HistorialIsla />
    </section>
  );
}
