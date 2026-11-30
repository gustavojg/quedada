import { cuanto, fechaLarga, franja, nombreDia, type PlanFinal } from '../../web/src/lib/mesa-estado.js';

/**
 * Texto del plan final para pegar en el grupo de WhatsApp: qué, cuándo, dónde, cuánto y cómo llegar, con un
 * emoji por apartado. Reutiliza los textos de la mesa (`web/src/lib/mesa-estado.ts`, módulo puro sin React).
 */

/** Tope de «Cómo llegar» para que el texto siga siendo corto (≤ 600 caracteres). */
const MAX_COMO_LLEGAR = 220;

const recortar = (s: string, max: number) => ([...s].length <= max ? s : `${[...s].slice(0, max - 1).join('').trimEnd()}…`);

export function textoWhatsapp(plan: PlanFinal): string {
  const coste = plan.coste_pp <= 0 ? 'Gratis (0 €)' : cuanto(plan.coste_pp);
  const lineas = [
    '¡Plan cerrado para el finde! 🎉',
    '',
    `🎯 Qué: ${plan.nombre}`,
    `📅 Cuándo: ${nombreDia(plan.dia)} ${fechaLarga(plan.fecha)}, ${franja(plan.hora_inicio, plan.duracion_min)}`,
    `📍 Dónde: ${plan.zona}`,
    `💶 Cuánto: ${coste} (orientativo)`,
    `🚇 Cómo llegar: ${recortar(plan.como_llegar, MAX_COMO_LLEGAR)}`,
  ];
  if (plan.plan_tipo && plan.busqueda_sugerida) lineas.push(`🔎 Busca: ${plan.busqueda_sugerida}`);
  else if (!plan.en_casa && plan.url_oficial) lineas.push(`🔗 ${plan.url_oficial}`);
  return lineas.join('\n');
}
