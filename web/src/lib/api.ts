/**
 * Cliente de la API de Quedada para las islas, módulo PURO: sin React ni Next. `fetch` es inyectable
 * (último parámetro) para los tests. Los errores de validación (422) se devuelven como `{campo, motivo}[]`;
 * cualquier otro fallo (red, 5xx) lanza, y la isla muestra su estado de error.
 */
import type { AgenteEntrada, PersonalidadEntrada, PreferenciasEntrada, TipoLineaRoja } from './agente.js';
import type { PlanFinal } from './mesa-estado.js';
import type { Temporal } from './aprobacion.js';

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
  /** Preferencias temporales visibles de esta quedada (lo que dejó un «no me vale»). */
  temporales: Temporal[];
}

export type DecisionVoto = 'si' | 'no';
export interface VotoVista {
  agente_id: string;
  decision: DecisionVoto;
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
  /** Votos de la versión vigente: solo quién y qué (sin motivos, comentarios ni tokens). */
  votos: VotoVista[];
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

// --- Historial (GET /api/quedadas) ---

export type EstadoQuedada = 'negociando' | 'esperando_aprobaciones' | 'aprobada' | 'sin_acuerdo' | 'cancelada';

/** Una quedada del historial. «Pendiente» en la UI es `negociando` o `esperando_aprobaciones`. */
export interface FilaHistorial {
  id: string;
  sabado: string;
  estado: EstadoQuedada;
  motivo_cierre: string | null;
  rapida: boolean;
  creada_el: string;
  max_rondas: number;
  rondas: number;
  participantes: { agente_id: string; nombre: string; avatar: string; color: string; orden: number }[];
  plan: Pick<PlanFinal, 'nombre' | 'dia' | 'fecha' | 'hora_inicio' | 'coste_pp' | 'zona' | 'motivo'> | null;
}

/** Todas las quedadas, la más reciente primero ([] si no hay). Lanza si la respuesta no es 200. */
export async function listarQuedadas(f: Fetch = porDefecto): Promise<FilaHistorial[]> {
  const res = await f('/api/quedadas');
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as FilaHistorial[];
}

// --- Agentes (src/routes/agentes.ts) ---

/** Persona de ejemplo para el paso 1 de «Crear agente» (GET /api/plantillas). */
export interface Plantilla {
  id: string;
  personalidad: PersonalidadEntrada;
  preferencias: PreferenciasEntrada;
}

/** GET /api/lineas-rojas: tipos con su etiqueta, intereses y tipos de plan del catálogo. */
export interface CatalogoLineasRojas {
  tipos: { tipo: TipoLineaRoja; etiqueta: string }[];
  intereses: string[];
  tipos_plan: string[];
}

/** Ficha completa de un agente (GET /api/agentes/:id). */
export interface FichaAgente {
  id: string;
  origen: 'ejemplo' | 'propio';
  plantilla: string | null;
  personalidad: PersonalidadEntrada;
  preferencias: PreferenciasEntrada;
}

export type ResultadoGuardar = { ok: true; agente: FichaAgente } | { ok: false; errores: ErrorCampo[] } | { ok: false; motivo: 'no_existe' };
export type ResultadoBorrar = { ok: true } | { ok: false; motivo: 'ejemplo' | 'no_existe' };
export type ResultadoRestaurar = { ok: true; agente: FichaAgente } | { ok: false; motivo: 'propio' | 'no_existe' };

const ruta = (id: string) => `/api/agentes/${encodeURIComponent(id)}`;

export async function listarPlantillas(f: Fetch = porDefecto): Promise<Plantilla[]> {
  return (await json<{ plantillas: Plantilla[] }>(await f('/api/plantillas'))).plantillas;
}

export async function leerCatalogoLineasRojas(f: Fetch = porDefecto): Promise<CatalogoLineasRojas> {
  return json<CatalogoLineasRojas>(await f('/api/lineas-rojas'));
}

export function crearAgente(entrada: AgenteEntrada, f: Fetch = porDefecto) {
  return crear('/api/agentes', entrada, f);
}

/** La ficha, o null si no existe (404). */
export async function leerAgente(id: string, f: Fetch = porDefecto): Promise<FichaAgente | null> {
  const res = await f(ruta(id));
  if (res.status === 404) return null;
  return json<FichaAgente>(res);
}

export async function guardarAgente(id: string, entrada: AgenteEntrada, f: Fetch = porDefecto): Promise<ResultadoGuardar> {
  const res = await f(ruta(id), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(entrada) });
  if (res.status === 422) return { ok: false, errores: (await res.json()) as ErrorCampo[] };
  if (res.status === 404) return { ok: false, motivo: 'no_existe' };
  return { ok: true, agente: await json<FichaAgente>(res) };
}

/** Solo los propios: uno de ejemplo da 409 (`ejemplo`). */
export async function borrarAgente(id: string, f: Fetch = porDefecto): Promise<ResultadoBorrar> {
  const res = await f(ruta(id), { method: 'DELETE' });
  if (res.status === 409) return { ok: false, motivo: 'ejemplo' };
  if (res.status === 404) return { ok: false, motivo: 'no_existe' };
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { ok: true };
}

