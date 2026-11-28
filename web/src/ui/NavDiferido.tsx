'use client';

import dynamic from 'next/dynamic';

/**
 * Plantilla de isla diferida bajo el pliegue (la portada no la usa). Nav va en la cabecera, sobre el
 * pliegue, y se queda como import directo en Frame.tsx: diferirla no ahorra nada y retrasaría la
 * interacción del menú. Este fichero enseña el patrón para islas de verdad bajo el pliegue (un carrusel, un
 * formulario al final de la página, una navegación secundaria en el pie):
 *
 * - Un fichero `<Nombre>Diferido.tsx` con 'use client' y `next/dynamic` sobre el import directo de la isla
 *   (`import('./Nombre')`, sin barrel). El HTML se sigue renderizando en el build (SSR del export estático),
 *   así que no hay salto de maquetación; lo que se difiere es el chunk de JS de la isla.
 * - `ssr: false` solo si la isla no tiene HTML útil sin JS, y entonces `loading` debe reservar su tamaño
 *   con clases `sf-*` (tokens) para no mover el contenido (CLS < 0,05 a 360 px, tests/e2e/cls-movil.spec.ts).
 * - Añade el fichero a ISLANDS de src/setup.test.ts; tests/build/islas.test.ts falla si un componente de
 *   servidor acaba en un chunk de cliente.
 */
export const NavDiferido = dynamic(() => import('./Nav').then((m) => m.Nav));
