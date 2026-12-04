import type { Turno } from '../../a2a/mensajes.js';
import {
  contarFrases,
  MAX_FRASES,
  MAX_VOZ,
  rellenar,
  type Dia,
  type Persona,
  type Situacion,
  type Tono,
  type Voces,
} from '../../contenido/esquemas.js';
import type { Eleccion, OpcionNombrada, Permitidas, Proveedor } from './index.js';

/**
 * Proveedor `scripted`: elige con el `prng` entre lo permitido y escribe la voz con las plantillas de
 * `content/voces/scripted.json`. Es determinista por semilla y nunca lee `turno.voces_previas` ni ningún
 * texto de otro agente: el turno ni siquiera se consulta.
 */

const DIA_TEXTO: Record<Dia, string> = { sabado: 'sábado', domingo: 'domingo' };

const elegir = <T>(xs: readonly T[], prng: () => number): T => xs[Math.min(xs.length - 1, Math.floor(prng() * xs.length))]!;

/** Deja la voz dentro de `Respuesta.voz`: espacios normalizados, ≤ 3 frases y ≤ 280 caracteres. */
export function ajustarVoz(texto: string): string {
  let t = texto.replace(/\s+/g, ' ').trim();
  const frases = t.match(/[^.!?…]*(?:[.!?…]+|$)/g)?.filter((f) => f.trim()) ?? [];
  if (frases.length > MAX_FRASES) t = frases.slice(0, MAX_FRASES).join('').trim();
  if (t.length > MAX_VOZ) t = `${t.slice(0, MAX_VOZ - 1).trimEnd()}…`;
  return t && contarFrases(t) <= MAX_FRASES ? t : 'Vale.';
}

/** Voz de una situación y tono: plantilla y muletilla al azar (del `prng`), huecos rellenos y ajustada. */
export function escribirVoz(
  voces: Voces,
  situacion: Situacion,
  tono: Tono,
  muletillas: readonly string[],
  valores: { plan: string; dia: string; hora: string },
  prng: () => number,
): string {
  const plantilla = elegir(voces[situacion][tono], prng);
  const muletilla = elegir(muletillas, prng);
  return ajustarVoz(rellenar(plantilla, { ...valores, muletilla }));
}

function situacionYValores(e: Eleccion, p: Permitidas): { situacion: Situacion; plan: string; op?: OpcionNombrada } {
  switch (e.tipo) {
    case 'apertura':
      return { situacion: 'apertura', plan: e.opcion.nombre, op: e.opcion };
    case 'acepta': {
      const a = p.aceptable!;
      return { situacion: a.puntos >= 8 ? 'acepta' : 'cede', plan: a.nombre, op: a };
    }
    case 'contraoferta':
      if (p.vetos.length) return { situacion: 'veto', plan: p.vetos[0]!.nombre, op: e.opcion };
      if (p.mejor && p.mejor.puntos >= 6) return { situacion: 'puntua_alto', plan: p.mejor.nombre, op: e.opcion };
      if (p.mejor && p.mejor.puntos <= 3) return { situacion: 'puntua_bajo', plan: p.mejor.nombre, op: e.opcion };
      return { situacion: 'contraoferta', plan: e.opcion.nombre, op: e.opcion };
    case 'rechaza':
      return { situacion: 'rechaza', plan: p.mejor?.nombre ?? p.vetos[0]?.nombre ?? '' };
  }
}

export function scripted(voces: Voces): Proveedor {
  return {
    decide(_turno: Turno, permitidas: Permitidas, persona: Persona, prng: () => number) {
      let eleccion: Eleccion;
      if (permitidas.aceptable) eleccion = { tipo: 'acepta', propuesta_id: permitidas.aceptable.propuesta_id };
      else if (permitidas.aperturas.length) eleccion = { tipo: 'apertura', opcion: elegir(permitidas.aperturas, prng) };
      else if (permitidas.contraofertas.length)
        eleccion = { tipo: 'contraoferta', opcion: elegir(permitidas.contraofertas, prng) };
      else eleccion = { tipo: 'rechaza' };

      const { situacion, plan, op } = situacionYValores(eleccion, permitidas);
      const valores = { plan, dia: op ? DIA_TEXTO[op.opcion.dia] : '', hora: op?.opcion.hora_inicio ?? '' };
      const voz = escribirVoz(voces, situacion, persona.personalidad.tono, persona.personalidad.muletillas, valores, prng);
      return { eleccion, voz };
    },
  };
}
