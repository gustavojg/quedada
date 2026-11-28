import type { ReactNode } from 'react';
import { Nav, type NavItem } from './Nav';

/**
 * Marco de página, componente de servidor: enlace para saltar al contenido, cabecera con marca, navegación
 * y contexto de quien está dentro; main; pie. Equivale a page() de node-hono-sqlite. Lo usa
 * src/app/layout.tsx; las páginas solo aportan el cuerpo.
 *
 * Sin AppShell, TopNav, Theme, InternationalizationProvider ni Layout de Astryx: en @astryxdesign/core 0.7.16
 * son módulos 'use client' y arrastraban ~400 KB de JS a la portada (ADR de presupuesto de bundle, «Antes»).
 * El tema lo aplica `data-astryx-theme="neutral"` en el <body> de layout.tsx, que es el atributo sobre el que
 * el CSS del tema (importado en src/app/globals.css) declara sus tokens. Las clases `sf-*` están en
 * globals.css y solo usan tokens de Astryx. La única isla de cliente es Nav (enlace actual y menú móvil).
 *
 * Patrón de islas: este fichero no lleva 'use client' y nunca debe acabar en un chunk de cliente
 * (tests/build/islas.test.ts). Si hace falta el marco de Astryx, se importa de ./AstryxMarco (reexportador
 * de cliente); una isla bajo el pliegue se carga con next/dynamic (plantilla en ./NavDiferido.tsx). Nav va
 * directa porque está sobre el pliegue.
 */
export interface FrameProps {
  /** Nombre del producto en la cabecera. */
  brand: string;
  /** Enlace de la marca (por defecto /). */
  brandHref?: string;
  nav?: NavItem[];
  /** Quién está dentro y sus acciones (p. ej. nombre + botón salir). Vacío en páginas públicas. */
  who?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

export function Frame({ brand, brandHref = '/', nav, who, footer, children }: FrameProps) {
  return (
    <div className="sf-frame">
      <a className="sf-skip" href="#contenido">
        Saltar al contenido
      </a>
      <header className="sf-header">
        <div className="sf-header__row">
          <a className="sf-brand" href={brandHref}>
            {brand}
          </a>
          {nav?.length ? (
            <nav className="sf-nav" aria-label="Principal">
              <Nav items={nav} />
            </nav>
          ) : null}
          {who ? <div className="sf-who">{who}</div> : null}
        </div>
      </header>
      <main id="contenido" className="sf-main">
        {children}
      </main>
      {footer ? <footer className="sf-footer">{footer}</footer> : null}
    </div>
  );
}
