'use client';

/**
 * Reexportador de cliente del marco de Astryx. En @astryxdesign/core 0.7.16, AppShell, TopNav, Theme,
 * Layout e InternationalizationProvider son módulos 'use client' que arrastran ~240 KB de JS (ADR 0020,
 * «Antes»), por eso el marco de la plantilla es de servidor (Frame.tsx). Si una pantalla necesita alguno,
 * un componente de servidor lo importa de aquí (`import { Theme } from '../ui/AstryxMarco'`) y le pasa
 * contenido de servidor como children: la frontera de cliente queda en este fichero, explícita en la lista
 * blanca de islas (src/setup.test.ts) y el componente de servidor no se vuelve cliente.
 *
 * Reglas:
 * - Un import directo por componente (`@astryxdesign/core/<Subruta>`), nunca el barrel (la raíz del paquete)
 *   ni la reexportación con asterisco (Next no la admite en una frontera de cliente y metería todo el paquete).
 * - Solo pesa lo que se importa: si nadie importa este fichero, no entra en ningún chunk, y la purga de
 *   astryx.css (web/postcss-astryx-purga.cjs) solo conserva el CSS de los nombres que alguien importa de aquí.
 * - tests/build/astryx-cliente.test.ts falla si la portada carga uno de estos módulos sin importarlo.
 */
export { AppShell } from '@astryxdesign/core/AppShell';
export { TopNav } from '@astryxdesign/core/TopNav';
export { Layout } from '@astryxdesign/core/Layout';
export { Theme } from '@astryxdesign/core/theme';
export { InternationalizationProvider } from '@astryxdesign/core/i18n';
