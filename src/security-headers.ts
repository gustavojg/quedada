import type { Context, MiddlewareHandler } from 'hono';

/**
 * CSP de la web exportada. `'unsafe-inline'` en script-src y style-src es deuda aceptada: la export estática
 * de Next inlinea los scripts de hidratación (self.__next_f.push) y Astryx algunos estilos, y una CSP con
 * nonces necesita un servidor que renderice cada petición. Todo lo demás, solo el propio origen.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/** Un año, sin includeSubDomains ni preload: no compromete a otros subdominios del dominio. */
export const HSTS = 'max-age=31536000';

export interface SecurityHeadersOptions {
  /** Enviar Strict-Transport-Security; con función, se decide por petición (p. ej. x-forwarded-proto). */
  hsts: boolean | ((c: Context) => boolean);
}

/** Cabeceras de seguridad en toda respuesta (API, /health, web y 404). Se registra antes de las rutas. */
export function securityHeaders({ hsts }: SecurityHeadersOptions): MiddlewareHandler {
  return async (c, next) => {
    await next();
    const h = c.res.headers;
    h.set('Content-Security-Policy', CSP);
    h.set('X-Content-Type-Options', 'nosniff');
    h.set('X-Frame-Options', 'DENY');
    h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    h.set('Cross-Origin-Opener-Policy', 'same-origin');
    if (typeof hsts === 'function' ? hsts(c) : hsts) h.set('Strict-Transport-Security', HSTS);
  };
}
