import type { DatabaseSync } from 'node:sqlite';
import { crearClienteA2A, ErrorA2A, NoAutorizado, type CardMinima, type Fetch } from '../a2a/cliente.js';
import { MAX_PROPUESTAS, Respuesta, Turno, type OpcionEstructurada, type PropuestaViva } from '../a2a/mensajes.js';
import { obtenerSecreto, tokenAgente } from '../a2a/tokens.js';
import type { Plan } from '../contenido/esquemas.js';
import { comprobarFactibilidad } from '../motor/factibilidad.js';
import { generarOpciones, type Opcion } from '../motor/opciones.js';
import { mulberry32 } from '../motor/prng.js';
import { puntua } from '../motor/puntuacion.js';
import { votar, type Candidata } from '../motor/votacion.js';
import {
  actualizarEstado,
  insertarEvento,
  leerQuedada,
  listarParticipantes,
  ultimoSeqAntesDe,
  versionToken,
  type Evento,
  type EstadoQuedada,
  type MotivoCierre,
  type Participante,
  type TipoEvento,
} from '../quedadas/repo.js';
import { emitir, type Bus } from './bus.js';
import { aOpcionesMotor, puntuarOps, revalidar, type ParticipanteGuardia } from './guardia.js';

/**
 * Moderador por rondas (ARCHITECTURE §4.1, F2 y F5). Habla con los agentes SOLO por A2A, con
 * `crearClienteA2A({fetch})`; nunca importa `src/agentes/**` ni `src/a2a/servidor.ts` (test de aislamiento).
 * Decide solo con la parte estructurada de cada `Respuesta`: la voz se guarda y se reenvía como cita, nunca se
 * interpreta. Todo es determinista con la semilla (sin Math.random ni Date.now); `creado_el` sale de `now()`.
 *
 * Cada mensaje es un evento con `seq` creciente: la numeración empieza tras los eventos de versiones
 * anteriores, así que reejecutar la misma versión (reanudación tras un reinicio) reproduce los mismos `seq` y
 * `emitir` ignora los ya guardados.
 *
 * Regla de acuerdo (supuesta, ver warnings de la spec): al final de cada ronda hay acuerdo sobre una propuesta
 * viva si cada participante, en esa ronda, o bien la ha aceptado (`acepta <id>`), o bien es su autor y no ha
 * aceptado otra. El autor cuenta como aceptante de la suya mientras conteste con `contraoferta` o `rechaza`; un
 * turno sin respuesta válida (timeout, 401, 413, respuesta inválida) no apoya nada. Es el único modo de que una
 * apertura compartida cierre, porque un agente nunca puntúa ni acepta su propia propuesta.
 */

/** Tope de mensajes de agente por negociación (ARCHITECTURE §4.2). */
export const MAX_MENSAJES = 300;
/** Voces previas que viajan en cada turno, como cita (las más recientes). */
const MAX_VOCES_PREVIAS = 6;

export const TEXTO_RONDA_1 = 'Ronda 1. Cada uno trae su propuesta.';
export const TEXTO_SIN_PLAN = 'No hay ningún plan que cumpla las líneas rojas de todos';
/** Tras una reapertura (version > 0), las temporales del rechazo dejan sin plan posible. */
export const TEXTO_SIN_PLAN_REAPERTURA = 'Con este cambio no queda ningún plan que os valga a todos';
export const ETIQUETA_VOTACION = 'Elegido por votación';
export const noResponde = (nombre: string) => `${nombre} no responde`;

export interface ContextoNegociacion {
  db: DatabaseSync;
  bus: Bus;
  fetch: Fetch;
  config: { baseUrl: string; turnoPausaMs: number; turnoTimeoutMs: number };
  catalogo: Plan[];
  now: () => Date;
  log: { warn(msg: string): void };
  quedadaId: string;
  semilla: number;
  /** `version_plan` de la quedada al empezar esta negociación (0 en la primera). */
  version: number;
  /** Solo para tests: tope de mensajes de agente (por defecto `MAX_MENSAJES`). */
  maxMensajes?: number;
}

export interface ResultadoNegociacion {
  estado: EstadoQuedada;
  motivo: MotivoCierre;
  /** Última ronda jugada (0 si no empezó). */
  rondas: number;
}

