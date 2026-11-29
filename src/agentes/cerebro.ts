import type { OpcionEstructurada, Puntuacion, Respuesta, Turno } from '../a2a/mensajes.js';
import type { Dia, Persona, Plan, Temporal } from '../contenido/esquemas.js';
import { findeDesdeSabado } from '../motor/calendario.js';
import { combinar, TRASLADO_MIN, type OpcionCombinada } from '../motor/combinar.js';
import { cumple, type Violacion } from '../motor/filtro.js';
import { aMinutos, deMinutos, generarOpciones, type Opcion } from '../motor/opciones.js';
import { puntua } from '../motor/puntuacion.js';
import { umbral } from '../motor/umbral.js';
import type { OpcionNombrada, Permitidas, Proveedor } from './proveedores/index.js';

/**
 * Cerebro del agente (ARCHITECTURE §4.1 pasos 3-6): la parte estructurada de la Respuesta la calcula el código
 * con el motor y solo con datos estructurados del turno; el proveedor elige entre lo permitido y pone la voz.
 * `turno.voces_previas` no se lee en ningún punto. Invariante: toda `opcion` devuelta pasa `cumple` del propio
 * agente (temporales incluidas), cada plan por separado y, si es combinación, el bloque completo.
 */

/** Cuántas contraofertas de cada clase se ofrecen al proveedor. */
const MAX_POR_CLASE = 3;
/** Planes distintos que se prueban por pares para combinar. */
const MAX_PLANES_COMBINAR = 6;

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const clave = (o: OpcionEstructurada) => `${o.plan_id}|${o.plan_id_2 ?? ''}|${o.dia}|${o.hora_inicio}`;

const deOpcion = (o: Opcion): OpcionEstructurada => ({
  plan_id: o.plan.id,
  dia: o.dia,
  hora_inicio: o.inicio,
  duracion_min: o.plan.duracion_min,
  coste_pp: o.plan.coste_pp,
  zona: o.plan.zona,
});

const deCombinada = (c: OpcionCombinada): OpcionEstructurada => ({
  plan_id: c.plan_id,
  plan_id_2: c.plan_id_2,
  dia: c.dia,
  hora_inicio: c.inicio,
  duracion_min: c.duracion_min,
  coste_pp: c.coste_pp,
  zona: c.zona,
});

/**
 * Opciones del motor que representa una opción estructurada, con los datos del catálogo propio (nunca los
 * números que diga el mensaje): un plan a su hora o, si hay `plan_id_2`, los dos planes a su hora real y el
 * bloque completo (duraciones + traslado, costes sumados). null si algún plan no está en el catálogo.
 */
export function aOpciones(o: OpcionEstructurada, catalogo: Plan[], sabado: string): Opcion[] | null {
  const plan = catalogo.find((p) => p.id === o.plan_id);
  if (!plan) return null;
  const fecha = findeDesdeSabado(sabado)[o.dia];
  const a: Opcion = { plan, dia: o.dia, fecha, inicio: o.hora_inicio };
  if (o.plan_id_2 === undefined) return [a];
  const plan2 = catalogo.find((p) => p.id === o.plan_id_2);
  if (!plan2) return null;
  const ini = aMinutos(o.hora_inicio);
  const iniB = ini + plan.duracion_min + TRASLADO_MIN;
  const fin = iniB + plan2.duracion_min;
  if (fin > 24 * 60) return null;
  const b: Opcion = { plan: plan2, dia: o.dia, fecha, inicio: deMinutos(iniB) };
  const bloque: Opcion = { ...a, plan: { ...plan, duracion_min: fin - ini, coste_pp: plan.coste_pp + plan2.coste_pp } };
  return [a, b, bloque];
}

function violaciones(ops: Opcion[], persona: Persona, temporales: Temporal[]): Violacion[] {
  return ops.flatMap((o) => {
    const r = cumple(o, persona.preferencias, temporales);
    return r.ok ? [] : r.violaciones;
  });
}

/** Puntuación propia de una opción estructurada ya convertida: la media de sus planes, redondeada. */
function puntuar(ops: Opcion[], persona: Persona, temporales: Temporal[]): { puntos: number; motivo: string } {
  const planes = ops.length === 1 ? ops : ops.slice(0, 2);
  const ps = planes.map((o) => puntua(o, persona.preferencias, temporales));
  return { puntos: Math.round(ps.reduce((s, p) => s + p.puntos, 0) / ps.length), motivo: ps[0]!.motivo };
}

