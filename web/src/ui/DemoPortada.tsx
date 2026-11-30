'use client';

import { lazy, Suspense } from 'react';
import type { DemoVivaProps } from './DemoViva';
import './demoportada.css';

/**
 * Isla de la mesa de ejemplo de la portada: solo la frontera. Todo lo demás (estado, reproductor, hilo,
 * billete y el JSON de la demo) está en ./DemoViva, que se carga con React.lazy como las composiciones de
 * src/app/mesa/MesaIsla.tsx: el export estático deja su estado de carga en el HTML y la hidratación lo conserva
 * hasta que llega su chunk, sin sumar ese JS al de la portada (perf-budget.json) ni mover la maquetación.
 * Los estilos (./demoportada.css) van aquí para que la portada los enlace desde el principio.
 */
const DemoViva = lazy(() => import('./DemoViva').then((m) => ({ default: m.DemoViva })));

export function DemoPortada(props: DemoVivaProps) {
  return (
    <Suspense fallback={null}>
      <DemoViva {...props} />
    </Suspense>
  );
}