/** Solo los de ejemplo: vuelve a su versión original. Uno propio da 409 (`propio`). */
export async function restaurarAgente(id: string, f: Fetch = porDefecto): Promise<ResultadoRestaurar> {
  const res = await f(`${ruta(id)}/restaurar`, { method: 'POST' });
  if (res.status === 409) return { ok: false, motivo: 'propio' };
  if (res.status === 404) return { ok: false, motivo: 'no_existe' };
  return { ok: true, agente: await json<FichaAgente>(res) };
}

/** Los 4 próximos sábados (YYYY-MM-DD), el primero el más cercano. */
export async function proximosFines(f: Fetch = porDefecto): Promise<string[]> {
  return (await json<{ fines: string[] }>(await f('/api/quedadas/fines'))).fines;
}

// --- Aprobación (ADR 0004: src/routes/aprobar.ts y src/routes/quedadas.ts) ---

/** GET /api/aprobar/:id con un token válido. */
export interface DatosAprobacion {
  id: string;
  estado: QuedadaVista['estado'];
  version_plan: number;
  reaperturas: number;
  puede_rechazar: boolean;
  plan: PlanFinal | null;
  participante: { agente_id: string; nombre: string; avatar: string };
  ya_voto: boolean;
}

export type LecturaAprobacion = { tipo: 'ok'; datos: DatosAprobacion } | { tipo: 'invalido' };

export interface VotoEntrada {
  decision: DecisionVoto;
  motivos?: readonly string[];
  comentario?: string | null;
}

/** Resultado de votar (enlace o mesa). `no_vale`: el enlace ya no sirve o la quedada no espera votos. */
export type ResultadoVotar =
  | { tipo: 'ok' }
  | { tipo: 'ya_voto' }
  | { tipo: 'sin_reaperturas' }
  | { tipo: 'no_vale' }
  | { tipo: 'errores'; errores: ErrorCampo[] };

export interface EnlaceAprobacion {
  agente_id: string;
  nombre: string;
  url: string;
}

const rutaAprobar = (id: string) => `/api/aprobar/${encodeURIComponent(id)}`;
const rutaQuedada = (id: string) => `/api/quedadas/${encodeURIComponent(id)}`;
/** El token va solo en la cabecera: nunca en la URL, la query ni el cuerpo. */
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

/** Traduce la respuesta de un voto. 5xx (o una respuesta inesperada) lanza. */
async function resultadoVoto(res: Response): Promise<ResultadoVotar> {
  if (res.ok) return { tipo: 'ok' };
  if (res.status === 422) return { tipo: 'errores', errores: (await res.json()) as ErrorCampo[] };
  if (res.status === 409) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    if (typeof error === 'string' && /ya vot/.test(error)) return { tipo: 'ya_voto' };
    if (typeof error === 'string' && /reaperturas/.test(error)) return { tipo: 'sin_reaperturas' };
    return { tipo: 'no_vale' };
  }
  if (res.status === 401 || res.status === 403 || res.status === 404) return { tipo: 'no_vale' };
  throw new Error(`HTTP ${res.status}`);
}

/** Lo que ve quien abre `/aprobar/<id>#t=<token>`; `invalido` si el enlace no vale (401). */
export async function leerAprobacion(id: string, token: string, f: Fetch = porDefecto): Promise<LecturaAprobacion> {
  const res = await f(rutaAprobar(id), { headers: bearer(token), cache: 'no-store' });
  if (res.status === 401) return { tipo: 'invalido' };
  return { tipo: 'ok', datos: await json<DatosAprobacion>(res) };
}

/** Vota con el enlace. El comentario solo viaja en este cuerpo: se queda en `voto` y no llega a ningún agente. */
export async function votarPorEnlace(id: string, token: string, voto: VotoEntrada, f: Fetch = porDefecto): Promise<ResultadoVotar> {
  const res = await f(`${rutaAprobar(id)}/voto`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify(voto),
    cache: 'no-store',
  });
  return resultadoVoto(res);
}

/** Enlaces nuevos (invalidan los anteriores). Es la única respuesta que trae los tokens. */
export async function generarEnlaces(id: string, f: Fetch = porDefecto): Promise<EnlaceAprobacion[]> {
  const res = await f(`${rutaQuedada(id)}/enlaces`, { method: 'POST', cache: 'no-store' });
  return (await json<{ enlaces: EnlaceAprobacion[] }>(res)).enlaces;
}

/** Vota desde la mesa por un agente (sin token: solo con todos los agentes locales). */
export async function votarEnMesa(
  id: string,
  agente_id: string,
  decision: DecisionVoto,
  motivos?: readonly string[],
  f: Fetch = porDefecto,
): Promise<ResultadoVotar> {
  const res = await f(`${rutaQuedada(id)}/votos`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agente_id, decision, ...(motivos?.length ? { motivos } : {}) }),
  });
  return resultadoVoto(res);
}

/** Texto del plan para pegar en el grupo de WhatsApp. */
export async function textoWhatsapp(id: string, f: Fetch = porDefecto): Promise<string> {
  const res = await f(`${rutaQuedada(id)}/texto`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}
