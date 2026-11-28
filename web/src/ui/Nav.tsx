'use client';

import { usePathname } from 'next/navigation';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { nextOpen } from './nav-state';

export interface NavItem { href: string; label: string }

const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);

/**
 * Única isla de cliente del marco (src/ui/Frame.tsx pone el <nav aria-label>): marca la página actual con
 * aria-current="page" (depende de la URL) y, en anchos estrechos, muestra la lista tras un botón de menú
 * (disclosure: aria-expanded + aria-controls). Cuándo se pliega lo decide CSS (container query de
 * .sf-header en globals.css); aquí solo vive el estado abierto/cerrado. El HTML de servidor no lleva data-js:
 * sin JS el botón no se ve y la lista queda visible; al hidratar se marca data-js y entonces se pliega.
 * Escape con el menú abierto lo cierra y devuelve el foco al botón (nextOpen, en nav-state.ts); el mismo
 * onKeyDown va en el botón y en la lista (los enlaces burbujean ahí), sin envoltorio que rompa el flex de
 * .sf-nav. Enlaces <a> normales: el export estático no necesita el router de cliente para navegar.
 */
export function Nav({ items }: { items: NavItem[] }) {
  const current = norm(usePathname() ?? '');
  const [open, setOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open || nextOpen(open, e.key)) return;
    setOpen(false);
    buttonRef.current?.focus();
  };
  const js = hydrated ? { 'data-js': '' } : {};
  return (
    <>
      <button
        {...js}
        ref={buttonRef}
        type="button"
        className="sf-nav__toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        onKeyDown={onKeyDown}
      >
        Menú
      </button>
      <ul {...js} id={id} className="sf-nav__list" onKeyDown={onKeyDown}>
        {items.map((i) => (
          <li key={i.href}>
            <a className="sf-nav__link" href={i.href} aria-current={norm(i.href) === current ? 'page' : undefined}>
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
