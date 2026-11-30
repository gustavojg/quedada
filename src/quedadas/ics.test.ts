import { describe, expect, it } from 'vitest';
import type { PlanFinal } from '../../web/src/lib/mesa-estado.js';
import { escaparTexto, plegar, planIcs } from './ics.js';

const AHORA = new Date('2026-01-01T10:00:00Z');

const PLAN: PlanFinal = {
  plan_id: 'museo-del-prado',
  dia: 'sabado',
  fecha: '2026-01-03',
  hora_inicio: '11:00',
  duracion_min: 150,
  coste_pp: 15,
  zona: 'Paseo del Prado',
  nombre: 'Museo del Prado',
  como_llegar: 'Metro Banco de España (L2) o Atocha (L1); 5 min a pie.',
  url_oficial: 'https://www.museodelprado.es/visita-el-museo',
  en_casa: false,
  plan_tipo: false,
  revisado_el: '2026-01-01',
  motivo: 'acuerdo',
  propuesta_id: 'p1',
};

const lineas = (ics: string) => ics.split('\r\n').slice(0, -1);

describe('planIcs', () => {
  it('todas las líneas acaban en CRLF y ninguna pasa de 75 octetos', () => {
    const ics = planIcs('q1', PLAN, AHORA);
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    for (const l of lineas(ics)) expect(Buffer.byteLength(l, 'utf8')).toBeLessThanOrEqual(75);
  });

  it('pliega tildes y emoji del SUMMARY sin cortar un carácter y se puede desplegar', () => {
    const nombre = `Ruta de las tapas 🍤🍷 por Lavapiés, Embajadores y La Latina; ñam ${'á'.repeat(60)} 🎉🎉🎉`;
    const ics = planIcs('q1', { ...PLAN, nombre }, AHORA);
    for (const l of lineas(ics)) {
      expect(Buffer.byteLength(l, 'utf8')).toBeLessThanOrEqual(75);
      expect(l).not.toContain('�');
      // Sin sustitutos sueltos: el corte nunca parte un emoji.
      expect(Buffer.from(l, 'utf8').toString('utf8')).toBe(l);
    }
    const desplegado = ics.replace(/\r\n /g, '');
    expect(desplegado).toContain(`SUMMARY:${escaparTexto(nombre)}\r\n`);
  });

  it('VCALENDAR con PRODID, VERSION, VTIMEZONE Europe/Madrid (CET/CEST), VEVENT y VALARM', () => {
    const ics = planIcs('q1', PLAN, AHORA).replace(/\r\n /g, '');
    const ls = lineas(ics);
    expect(ls[0]).toBe('BEGIN:VCALENDAR');
    expect(ls.at(-1)).toBe('END:VCALENDAR');
    expect(ls).toContain('VERSION:2.0');
    expect(ls.some((l) => l.startsWith('PRODID:'))).toBe(true);
    for (const l of [
      'BEGIN:VTIMEZONE',
      'TZID:Europe/Madrid',
      'TZNAME:CET',
      'TZNAME:CEST',
      'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
      'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
      'BEGIN:VEVENT',
      'UID:q1@quedada.local',
      'DTSTAMP:20260101T100000Z',
      'DTSTART;TZID=Europe/Madrid:20260103T110000',
      'DURATION:PT2H30M',
      'SUMMARY:Museo del Prado',
      'LOCATION:Paseo del Prado',
      'URL:https://www.museodelprado.es/visita-el-museo',
      'BEGIN:VALARM',
      'TRIGGER:-PT2H',
      'ACTION:DISPLAY',
      'END:VALARM',
      'END:VEVENT',
    ])
      expect(ls, l).toContain(l);
    const desc = ls.find((l) => l.startsWith('DESCRIPTION:'))!;
    expect(desc).toContain('Cómo llegar: Metro Banco de España (L2) o Atocha (L1)\\; 5 min a pie.');
    expect(desc).toContain('15 € por persona');
    expect(desc).toContain('\\n');
  });

  it('un plan tipo lleva la búsqueda sugerida en DESCRIPTION y no URL', () => {
    const { url_oficial: _u, ...sinUrl } = PLAN;
    const ics = planIcs('q2', { ...sinUrl, plan_tipo: true, busqueda_sugerida: 'bolera cerca de Sol' }, AHORA).replace(/\r\n /g, '');
    expect(ics).toMatch(/\r\nDESCRIPTION:[^\r]*bolera cerca de Sol/);
    expect(ics).not.toMatch(/\r\nURL[:;]/);
  });

  it('un plan «en casa» no lleva URL', () => {
    const ics = planIcs('q3', { ...PLAN, en_casa: true }, AHORA);
    expect(ics).not.toMatch(/\r\nURL[:;]/);
  });

  it('una url_oficial con CR/LF no inyecta propiedades ni escribe la línea URL', () => {
    const ics = planIcs('q4', { ...PLAN, url_oficial: 'https://a.es/x\r\nATTENDEE:mailto:x@y' }, AHORA);
    expect(lineas(ics).some((l) => l.startsWith('ATTENDEE'))).toBe(false);
    expect(ics).not.toContain('\r\nURL:https://a.es/x');
    expect(ics).not.toMatch(/\r\nURL[:;]/);
  });

  it('una url_oficial que no es https no escribe la línea URL', () => {
    expect(planIcs('q5', { ...PLAN, url_oficial: 'http://a.es/x' }, AHORA)).not.toMatch(/\r\nURL[:;]/);
    expect(planIcs('q5', { ...PLAN, url_oficial: 'javascript:alert(1)' }, AHORA)).not.toMatch(/\r\nURL[:;]/);
    expect(planIcs('q5', { ...PLAN, url_oficial: 'no es una url' }, AHORA)).not.toMatch(/\r\nURL[:;]/);
  });

  it('un quedadaId con caracteres de control no inyecta líneas en UID', () => {
    const ics = planIcs('q6\r\nATTENDEE:mailto:x@y', PLAN, AHORA);
    expect(lineas(ics).some((l) => l.startsWith('ATTENDEE'))).toBe(false);
    expect(ics).toContain('\r\nUID:q6ATTENDEE:mailto:x@y@quedada.local\r\n');
  });

  it('DURATION en horas exactas o solo minutos', () => {
    expect(planIcs('q', { ...PLAN, duracion_min: 120 }, AHORA)).toContain('\r\nDURATION:PT2H\r\n');
    expect(planIcs('q', { ...PLAN, duracion_min: 45 }, AHORA)).toContain('\r\nDURATION:PT45M\r\n');
  });
});

describe('escaparTexto y plegar', () => {
  it('escapa \\, ;, , y saltos de línea', () => {
    expect(escaparTexto('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
  });

  it('pliega a 75 octetos con CRLF + espacio', () => {
    const l = 'X'.repeat(200);
    const p = plegar(l);
    const trozos = p.split('\r\n');
    expect(trozos[0]).toHaveLength(75);
    expect(trozos.slice(1).every((t) => t.startsWith(' ') && Buffer.byteLength(t) <= 75)).toBe(true);
    expect(p.replace(/\r\n /g, '')).toBe(l);
    expect(plegar('corta')).toBe('corta');
  });
});
