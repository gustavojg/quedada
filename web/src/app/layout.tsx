import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './globals.css';
import { APP_NAME, NAV } from '../config';
import { Frame } from '../ui/Frame';

/**
 * Figtree empaquetada en el build (sin red en ejecución), solo el subconjunto latino: es el que usa un
 * producto en español y la WOFF2 que se precarga (next/font emite el <link rel="preload" as="font"> en el
 * HTML exportado). `display: 'swap'` muestra el texto con la fuente de reserva mientras llega, y next/font
 * ajusta las métricas de esa reserva para que el cambio no mueva la página. globals.css la usa vía
 * --font-figtree. Si el producto necesita latin-ext o cursiva, añade su WOFF2 a `src` con su `style`.
 */
const figtree = localFont({
  src: '../../node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2',
  weight: '300 900',
  style: 'normal',
  display: 'swap',
  variable: '--font-figtree',
});

export const metadata: Metadata = {
  title: `${APP_NAME} · el plan del finde, negociado por vuestros agentes`,
  description: 'Agentes con personalidad negocian por vosotros el plan del fin de semana en Madrid. Sin cuentas.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={figtree.variable}>
      {/* El tema neutro de Astryx sin su componente Theme (es 'use client'): ver src/ui/Frame.tsx. */}
      <body data-astryx-theme="neutral">
        <Frame brand={APP_NAME} nav={NAV}>
          {children}
        </Frame>
      </body>
    </html>
  );
}
