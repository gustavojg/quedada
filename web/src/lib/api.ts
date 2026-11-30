/**
 * Cliente de la API de Quedada para las islas, módulo PURO: sin React ni Next. `fetch` es inyectable
 * (último parámetro) para los tests. Los errores de validación (422) se devuelven como `{campo, motivo}[]`;
 * cualquier otro fallo (red, 5xx) lanza, y la isla muestra su estado de error.
 */
import type { PlanFinal } from './mesa-estado.js';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
export interface ErrorCampo {
  campo: string;
  motivo: string;
}
export type Resultado<T> = ({ ok: true } & T) | { ok: false; errores: ErrorCampo[] };

/** Agente para elegir en «Nueva quedada» (GET /api/agentes): sin preferencias ni líneas rojas. */
export interface AgenteResumen {
  id: string;
  nombre: string;
  avatar: string;
  color: string;
  tono: string;
  origen: 'ejemplo' | 'propio';
  /** «Hasta 30 € · cultura, comida · sin coche» (resumenPreferencias de web/src/lib/agente.ts). */
  resumen: string;
}

export interface ParticipanteVista {
  agente_id: string;
  nombre: string;
  avatar: string;
  color: string;
  orden: number;
  local: boolean;
}

/** GET /api/quedadas/:id (src/routes/quedadas.ts). */
export interface QuedadaVista {
  id: string;
  sabado: string;
  estado: 'negociando' | 'esperando_aprobaciones' | 'aprobada' | 'sin_acuerdo' | 'cancelada';
  motivo_cierre: string | null;
  version_plan: number;
  reaperturas: number;
  rapida: boolean;
  max_rondas: number;
  plan_final: PlanFinal | null;
  puede_votar_en_mesa: boolean;
  participantes: ParticipanteVista[];
}

const porDefecto: Fetch = (url, init) => fetch(url, init);

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function crear(url: string, body: unknown, f: Fetch): Promise<Resultado<{ id: string }>> {
  const res = await f(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (res.status === 422) return { ok: false, errores: (await res.json()) as ErrorCampo[] };
  const { id } = await json<{ id: string }>(res);
  return { ok: true, id };
}

export function crearQuedada(agentes: readonly string[], sabado: string, f: Fetch = porDefecto) {
  return crear('/api/quedadas', { agentes, sabado }, f);
}

export function quedadaRapida(f: Fetch = porDefecto) {
  return crear('/api/quedadas/rapida', undefined, f);
}

/** La quedada, o null si no existe (404). */
export async function leerQuedada(id: string, f: Fetch = porDefecto): Promise<QuedadaVista | null> {
  const res = await f(`/api/quedadas/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  return json<QuedadaVista>(res);
}

export async function listarAgentes(f: Fetch = porDefecto): Promise<AgenteResumen[]> {
  return (await json<{ agentes: AgenteResumen[] }>(await f('/api/agentes'))).agentes;
}

/** Los 4 próximos sábados (YYYY-MM-DD), el primero el más cercano. */
export async function proximosFines(f: Fetch = porDefecto): Promise<string[]> {
  return (await json<{ fines: string[] }>(await f('/api/quedadas/fines'))).fines;
}
