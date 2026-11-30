import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cargarCatalogo, cargarPersonas } from '../src/contenido/cargar.js';
import { sembrarPersonas } from '../src/contenido/sembrar.js';
import { crearQuedada, eventosDesde, leerQuedada, listarParticipantes } from '../src/quedadas/repo.js';
import { esperarNegociacion, lanzarNegociacion } from '../src/routes/quedadas.js';
import { testApp } from '../src/testing.js';

/**
 * `pnpm demo:grabar`: graba una negociación real (proveedor `scripted`, A2A en proceso) y la deja en
 * `content/demo/ejemplo.json`, que la portada reproduce sin API. Todo es fijo (reloj, semilla, id, agentes y
 * sábado), así que dos grabaciones dan el mismo fichero byte a byte.
 *
 * La quedada se crea con `crearQuedada` y `lanzarNegociacion` (lo mismo que hace `POST /api/quedadas`) porque
 * la ruta elige una semilla aleatoria y admite 2-3 agentes, y la demo necesita semilla fija y los 4 personajes.
 * Solo se guarda lo que pinta la mesa: ni `persona_json`, ni preferencias, ni líneas rojas, ni tokens.
 */

/**
 * Con los 4 personajes, el sábado solo cabe la franja común de Ana y Marcos (18:00-21:00) y casi todas las
 * semillas acaban en un plan de domingo; 104 es la primera de 1..600 que cierra en sábado.
 */
export const SEMILLA_DEMO = 104;
export const SABADO_DEMO = '2026-11-28';
/** Jueves 27 de noviembre de 2026, 20:00 en Madrid (UTC+1). */
export const AHORA_DEMO = new Date('2026-11-27T19:00:00Z');
export const AGENTES_DEMO = ['lucia', 'marcos', 'dani', 'ana'] as const;
export const RUTA_DEMO = fileURLToPath(new URL('../content/demo/ejemplo.json', import.meta.url));
const ID_DEMO = 'demo';

export interface ParticipanteDemo {
  agente_id: string;
  nombre: string;
  avatar: string;
  color: string;
  orden: number;
}
export interface EventoDemo {
  seq: number;
  tipo: string;
  ronda: number;
  version_plan: number;
  agente_id: string | null;
  payload: unknown;
  creado_el: string;
}
export interface Demo {
  sabado: string;
  semilla: number;
  max_rondas: number;
  participantes: ParticipanteDemo[];
  eventos: EventoDemo[];
}

/** `semilla` solo para buscar otra semilla fija; la demo usa `SEMILLA_DEMO`. */
export async function grabarDemo(semilla: number = SEMILLA_DEMO): Promise<Demo> {
  const { app, deps } = testApp({ now: () => AHORA_DEMO });
  sembrarPersonas(deps.db, cargarPersonas(), deps.now());
  crearQuedada(deps.db, {
    id: ID_DEMO,
    sabado: SABADO_DEMO,
    semilla,
    maxRondas: deps.config.maxRondas,
    rapida: false,
    now: deps.now(),
    participantes: [...AGENTES_DEMO],
  });
  await lanzarNegociacion(deps, (req) => app.fetch(req), cargarCatalogo(deps.catalogoDir), ID_DEMO);
  await esperarNegociacion(deps, ID_DEMO);
  fs.rmSync(deps.config.webDir, { recursive: true, force: true });

  const q = leerQuedada(deps.db, ID_DEMO)!;
  const participantes = listarParticipantes(deps.db, ID_DEMO).map((p) => ({
    agente_id: p.agente_id,
    nombre: p.persona.personalidad.nombre,
    avatar: p.persona.personalidad.avatar,
    color: p.persona.personalidad.color,
    orden: p.orden,
  }));
  const eventos = eventosDesde(deps.db, ID_DEMO, 0)
    .filter((e) => e.tipo !== 'voto' && e.tipo !== 'reapertura')
    .map(({ quedada_id: _q, ...e }) => e);
  return { sabado: q.sabado, semilla: q.semilla, max_rondas: q.max_rondas, participantes, eventos };
}

/** Ordena las claves de los objetos (recursivo) para un JSON estable. */
function ordenar(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(ordenar);
  if (typeof x === 'object' && x !== null)
    return Object.fromEntries(
      Object.keys(x)
        .sort()
        .map((k) => [k, ordenar((x as Record<string, unknown>)[k])]),
    );
  return x;
}

/** JSON estable: claves ordenadas, 2 espacios y salto de línea final. */
export function serializarDemo(d: Demo): string {
  return `${JSON.stringify(ordenar(d), null, 2)}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const demo = await grabarDemo();
  fs.mkdirSync(path.dirname(RUTA_DEMO), { recursive: true });
  fs.writeFileSync(RUTA_DEMO, serializarDemo(demo));
  console.log(`${path.relative(process.cwd(), RUTA_DEMO)}: ${demo.eventos.length} eventos`);
}
