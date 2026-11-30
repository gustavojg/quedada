/**
 * Esquema de un agente (personalidad + preferencias) compartido por la web y el servidor. Módulo PURO: sin
 * React, Next, Astryx ni zod (lo importa src/routes/agentes.ts con `../web/src/lib/agente.js`).
 *
 * Las reglas son las mismas que `Personalidad`, `Preferencias` y `LineaRoja` de src/contenido/esquemas.ts
 * (lo comprueba agente.test.ts con las 4 personas y variantes): aquí solo cambian los mensajes, escritos de
 * tú y con punto final para pintarse bajo cada campo (brain/design.md, «Textos»), y que se devuelven TODOS
 * los errores con su ruta (`preferencias.franjas.sabado[0].hasta`). El servidor vuelve a pasar zod como red
 * de seguridad.
 */

export const INTERESES = ['cultura', 'naturaleza', 'comida', 'deporte', 'fiesta', 'tranquilo'] as const;
export type InteresEntrada = (typeof INTERESES)[number];

export const TONOS = ['entusiasta', 'perezoso', 'ahorrador', 'aventurero', 'neutro'] as const;
export type TonoEntrada = (typeof TONOS)[number];

/** Tono en texto, junto al nombre (tarjetas de «Mis agentes» y «Nueva quedada»). */
export const TEXTO_TONO: Record<TonoEntrada, string> = {
  entusiasta: 'La entusiasta',
  perezoso: 'El del sofá',
  ahorrador: 'La de presupuesto ajustado',
  aventurero: 'El aventurero',
  neutro: 'Sin manías',
};

export const AMBIENTES = ['interior', 'exterior', 'igual'] as const;
export const DIAS = ['sabado', 'domingo'] as const;

export const TIPOS_LINEA_ROJA = ['distancia_max', 'sin_coche', 'tipos_excluidos', 'coste_max', 'ambiente_obligatorio'] as const;
export type TipoLineaRoja = (typeof TIPOS_LINEA_ROJA)[number];

/** Nombre de cada tipo de línea roja de cara a la persona (selector «Añadir línea roja»). */
export const ETIQUETA_LINEA_ROJA: Record<TipoLineaRoja, string> = {
  distancia_max: 'A menos de X min',
  sin_coche: 'Sin coche',
  tipos_excluidos: 'Sin un tipo de plan',
  coste_max: 'Máx. X €',
  ambiente_obligatorio: 'Solo interior o exterior',
};

/** Avatares disponibles: los 4 de ejemplo y el genérico de un agente propio (src/ui/Hilo.tsx). */
export const AVATARES = ['propio', 'lucia', 'marcos', 'ana', 'dani'] as const;

export interface FranjaEntrada {
  desde: string;
  hasta: string;
}

export type LineaRojaEntrada =
  | { tipo: 'distancia_max'; minutos: number }
  | { tipo: 'sin_coche' }
  | { tipo: 'tipos_excluidos'; tipos: string[] }
  | { tipo: 'coste_max'; euros: number }
  | { tipo: 'ambiente_obligatorio'; ambiente: 'interior' | 'exterior' };

export interface PersonalidadEntrada {
  nombre: string;
  avatar: string;
  color: string;
  tono: TonoEntrada;
  terquedad: number;
  muletillas: string[];
}

export interface PreferenciasEntrada {
  presupuesto_max: number;
  intereses: InteresEntrada[];
  energia: number;
  franjas: { sabado: FranjaEntrada[]; domingo: FranjaEntrada[] };
  ambiente: (typeof AMBIENTES)[number];
  lineas_rojas: LineaRojaEntrada[];
}

export interface AgenteEntrada {
  plantilla?: string;
  personalidad: PersonalidadEntrada;
  preferencias: PreferenciasEntrada;
}

export interface ErrorCampo {
  campo: string;
  motivo: string;
}

export type Validacion = { ok: true; valor: AgenteEntrada } | { ok: false; errores: ErrorCampo[] };

