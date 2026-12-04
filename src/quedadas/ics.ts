import { cuanto, type PlanFinal } from '../../web/src/lib/mesa-estado.js';

/**
 * El plan final como evento de calendario (RFC 5545): un VCALENDAR con la zona Europe/Madrid (reglas CET/CEST)
 * y un VEVENT con aviso 2 h antes. Puro: `now` solo da el DTSTAMP. Líneas con CRLF, plegadas a 75 octetos.
 */

const CRLF = '\r\n';
const MAX_OCTETOS = 75;

/** Escapa un valor TEXT: `\`, `;`, `,` y saltos de línea. */
export function escaparTexto(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

/**
 * Pliega una línea a 75 octetos UTF-8 (las de continuación empiezan por un espacio, que cuenta), sin partir
 * ningún carácter.
 */
export function plegar(linea: string): string {
  const trozos: string[] = [];
  let actual = '';
  let octetos = 0;
  for (const ch of linea) {
    const n = Buffer.byteLength(ch, 'utf8');
    if (octetos + n > MAX_OCTETOS) {
      trozos.push(actual);
      actual = ' ';
      octetos = 1;
    }
    actual += ch;
    octetos += n;
  }
  trozos.push(actual);
  return trozos.join(CRLF);
}

const CONTROL = /[\u0000-\u001f\u007f]/;
const CONTROLES = /[\u0000-\u001f\u007f]/g;

/**
 * La URL solo se escribe si es `https:` y la cadena original no trae caracteres de control: el parser WHATWG
 * descarta CR/LF al analizar, así que `z.url` del catálogo no garantiza que la cadena venga limpia.
 */
export function urlSegura(u: string | null | undefined): string | null {
  if (!u || CONTROL.test(u)) return null;
  try {
    return new URL(u).protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

const dos = (n: number) => String(n).padStart(2, '0');

/** Instante en UTC: `20260101T100000Z`. */
const utc = (d: Date) =>
  `${d.getUTCFullYear()}${dos(d.getUTCMonth() + 1)}${dos(d.getUTCDate())}T${dos(d.getUTCHours())}${dos(d.getUTCMinutes())}${dos(d.getUTCSeconds())}Z`;

/** `PT2H30M`, `PT2H`, `PT45M`. */
function duracion(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `PT${h ? `${h}H` : ''}${m || !h ? `${m}M` : ''}`;
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Madrid',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

export function planIcs(quedadaId: string, plan: PlanFinal, now: Date): string {
  const inicio = `${plan.fecha.replace(/-/g, '')}T${plan.hora_inicio.replace(':', '')}00`;
  const descripcion = [
    `Cómo llegar: ${plan.como_llegar}`,
    `Coste orientativo: ${cuanto(plan.coste_pp)}`,
    ...(plan.plan_tipo && plan.busqueda_sugerida ? [`Búsqueda sugerida: ${plan.busqueda_sugerida}`] : []),
  ].join('\n');
  // URL solo para un sitio concreto: ni plan tipo (va la búsqueda) ni en casa.
  const url = !plan.plan_tipo && !plan.en_casa ? urlSegura(plan.url_oficial) : null;
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Quedada//Plan del finde//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...VTIMEZONE,
    'BEGIN:VEVENT',
    `UID:${quedadaId.replace(CONTROLES, '')}@quedada.local`,
    `DTSTAMP:${utc(now)}`,
    `DTSTART;TZID=Europe/Madrid:${inicio}`,
    `DURATION:${duracion(plan.duracion_min)}`,
    `SUMMARY:${escaparTexto(plan.nombre)}`,
    `LOCATION:${escaparTexto(plan.zona)}`,
    ...(url ? [`URL:${url}`] : []),
    `DESCRIPTION:${escaparTexto(descripcion)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escaparTexto(plan.nombre)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lineas.map(plegar).join(CRLF) + CRLF;
}
