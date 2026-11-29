import type { MiddlewareHandler } from 'hono';
import { routePath } from 'hono/route';

/**
 * Logger del servidor (ARCHITECTURE §7): una línea JSON por petición con `{t, metodo, ruta, estado, ms}`.
 * `ruta` es el PATRÓN de la ruta que respondió (`/api/quedadas/:id`), nunca la URL real: así no salen ids,
 * query ni fragmentos. Nunca registra cabeceras (Authorization incluida), cuerpos (nada de /api/aprobar) ni
 * tokens. Los avisos (`warn`) y mensajes (`info`) van por el mismo canal, como `{t, nivel, msg}`.
 * Quien llama a `warn`/`info` es responsable de no pasarle datos sensibles.
 */
export interface Logger {
  info(msg: string): void;
  warn(msg: string): void;
  middleware: MiddlewareHandler;
}

export function crearLogger(escribir: (linea: string) => void = (l) => console.log(l), now: () => Date = () => new Date()): Logger {
  const linea = (datos: Record<string, unknown>) => escribir(JSON.stringify({ t: now().toISOString(), ...datos }));
  return {
    info: (msg) => linea({ nivel: 'info', msg }),
    warn: (msg) => linea({ nivel: 'warn', msg }),
    middleware: async (c, next) => {
      const inicio = performance.now();
      await next();
      // Tras `next()`, routePath(c) es el patrón del handler que respondió (o «*» si fue un middleware).
      linea({
        metodo: c.req.method,
        ruta: routePath(c) || '*',
        estado: c.res.status,
        ms: Math.round((performance.now() - inicio) * 10) / 10,
      });
    },
  };
}