/** Mensajes bajo cada campo (brain/design.md, «Textos»). */
export const MOTIVO = {
  cuerpo: 'Faltan los datos del agente.',
  bloque: 'Falta este bloque.',
  sobra: 'Este campo no se admite.',
  plantilla: 'Esa plantilla no existe.',
  nombre: 'El nombre es obligatorio.',
  nombreLargo: 'El nombre tiene como mucho 40 caracteres.',
  avatar: 'El avatar va en minúsculas, números y guiones.',
  color: 'El color va con el formato #RRGGBB.',
  tono: 'Elige un tono de la lista.',
  terquedad: 'La terquedad va de 1 a 5.',
  muletillas: 'Pon entre 1 y 5 muletillas.',
  muletilla: 'Cada muletilla lleva de 1 a 60 caracteres.',
  presupuesto: 'El presupuesto no puede ser negativo.',
  presupuestoNumero: 'El presupuesto es una cifra en euros.',
  intereses: 'Elige los intereses de la lista.',
  energia: 'La energía va de 1 a 3.',
  franjas: 'Faltan las franjas del sábado y del domingo.',
  dia: 'Las franjas de este día van en una lista.',
  franja: 'Cada franja lleva hora de inicio y de fin.',
  hora: 'La hora va con el formato HH:MM.',
  franjaInvertida: 'La franja acaba antes de empezar: revisa la hora de fin.',
  ambiente: 'Elige interior, exterior o igual.',
  lineasRojas: 'Las líneas rojas van en una lista.',
  lineaRoja: 'Esa línea roja no existe.',
  minutos: 'Los minutos son un número entero mayor que 0.',
  euros: 'Los euros no pueden ser negativos.',
  tipos: 'Elige al menos un tipo de plan.',
  ambienteLinea: 'Elige interior o exterior.',
} as const;

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const AVATAR = /^[a-z0-9-]+$/;
const COLOR = /^#[0-9A-Fa-f]{6}$/;

type Obj = Record<string, unknown>;
const esObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const esNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const esEntero = (x: unknown): x is number => esNum(x) && Number.isInteger(x);
const enLista = <T extends string>(lista: readonly T[], x: unknown): x is T => typeof x === 'string' && (lista as readonly string[]).includes(x);