const nombreDe = (ops: Opcion[]) => (ops.length === 1 ? ops[0]!.plan.nombre : `${ops[0]!.plan.nombre} y ${ops[1]!.plan.nombre}`);

type Puntuada = { o: Opcion; puntos: number };

const ordenar = (xs: Puntuada[]) =>
  [...xs].sort((a, b) => b.puntos - a.puntos || cmp(a.o.plan.id, b.o.plan.id) || cmp(a.o.dia, b.o.dia) || cmp(a.o.inicio, b.o.inicio));

/** Primeras n opciones de planes distintos (la mejor de cada plan), respetando el orden. */
function mejoresPorPlan(xs: Puntuada[], n: number, dia?: Dia): Puntuada[] {
  const vistos = new Set<string>();
  const out: Puntuada[] = [];
  for (const x of xs) {
    if (out.length >= n) break;
    if ((dia && x.o.dia !== dia) || vistos.has(x.o.plan.id)) continue;
    vistos.add(x.o.plan.id);
    out.push(x);
  }
  return out;
}

const nombrada = (x: Puntuada): OpcionNombrada => ({ opcion: deOpcion(x.o), nombre: x.o.plan.nombre, puntos: x.puntos });

export function decidirTurno({
  turno,
  persona,
  catalogo,
  proveedor,
  prng,
}: {
  turno: Turno;
  persona: Persona;
  catalogo: Plan[];
  proveedor: Proveedor;
  prng: () => number;
}): Respuesta {
  const { preferencias: prefs } = persona;
  const temporales = turno.temporales;

  // (1)-(2) Opciones propias permitidas, ordenadas por puntuación propia (desempate plan.id, día, hora).
  const permitidas = ordenar(
    generarOpciones(catalogo, turno.sabado)
      .filter((o) => cumple(o, prefs, temporales).ok)
      .map((o) => ({ o, puntos: puntua(o, prefs, temporales).puntos })),
  );

  const permit: Permitidas = { aperturas: [], aceptable: null, contraofertas: [], vetos: [], mejor: null };
  const puntuaciones: Puntuacion[] = [];

  if (turno.propuestas.length === 0) {
    // (3) Apertura: las 1-2 mejores, de planes distintos.
    permit.aperturas = mejoresPorPlan(permitidas, 2).map(nombrada);
  } else {
    // (4) Puntúa o veta cada propuesta ajena.
    let mejor: { propuesta_id: string; nombre: string; puntos: number; ops: Opcion[] } | null = null;
    for (const p of turno.propuestas) {
      if (p.autor === persona.id) continue;
      const ops = aOpciones(p.opcion, catalogo, turno.sabado);
      if (!ops) {
        puntuaciones.push({ propuesta_id: p.id, puntos: 0, motivo: 'no conozco ese plan' });
        continue;
      }
      const v = violaciones(ops, persona, temporales);
      if (v.length) {
        puntuaciones.push({ propuesta_id: p.id, veto: v[0]!.categoria, motivo: v[0]!.detalle.slice(0, 160) });
        permit.vetos.push({ propuesta_id: p.id, categoria: v[0]!.categoria, nombre: nombreDe(ops) });
        continue;
      }
      const { puntos, motivo } = puntuar(ops, persona, temporales);
      puntuaciones.push({ propuesta_id: p.id, puntos, motivo });
      if (!mejor || puntos > mejor.puntos || (puntos === mejor.puntos && p.id < mejor.propuesta_id))
        mejor = { propuesta_id: p.id, nombre: nombreDe(ops), puntos, ops };
    }

    if (mejor) permit.mejor = { propuesta_id: mejor.propuesta_id, nombre: mejor.nombre, puntos: mejor.puntos };
    const viva = mejor ? turno.propuestas.find((p) => p.id === mejor.propuesta_id)! : null;

    if (mejor && viva && mejor.puntos >= umbral(turno.ronda, persona.personalidad.terquedad)) {
      permit.aceptable = { opcion: viva.opcion, nombre: mejor.nombre, puntos: mejor.puntos, propuesta_id: mejor.propuesta_id };
    } else {
      permit.contraofertas = contraofertas(permitidas, mejor?.ops[0] ?? null, turno, persona);
    }
  }

  // (5) El proveedor elige entre lo permitido y pone la voz; la parte estructurada la monta el código.
  const { eleccion, voz } = proveedor.decide(turno, permit, persona, prng);
  const rechazo: Respuesta = { voz, puntuaciones, decision: { tipo: 'rechaza' } };
  switch (eleccion.tipo) {
    case 'acepta':
      if (permit.aceptable?.propuesta_id !== eleccion.propuesta_id) return rechazo;
      return { voz, puntuaciones, decision: { tipo: 'acepta', propuesta_id: eleccion.propuesta_id } };
    case 'apertura':
    case 'contraoferta': {
      const lista = eleccion.tipo === 'apertura' ? permit.aperturas : permit.contraofertas;
      const opcion = eleccion.opcion.opcion;
      // Defensa en profundidad: solo sale una opción que está en la lista permitida y vuelve a pasar el filtro.
      if (!lista.some((x) => clave(x.opcion) === clave(opcion))) return rechazo;
      const ops = aOpciones(opcion, catalogo, turno.sabado);
      if (!ops || violaciones(ops, persona, temporales).length) return rechazo;
      return { voz, opcion, puntuaciones, decision: { tipo: 'contraoferta' } };
    }
    case 'rechaza':
      return rechazo;
  }
}

