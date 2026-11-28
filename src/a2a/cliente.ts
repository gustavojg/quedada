import { randomUUID } from 'node:crypto';
import { z } from 'zod';

/**
 * Cliente A2A del moderador (ADR 0002). Habla solo HTTP con `fetch` inyectado: en tests,
 * `fetch = (req) => app.fetch(req)`. No importa nada de `src/agentes/` ni de `src/a2a/servidor.ts`.
 * Protocolo v1.0 (JSON-RPC `SendMessage`, cabecera `A2A-Version: 1.0`), el que anuncia la card.
 * El token viaja solo en `Authorization: Bearer`: nunca en la URL, en el cuerpo ni en un error.
 */

/** Compatible con `globalThis.fetch` y con `app.fetch` de Hono (que puede devolver la Response sin promesa). */
export type Fetch = (req: Request) => Response | Promise<Response>;

/** Lo mínimo de la card que necesita el moderador. */
export const CardMinima = z.object({
  name: z.string().min(1),
  supportedInterfaces: z.array(z.object({ url: z.url() }).loose()).min(1),
}).loose();
export type CardMinima = z.infer<typeof CardMinima>;

const RespuestaRpc = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number(), z.null()]),
  result: z
    .object({ message: z.object({ parts: z.array(z.object({ text: z.string() }).loose()).min(1) }).loose() })
    .loose()
    .optional(),
  error: z.object({ code: z.number(), message: z.string() }).loose().optional(),
});

export class NoAutorizado extends Error {
  constructor() {
    super('El agente rechazó el token (401)');
    this.name = 'NoAutorizado';
  }
}

export class ErrorA2A extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
    this.name = 'ErrorA2A';
  }
}

export interface RespuestaTurno {
  /** Texto de la primera parte del mensaje del agente. */
  texto: string;
  /** `result` JSON-RPC completo, para validarlo en la frontera (ARCHITECTURE §4.2). */
  result: unknown;
}

/** `http://h/ext/` + `agents/x` → `http://h/ext/agents/x`, sin barras dobles. */
function unir(baseUrl: string, ruta: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${ruta.replace(/^\/+/, '')}`;
}

export function crearClienteA2A({ fetch }: { fetch: Fetch }) {
  // Solo se envía el Bearer a cards que ha resuelto y validado (origen y ruta) este mismo cliente.
  const validadas = new WeakSet<object>();

  async function resolverCard(baseUrl: string, agenteId: string): Promise<CardMinima> {
    const url = unir(baseUrl, `agents/${encodeURIComponent(agenteId)}/.well-known/agent-card.json`);
    const res = await fetch(new Request(url, { headers: { accept: 'application/json' } }));
    if (!res.ok) throw new ErrorA2A(`Card de ${agenteId}: HTTP ${res.status}`);
    const r = CardMinima.safeParse(await res.json().catch(() => null));
    if (!r.success) throw new ErrorA2A(`Card de ${agenteId} no válida`);
    // El Bearer solo sale hacia la interfaz esperada: mismo origen que la base y ruta exacta del agente
    // (evita SSRF y que el token viaje a otro host o a otro agente). No se exige HTTPS (despliegue local).
    const base = new URL(baseUrl);
    const interfaz = new URL(r.data.supportedInterfaces[0]!.url);
    const rutaEsperada = `${base.pathname.replace(/\/+$/, '')}/agents/${encodeURIComponent(agenteId)}/a2a`;
    if (interfaz.origin !== base.origin || interfaz.pathname !== rutaEsperada) {
      throw new ErrorA2A(`Card de ${agenteId}: interfaz fuera del origen esperado`);
    }
    validadas.add(r.data);
    return r.data;
  }

  async function enviarTurno(card: CardMinima, token: string, mensaje: string): Promise<RespuestaTurno> {
    if (!validadas.has(card)) throw new ErrorA2A('Card no resuelta por este cliente');
    const id = randomUUID();
    const headers: Record<string, string> = { 'content-type': 'application/json', 'a2a-version': '1.0' };
    if (token) headers.authorization = `Bearer ${token}`;
    const cuerpo = {
      jsonrpc: '2.0',
      id,
      method: 'SendMessage',
      params: { message: { messageId: randomUUID(), role: 'ROLE_USER', parts: [{ text: mensaje }] } },
    };
    const res = await fetch(
      new Request(card.supportedInterfaces[0]!.url, { method: 'POST', headers, body: JSON.stringify(cuerpo) }),
    );
    if (res.status === 401) throw new NoAutorizado();
    if (!res.ok) throw new ErrorA2A(`HTTP ${res.status}`);
    const r = RespuestaRpc.safeParse(await res.json().catch(() => null));
    if (!r.success || r.data.id !== id) throw new ErrorA2A('Respuesta JSON-RPC no válida');
    if (r.data.error) throw new ErrorA2A(r.data.error.message, r.data.error.code);
    if (!r.data.result) throw new ErrorA2A('Respuesta JSON-RPC sin result');
    return { texto: r.data.result.message.parts[0]!.text, result: r.data.result };
  }

  return { resolverCard, enviarTurno };
}