/** Valida la entrada de crear o editar un agente y devuelve todos los errores, en el orden del formulario. */
export function validarAgente(entrada: unknown): Validacion {
  const errores: ErrorCampo[] = [];
  const error = (campo: string, motivo: string) => errores.push({ campo, motivo });
  /** Claves no admitidas de un objeto estricto (como `z.strictObject`). */
  const sobran = (o: Obj, ruta: string, admitidas: readonly string[]) => {
    for (const k of Object.keys(o)) if (!admitidas.includes(k)) error(ruta ? `${ruta}.${k}` : k, MOTIVO.sobra);
  };

  if (!esObj(entrada)) return { ok: false, errores: [{ campo: '(cuerpo)', motivo: MOTIVO.cuerpo }] };
  sobran(entrada, '', ['plantilla', 'personalidad', 'preferencias']);
  if (entrada.plantilla !== undefined && (typeof entrada.plantilla !== 'string' || !AVATAR.test(entrada.plantilla))) error('plantilla', MOTIVO.plantilla);

  // Personalidad
  const per = entrada.personalidad;
  let personalidad: PersonalidadEntrada | null = null;
  if (!esObj(per)) error('personalidad', MOTIVO.bloque);
  else {
    const n0 = errores.length;
    sobran(per, 'personalidad', ['nombre', 'avatar', 'color', 'tono', 'terquedad', 'muletillas']);
    const nombre = typeof per.nombre === 'string' ? per.nombre.trim() : '';
    if (nombre.length === 0) error('personalidad.nombre', MOTIVO.nombre);
    else if (nombre.length > 40) error('personalidad.nombre', MOTIVO.nombreLargo);
    if (typeof per.avatar !== 'string' || !AVATAR.test(per.avatar)) error('personalidad.avatar', MOTIVO.avatar);
    if (typeof per.color !== 'string' || !COLOR.test(per.color)) error('personalidad.color', MOTIVO.color);
    if (!enLista(TONOS, per.tono)) error('personalidad.tono', MOTIVO.tono);
    if (!esEntero(per.terquedad) || per.terquedad < 1 || per.terquedad > 5) error('personalidad.terquedad', MOTIVO.terquedad);
    let muletillas: string[] = [];
    if (!Array.isArray(per.muletillas) || per.muletillas.length < 1 || per.muletillas.length > 5) error('personalidad.muletillas', MOTIVO.muletillas);
    else
      muletillas = per.muletillas.map((m, i) => {
        const t = typeof m === 'string' ? m.trim() : '';
        if (t.length < 1 || t.length > 60) error(`personalidad.muletillas[${i}]`, MOTIVO.muletilla);
        return t;
      });
    if (errores.length === n0)
      personalidad = {
        nombre,
        avatar: per.avatar as string,
        color: per.color as string,
        tono: per.tono as TonoEntrada,
        terquedad: per.terquedad as number,
        muletillas,
      };
  }

  // Preferencias
  const pre = entrada.preferencias;
  let preferencias: PreferenciasEntrada | null = null;
  if (!esObj(pre)) error('preferencias', MOTIVO.bloque);
  else {
    const n0 = errores.length;
    sobran(pre, 'preferencias', ['presupuesto_max', 'intereses', 'energia', 'franjas', 'ambiente', 'lineas_rojas']);
    if (!esNum(pre.presupuesto_max)) error('preferencias.presupuesto_max', MOTIVO.presupuestoNumero);
    else if (pre.presupuesto_max < 0) error('preferencias.presupuesto_max', MOTIVO.presupuesto);
    if (!Array.isArray(pre.intereses)) error('preferencias.intereses', MOTIVO.intereses);
    else pre.intereses.forEach((x, i) => enLista(INTERESES, x) || error(`preferencias.intereses[${i}]`, MOTIVO.intereses));
    if (!esEntero(pre.energia) || pre.energia < 1 || pre.energia > 3) error('preferencias.energia', MOTIVO.energia);
    validarFranjas(pre.franjas, error, sobran);
    if (!enLista(AMBIENTES, pre.ambiente)) error('preferencias.ambiente', MOTIVO.ambiente);
    if (!Array.isArray(pre.lineas_rojas)) error('preferencias.lineas_rojas', MOTIVO.lineasRojas);
    else pre.lineas_rojas.forEach((l, i) => validarLineaRoja(l, `preferencias.lineas_rojas[${i}]`, error, sobran));
    if (errores.length === n0) preferencias = pre as unknown as PreferenciasEntrada;
  }

  if (errores.length || !personalidad || !preferencias) return { ok: false, errores };
  const valor: AgenteEntrada = { personalidad, preferencias: structuredClone(preferencias) };
  if (typeof entrada.plantilla === 'string') valor.plantilla = entrada.plantilla;
  return { ok: true, valor };
}

type Anotar = (campo: string, motivo: string) => void;
type Sobran = (o: Obj, ruta: string, admitidas: readonly string[]) => void;

function validarFranjas(franjas: unknown, error: Anotar, sobran: Sobran) {
  const ruta = 'preferencias.franjas';
  if (!esObj(franjas)) return error(ruta, MOTIVO.franjas);
  sobran(franjas, ruta, DIAS);
  for (const dia of DIAS) {
    const lista = franjas[dia];
    if (!Array.isArray(lista)) {
      error(`${ruta}.${dia}`, MOTIVO.dia);
      continue;
    }
    lista.forEach((f, i) => {
      const r = `${ruta}.${dia}[${i}]`;
      if (!esObj(f)) return error(r, MOTIVO.franja);
      sobran(f, r, ['desde', 'hasta']);
      const desdeOk = typeof f.desde === 'string' && HORA.test(f.desde);
      const hastaOk = typeof f.hasta === 'string' && HORA.test(f.hasta);
      if (!desdeOk) error(`${r}.desde`, MOTIVO.hora);
      if (!hastaOk) error(`${r}.hasta`, MOTIVO.hora);
      else if (desdeOk && (f.desde as string) >= (f.hasta as string)) error(`${r}.hasta`, MOTIVO.franjaInvertida);
    });
  }
}