/** Propuesta viva interna: los autores son quien la propuso (y quien propuso la misma opción a la vez). */
type Viva = { id: string; autores: string[]; opcion: OpcionEstructurada; puntuaciones: Record<string, number>; creada: number };

type ResultadoTurno =
  | { tipo: 'respuesta'; r: Respuesta }
  | { tipo: 'timeout' }
  | { tipo: 'descartado'; motivo: 'respuesta_no_valida' | 'no_autorizado' | 'cuerpo_demasiado_grande' | 'error_a2a' };

const clave = (o: OpcionEstructurada) => `${o.plan_id}|${o.plan_id_2 ?? ''}|${o.dia}|${o.hora_inicio}`;

/** Orden fijo de turno: Fisher-Yates con mulberry32(semilla) sobre los participantes en su `orden`. */
export function ordenDeTurno<T>(participantes: T[], semilla: number): T[] {
  const prng = mulberry32(semilla);
  const xs = [...participantes];
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1));
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
  }
  return xs;
}

const esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export async function negociar(ctx: ContextoNegociacion): Promise<ResultadoNegociacion> {
  const { db, config, catalogo, quedadaId, version } = ctx;
  const quedada = leerQuedada(db, quedadaId);
  if (!quedada) throw new Error('quedada inexistente');
  const participantes = listarParticipantes(db, quedadaId);
  const maxRondas = quedada.max_rondas;
  const maxMensajes = ctx.maxMensajes ?? MAX_MENSAJES;
  const nombre = (id: string) => participantes.find((p) => p.agente_id === id)?.persona.personalidad.nombre ?? id;
  const guardianes: ParticipanteGuardia[] = participantes.map((p) => ({
    agente_id: p.agente_id,
    preferencias: p.persona.preferencias,
    temporales: p.temporales,
  }));

  let seq = ultimoSeqAntesDe(db, quedadaId, version);
  let ronda = 0;
  /** Arma el evento siguiente (seq+1) sin guardarlo ni emitirlo. */
  function armarEvento(tipo: TipoEvento, payload: unknown, agente_id: string | null = null): Evento {
    seq += 1;
    return {
      quedada_id: quedadaId,
      seq,
      tipo,
      ronda,
      version_plan: version,
      agente_id,
      payload,
      creado_el: ctx.now().toISOString(),
    };
  }
  async function evento(tipo: TipoEvento, payload: unknown, agente_id: string | null = null) {
    const nuevo = emitir(db, ctx.bus, armarEvento(tipo, payload, agente_id));
    // Solo se espera en los eventos nuevos: al reanudar, los ya guardados se reproducen sin pausa.
    if (nuevo && config.turnoPausaMs > 0) await esperar(config.turnoPausaMs);
  }

  async function cerrar(estado: EstadoQuedada, motivo: MotivoCierre): Promise<ResultadoNegociacion> {
    actualizarEstado(db, quedadaId, { estado, motivo_cierre: motivo, cerrada_el: estado === 'esperando_aprobaciones' ? null : ctx.now().toISOString() });
    await evento('cierre', { estado, motivo });
    return { estado, motivo, rondas: ronda };
  }

  // (1) Factibilidad previa con persona_json + temporales de todos.
  const opciones = generarOpciones(catalogo, quedada.sabado);
  const factibilidad = comprobarFactibilidad(
    participantes.map((p) => ({ nombre: p.persona.personalidad.nombre, prefs: p.persona.preferencias, temporales: p.temporales })),
    opciones,
  );
  if (!factibilidad.factible) {
    const reapertura = version > 0;
    await evento('moderador', {
      texto: reapertura ? TEXTO_SIN_PLAN_REAPERTURA : TEXTO_SIN_PLAN,
      resumen: factibilidad.resumen,
      choques: factibilidad.choques,
    });
    return cerrar('sin_acuerdo', reapertura ? 'sin_plan_reapertura' : 'sin_plan');
  }

  // Cliente A2A, cards y tokens (HMAC en proceso: nunca salen a logs ni a eventos).
  const cliente = crearClienteA2A({ fetch: ctx.fetch });
  const secreto = obtenerSecreto(db);
  const cards = new Map<string, CardMinima>();
  const orden = ordenDeTurno(participantes, ctx.semilla);

  let vivas: Viva[] = [];
  let creadas = 0;
  const voces: { autor: string; cita: string }[] = [];
  let mensajes = 0;
  const timeoutsSeguidos = new Map<string, number>();

  async function turno(p: Participante, t: Turno): Promise<ResultadoTurno> {
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const limite = new Promise<'timeout'>((ok) => (temporizador = setTimeout(() => ok('timeout'), config.turnoTimeoutMs)));
    const peticion = (async () => {
      let card = cards.get(p.agente_id);
      if (!card) {
        card = await cliente.resolverCard(config.baseUrl, p.agente_id);
        cards.set(p.agente_id, card);
      }
      const token = tokenAgente(secreto, p.agente_id, versionToken(db, p.agente_id));
      return cliente.enviarTurno(card, token, JSON.stringify(t));
    })();
    try {
      const r = await Promise.race([peticion, limite]);
      if (r === 'timeout') {
        peticion.catch(() => {});
        return { tipo: 'timeout' };
      }
      let datos: unknown;
      try {
        datos = JSON.parse(r.texto);
      } catch {
        return { tipo: 'descartado', motivo: 'respuesta_no_valida' };
      }
      const v = Respuesta.safeParse(datos);
      return v.success ? { tipo: 'respuesta', r: v.data } : { tipo: 'descartado', motivo: 'respuesta_no_valida' };
    } catch (e) {
      if (e instanceof NoAutorizado) return { tipo: 'descartado', motivo: 'no_autorizado' };
      if (e instanceof ErrorA2A && /HTTP 413/.test(e.message)) return { tipo: 'descartado', motivo: 'cuerpo_demasiado_grande' };
      return { tipo: 'descartado', motivo: 'error_a2a' };
    } finally {
      clearTimeout(temporizador);
    }
  }

  const aPublica = (v: Viva): PropuestaViva => ({ id: v.id, autor: v.autores[0]!, opcion: v.opcion, puntuaciones: { ...v.puntuaciones } });

  /** Puntuación de un participante a una viva: la suya si la dio; si no (p. ej. el autor), la calcula el motor. */
  function puntosDe(p: Participante, v: Viva): number {
    const dada = v.puntuaciones[p.agente_id];
    if (dada !== undefined) return dada;
    const ops = aOpcionesMotor(v.opcion, catalogo, quedada!.sabado);
    return ops ? puntuarOps(ops, p.persona.preferencias, p.temporales) : 0;
  }

  /** Añade una contraoferta como viva (o suma autor si ya hay una igual); con más de 6, descarta una. */
  async function anadirPropuesta(autor: string, opcion: OpcionEstructurada): Promise<string> {
    const igual = vivas.find((v) => clave(v.opcion) === clave(opcion));
    if (igual) {
      if (!igual.autores.includes(autor)) igual.autores.push(autor);
      return igual.id;
    }
    creadas += 1;
    const nueva: Viva = { id: `p${creadas}`, autores: [autor], opcion, puntuaciones: {}, creada: creadas };
    vivas.push(nueva);
    if (vivas.length > MAX_PROPUESTAS) {
      // Criterio determinista: la de peor puntuación mínima entre las anteriores; a igualdad, la más antigua.
      const minima = (v: Viva) => Math.min(...participantes.map((p) => puntosDe(p, v)));
      const fuera = vivas
        .filter((v) => v !== nueva)
        .sort((a, b) => minima(a) - minima(b) || a.creada - b.creada)[0]!;
      vivas = vivas.filter((v) => v !== fuera);
      await evento('descartado', { motivo: 'max_propuestas', propuesta_id: fuera.id });
    }
    return nueva.id;
  }

  /** Revalida con la guardia; si falla, evento `descartado` y false. */
  async function pasaGuardia(opcion: OpcionEstructurada, propuesta_id: string | null): Promise<Opcion[] | null> {
    const g = revalidar(opcion, catalogo, guardianes, quedada!.sabado);
    if (g.ok) return g.ops;
    await evento('descartado', {
      motivo: 'guardia',
      propuesta_id,
      violaciones: g.violaciones.map((v) => ({ agente_id: v.agente_id, categoria: v.categoria })),
    });
    return null;
  }

  async function publicarPlan(
    opcion: OpcionEstructurada,
    ops: Opcion[],
    motivo: 'acuerdo' | 'votacion',
    propuesta_id: string | null,
    explicacion?: string,
  ): Promise<ResultadoNegociacion> {
    const principal = ops[0]!;
    const segundo = ops.length > 1 ? ops[1]! : null;
    const bloque = ops[ops.length - 1]!;
    const plan = {
      plan_id: principal.plan.id,
      ...(segundo ? { plan_id_2: segundo.plan.id } : {}),
      dia: opcion.dia,
      fecha: principal.fecha,
      hora_inicio: principal.inicio,
      duracion_min: bloque.plan.duracion_min,
      coste_pp: bloque.plan.coste_pp,
      zona: segundo && segundo.plan.zona !== principal.plan.zona ? `${principal.plan.zona} y ${segundo.plan.zona}` : principal.plan.zona,
      nombre: segundo ? `${principal.plan.nombre} y ${segundo.plan.nombre}` : principal.plan.nombre,
      como_llegar: principal.plan.como_llegar,
      ...(principal.plan.url_oficial ? { url_oficial: principal.plan.url_oficial } : {}),
      ...(principal.plan.busqueda_sugerida ? { busqueda_sugerida: principal.plan.busqueda_sugerida } : {}),
      en_casa: principal.plan.en_casa,
      plan_tipo: principal.plan.plan_tipo,
      revisado_el: principal.plan.revisado_el,
      motivo,
      propuesta_id,
      ...(motivo === 'votacion' ? { etiqueta: ETIQUETA_VOTACION, explicacion } : {}),
    };
    const nuevaVersion = version + 1;
    // plan_final, estado de la quedada y cierre en una sola transacción: una caída antes del COMMIT deja la
    // quedada en `negociando` con la version original y la reanudación reproduce los mismos seq.
    const estado: EstadoQuedada = 'esperando_aprobaciones';
    const pendientes: Evento[] = [];
    const seqAntes = seq;
    db.exec('BEGIN');
    try {
      const guardar = (ev: Evento) => {
        if (insertarEvento(db, ev)) pendientes.push(ev);
      };
      guardar(armarEvento('plan_final', plan));
      actualizarEstado(db, quedadaId, { plan_final: plan, version_plan: nuevaVersion, estado, motivo_cierre: motivo, cerrada_el: null });
      guardar(armarEvento('cierre', { estado, motivo }));
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      seq = seqAntes;
      throw e;
    }
    for (const ev of pendientes) {
      ctx.bus.publicar(ev);
      if (config.turnoPausaMs > 0) await esperar(config.turnoPausaMs);
    }
    return { estado, motivo, rondas: ronda };
  }

  /** (5) Votación sobre las vivas y, si ninguna pasa la guardia, sobre todas las opciones válidas para todos. */
  async function votacion(): Promise<ResultadoNegociacion> {
    const deVivas: { c: Candidata; opcion: OpcionEstructurada; propuesta_id: string | null }[] = vivas.map((v) => ({
      c: { id: v.id, puntuaciones: participantes.map((p) => puntosDe(p, v)), vetada: false, coste_pp: v.opcion.coste_pp },
      opcion: v.opcion,
      propuesta_id: v.id,
    }));
    const validas = factibilidad.factible ? factibilidad.validas : [];
    const deValidas = validas.map((o) => ({
      c: {
        id: `${o.plan.id}|${o.dia}|${o.inicio}`,
        puntuaciones: participantes.map((p) => puntua(o, p.persona.preferencias, p.temporales).puntos),
        vetada: false,
        coste_pp: o.plan.coste_pp,
      },
      opcion: {
        plan_id: o.plan.id,
        dia: o.dia,
        hora_inicio: o.inicio,
        duracion_min: o.plan.duracion_min,
        coste_pp: o.plan.coste_pp,
        zona: o.plan.zona,
      } satisfies OpcionEstructurada,
      propuesta_id: null,
    }));
    for (const grupo of [deVivas, deValidas]) {
      let restantes = grupo;
      for (;;) {
        const g = votar(restantes.map((x) => x.c));
        if (!g) break;
        const elegida = restantes.find((x) => x.c.id === g.id)!;
        const ops = await pasaGuardia(elegida.opcion, elegida.propuesta_id);
        if (ops) return publicarPlan(elegida.opcion, ops, 'votacion', elegida.propuesta_id, g.texto);
        restantes = restantes.filter((x) => x !== elegida);
      }
    }
    // Inalcanzable: las válidas pasan el filtro de todos por construcción (paso 2).
    throw new Error('votación sin candidata válida');
  }

  // (2)-(3) Rondas.
  for (ronda = 1; ronda <= maxRondas; ronda++) {
    await evento('moderador', { texto: ronda === 1 ? TEXTO_RONDA_1 : `Ronda ${ronda} de ${maxRondas}.` });
    /** Lo que apoya cada participante en esta ronda (ids de vivas). */
    const apoyos = new Map<string, Set<string>>();

    for (const p of orden) {
      if (mensajes >= maxMensajes) {
        // (9) Tope de mensajes: el siguiente se descarta sin enviarse y se pasa a votación.
        await evento('descartado', { motivo: 'max_mensajes' }, p.agente_id);
        ctx.log.warn('negociación: tope de mensajes alcanzado, se pasa a votación');
        return votacion();
      }
      const t: Turno = {
        quedada_id: quedadaId,
        ronda,
        max_rondas: maxRondas,
        sabado: quedada.sabado,
        semilla: ctx.semilla,
        temporales: p.temporales,
        propuestas: ronda === 1 ? [] : vivas.map(aPublica),
        voces_previas: ronda === 1 ? [] : voces.slice(-MAX_VOCES_PREVIAS),
      };
      mensajes += 1;
      const res = await turno(p, t);

      if (res.tipo === 'timeout') {
        const n = (timeoutsSeguidos.get(p.agente_id) ?? 0) + 1;
        timeoutsSeguidos.set(p.agente_id, n);
        await evento('moderador', { texto: noResponde(nombre(p.agente_id)) }, p.agente_id);
        if (n >= 2) return cerrar('cancelada', 'agente_no_responde');
        apoyos.set(p.agente_id, new Set());
        continue;
      }
      timeoutsSeguidos.set(p.agente_id, 0);
      if (res.tipo === 'descartado') {
        ctx.log.warn(`negociación: mensaje de agente descartado (${res.motivo})`);
        await evento('descartado', { motivo: res.motivo }, p.agente_id);
        apoyos.set(p.agente_id, new Set());
        continue;
      }

      const { r } = res;
      const vetadas: string[] = [];
      for (const s of r.puntuaciones) {
        const v = vivas.find((x) => x.id === s.propuesta_id);
        if (!v || v.autores.includes(p.agente_id)) continue;
        if ('veto' in s) vetadas.push(v.id);
        else v.puntuaciones[p.agente_id] = s.puntos;
      }
      // Un veto mata la propuesta.
      vivas = vivas.filter((v) => !vetadas.includes(v.id));
      let propuesta_id: string | undefined;
      if (r.decision.tipo === 'contraoferta' && r.opcion) propuesta_id = await anadirPropuesta(p.agente_id, r.opcion);
      const apoyo = new Set<string>();
      if (r.decision.tipo === 'acepta') {
        if (vivas.some((v) => v.id === (r.decision as { propuesta_id: string }).propuesta_id)) apoyo.add(r.decision.propuesta_id);
      } else for (const v of vivas) if (v.autores.includes(p.agente_id)) apoyo.add(v.id);
      apoyos.set(p.agente_id, apoyo);
      voces.push({ autor: p.agente_id, cita: r.voz });

      await evento(
        'agente',
        {
          nombre: nombre(p.agente_id),
          voz: r.voz,
          ...(r.opcion ? { opcion: r.opcion } : {}),
          ...(propuesta_id ? { propuesta_id } : {}),
          puntuaciones: r.puntuaciones,
          decision: r.decision,
        },
        p.agente_id,
      );
    }

    // (4) Acuerdo: una viva apoyada por todos en esta ronda (orden de creación).
    for (const v of [...vivas]) {
      const todos = participantes.every((p) => {
        const a = apoyos.get(p.agente_id);
        return a !== undefined && a.has(v.id);
      });
      if (!todos) continue;
      const ops = await pasaGuardia(v.opcion, v.id);
      if (ops) return publicarPlan(v.opcion, ops, 'acuerdo', v.id);
      vivas = vivas.filter((x) => x !== v);
    }
  }
  ronda = maxRondas;
  return votacion();
}
