import type { NavItem } from './ui/Nav';

export { APP_NAME } from './lib/site';

/** Navegación principal del producto; cada página nueva con entrada propia se añade aquí. */
export const NAV: NavItem[] = [
  { href: '/', label: 'Inicio' },
  { href: '/nueva/', label: 'Nueva quedada' },
  { href: '/agentes/', label: 'Mis agentes' },
  { href: '/historial/', label: 'Historial' },
];