function validarLineaRoja(l: unknown, ruta: string, error: Anotar, sobran: Sobran) {
  if (!esObj(l) || !enLista(TIPOS_LINEA_ROJA, l.tipo)) return error(`${ruta}.tipo`, MOTIVO.lineaRoja);
  switch (l.tipo) {
    case 'distancia_max':
      sobran(l, ruta, ['tipo', 'minutos']);
      if (!esEntero(l.minutos) || l.minutos <= 0) error(`${ruta}.minutos`, MOTIVO.minutos);
      return;
    case 'sin_coche':
      return sobran(l, ruta, ['tipo']);
    case 'tipos_excluidos':
      sobran(l, ruta, ['tipo', 'tipos']);
      if (!Array.isArray(l.tipos) || l.tipos.length === 0 || l.tipos.some((t) => typeof t !== 'string' || t.length === 0)) error(`${ruta}.tipos`, MOTIVO.tipos);
      return;
    case 'coste_max':
      sobran(l, ruta, ['tipo', 'euros']);
      if (!esNum(l.euros) || l.euros < 0) error(`${ruta}.euros`, MOTIVO.euros);
      return;
    case 'ambiente_obligatorio':
      sobran(l, ruta, ['tipo', 'ambiente']);
      if (l.ambiente !== 'interior' && l.ambiente !== 'exterior') error(`${ruta}.ambiente`, MOTIVO.ambienteLinea);
      return;
  }
}

const EUROS = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
/** «20 €», «12,5 €». */
export const euros = (n: number) => `${EUROS.format(n)} €`;
/** `centro_comercial`, `cafe-juegos-mesa` → «centro comercial», «cafe juegos mesa». */
export const nombreTipoPlan = (t: string) => t.replace(/[_-]/g, ' ');

/** Texto de un chip de línea roja: «Sin coche», «A menos de 60 min», «Sin museo», «Máx. 20 €», «Solo exterior». */
export function etiquetaLineaRoja(l: LineaRojaEntrada): string {
  switch (l.tipo) {
    case 'distancia_max':
      return `A menos de ${l.minutos} min`;
    case 'sin_coche':
      return 'Sin coche';
    case 'tipos_excluidos': {
      const t = l.tipos.map(nombreTipoPlan);
      return `Sin ${t.length > 1 ? `${t.slice(0, -1).join(', ')} ni ${t.at(-1)}` : t[0]}`;
    }
    case 'coste_max':
      return `Máx. ${euros(l.euros)}`;
    case 'ambiente_obligatorio':
      return `Solo ${l.ambiente}`;
  }
}

/**
 * Resumen corto de lo que quiere un agente, para su tarjeta en «Mis agentes» (va en GET /api/agentes): sin
 * nombres de campo internos. «Hasta 30 € · cultura, comida, naturaleza · sin coche · a menos de 60 min».
 */
export function resumenPreferencias(p: PreferenciasEntrada): string {
  const partes = [`Hasta ${euros(p.presupuesto_max)}`];
  if (p.intereses.length) partes.push(p.intereses.join(', '));
  for (const l of p.lineas_rojas) {
    const e = etiquetaLineaRoja(l);
    partes.push(e.charAt(0).toLowerCase() + e.slice(1));
  }
  return partes.join(' · ');
}

/** Agente nuevo «En blanco»: todo válido salvo el nombre, que lo pone la persona. */
export function agenteEnBlanco(): AgenteEntrada {
  return {
    personalidad: {
      nombre: '',
      avatar: 'propio',
      color: '#5A4A3F',
      tono: 'neutro',
      terquedad: 3,
      muletillas: ['a mí me vale'],
    },
    preferencias: {
      presupuesto_max: 20,
      intereses: [],
      energia: 2,
      franjas: { sabado: [{ desde: '10:00', hasta: '22:00' }], domingo: [{ desde: '11:00', hasta: '20:00' }] },
      ambiente: 'igual',
      lineas_rojas: [{ tipo: 'sin_coche' }],
    },
  };
}