/**
 * Contraofertas permitidas: cambio de día u hora de la mejor propuesta viva, otro plan del mismo tipo y
 * combinaciones de dos planes (solo las que `combinar` acepta y vuelven a pasar el filtro). Sin propuesta viva
 * aceptable como base, las mejores opciones propias. Nunca repite una propuesta viva.
 */
function contraofertas(permitidas: Puntuada[], base: Opcion | null, turno: Turno, persona: Persona): OpcionNombrada[] {
  const vivas = new Set(turno.propuestas.map((p) => clave(p.opcion)));
  const out: OpcionNombrada[] = [];
  const vistas = new Set<string>();
  const anadir = (o: OpcionNombrada) => {
    const k = clave(o.opcion);
    if (vivas.has(k) || vistas.has(k)) return false;
    vistas.add(k);
    out.push(o);
    return true;
  };
  const anadirN = (xs: Puntuada[]) => {
    let n = 0;
    for (const x of xs) if (n < MAX_POR_CLASE && anadir(nombrada(x))) n++;
  };

  if (base) {
    anadirN(permitidas.filter((x) => x.o.plan.id === base.plan.id));
    anadirN(mejoresPorPlan(permitidas.filter((x) => x.o.plan.tipo === base.plan.tipo && x.o.plan.id !== base.plan.id), MAX_POR_CLASE));
  } else {
    anadirN(mejoresPorPlan(permitidas, MAX_POR_CLASE));
  }

  // Combinaciones de los mejores planes de cada día.
  const combinadas: OpcionNombrada[] = [];
  for (const dia of ['sabado', 'domingo'] as const) {
    const candidatas = mejoresPorPlan(permitidas, MAX_PLANES_COMBINAR, dia);
    const iniciosPorPlan = (id: string) => permitidas.filter((x) => x.o.dia === dia && x.o.plan.id === id);
    for (const a of candidatas)
      for (const b of candidatas) {
        if (a.o.plan.id === b.o.plan.id) continue;
        // Primera hora de inicio de `a` (en orden de puntuación) con la que la combinación cabe.
        for (const ia of iniciosPorPlan(a.o.plan.id)) {
          const c = combinar(ia.o, b.o, { prefs: persona.preferencias, temporales: turno.temporales });
          if (!c) continue;
          const opcion = deCombinada(c);
          const ops = aOpciones(opcion, [a.o.plan, b.o.plan], turno.sabado);
          if (!ops || violaciones(ops, persona, turno.temporales).length) continue;
          combinadas.push({ opcion, nombre: nombreDe(ops), puntos: Math.round((a.puntos + b.puntos) / 2) });
          break;
        }
      }
  }
  combinadas.sort((x, y) => y.puntos - x.puntos || cmp(clave(x.opcion), clave(y.opcion)));
  let n = 0;
  for (const c of combinadas) if (n < MAX_POR_CLASE && anadir(c)) n++;
  return out;
}
