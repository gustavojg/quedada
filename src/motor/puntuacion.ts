import type { Preferencias, Temporal } from '../contenido/esquemas.js';
import type { Opcion } from './opciones.js';

/**
 * Puntuación blanda y determinista de una opción para una persona, entero en 0..10. Fórmula fija:
 * base 5 + intereses (+1 por coincidencia, máx. +3) + coste (+2 gratis, +1 si ≤ la mitad del presupuesto,
 * −1 si pasa de la mitad sin llegar al máximo, 0 en el resto) − |energía del plan − energía preferida|
 * + ambiente (+1 si coincide, −1 si contradice, 0 si le da igual). Las temporales solo cuentan por
 * `energia_delta`: el resto son duras y van por `filtro.ts`.
 */
export function puntua(opcion: Opcion, prefs: Preferencias, temporales: Temporal[] = []): { puntos: number; motivo: string } {
  const { plan } = opcion;

  const intereses = Math.min(3, plan.intereses.filter((i) => prefs.intereses.includes(i)).length);

  const c = plan.coste_pp;
  const p = prefs.presupuesto_max;
  const coste = c === 0 ? 2 : c <= p / 2 ? 1 : c < p ? -1 : 0;

  const delta = temporales.reduce((s, t) => (t.tipo === 'energia_delta' ? s + t.delta : s), 0);
  const energiaPref = Math.min(3, Math.max(1, prefs.energia + delta));
  const energia = -Math.abs(plan.energia - energiaPref);

  const ambiente = prefs.ambiente === 'igual' ? 0 : plan.ambiente === prefs.ambiente ? 1 : -1;

  const puntos = Math.min(10, Math.max(0, 5 + intereses + coste + energia + ambiente));

  const textos = {
    intereses: intereses > 0 ? `encaja con sus intereses (${intereses})` : 'no toca sus intereses',
    coste:
      coste === 2 ? 'es gratis' : coste === 1 ? 'sale barato' : coste === -1 ? 'se acerca a su presupuesto' : 'al límite de su presupuesto',
    energia: energia === 0 ? 'la energía le va' : plan.energia > energiaPref ? 'demasiado movido' : 'demasiado tranquilo',
    ambiente: ambiente === 0 ? 'le da igual el ambiente' : ambiente > 0 ? `ambiente ${plan.ambiente}, como le gusta` : `prefiere ${prefs.ambiente}`,
  };
  // Orden fijo de desempate: intereses, coste, energía, ambiente.
  const factores: [keyof typeof textos, number][] = [
    ['intereses', intereses],
    ['coste', coste],
    ['energia', energia],
    ['ambiente', ambiente],
  ];
  let mayor = factores[0]!;
  for (const f of factores) if (Math.abs(f[1]) > Math.abs(mayor[1])) mayor = f;

  return { puntos, motivo: textos[mayor[0]] };
}
