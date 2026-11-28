import { AgentCard, A2A_PROTOCOL_VERSION } from '@a2a-js/sdk';
import type { Persona, Tono } from '../contenido/esquemas.js';

/**
 * Agent card A2A v1.x (`@a2a-js/sdk`, docs/spike-a2a.md). Solo datos públicos: nombre y una frase fija por
 * tono. Nunca preferencias, líneas rojas, presupuesto, franjas, intereses, terquedad, muletillas ni color.
 */

export const VERSION_AGENTE = '0.1.0';
export const SKILL_ID = 'negociar-quedada';

const DESCRIPCION: Record<Tono, string> = {
  entusiasta: 'Agente con muchas ganas de planes: propone con alegría y cede con facilidad.',
  perezoso: 'Agente sin prisa: prefiere planes cerca y sin complicaciones.',
  ahorrador: 'Agente que mira cada euro antes de decir que sí.',
  aventurero: 'Agente que busca planes nuevos y distintos.',
  neutro: 'Agente que negocia sin inclinarse de ningún lado.',
};

/** Forma JSON (la que viaja por HTTP) de la card; los campos que usan el servidor, el cliente y los tests. */
export interface CardJson {
  name: string;
  description: string;
  version: string;
  supportedInterfaces: { url: string; protocolBinding: string; protocolVersion: string }[];
  capabilities: { streaming: boolean; pushNotifications: boolean };
  securitySchemes: { bearer: { httpAuthSecurityScheme: { scheme: string; description?: string } } };
  securityRequirements: { schemes: Record<string, object> }[];
  defaultInputModes: string[];
  defaultOutputModes: string[];
  skills: { id: string; name: string; description: string; tags: string[] }[];
}

/** URL base sin barras finales: `http://h/ext/` → `http://h/ext`. */
export const sinBarraFinal = (url: string) => url.replace(/\/+$/, '');

/** Card tipada contra el SDK (la usa su DefaultRequestHandler). */
export function construirCardSdk(agente: Pick<Persona, 'id' | 'personalidad'>, baseUrl: string): AgentCard {
  return AgentCard.fromJSON({
    name: agente.personalidad.nombre,
    description: DESCRIPCION[agente.personalidad.tono],
    version: VERSION_AGENTE,
    supportedInterfaces: [
      {
        url: `${sinBarraFinal(baseUrl)}/agents/${encodeURIComponent(agente.id)}/a2a`,
        protocolBinding: 'JSONRPC',
        protocolVersion: A2A_PROTOCOL_VERSION,
      },
    ],
    capabilities: { streaming: false, pushNotifications: false },
    securitySchemes: {
      bearer: { httpAuthSecurityScheme: { scheme: 'Bearer', description: 'Token del agente en Authorization: Bearer' } },
    },
    securityRequirements: [{ schemes: { bearer: { list: [] } } }],
    defaultInputModes: ['text/plain', 'application/json'],
    defaultOutputModes: ['text/plain', 'application/json'],
    skills: [
      {
        id: SKILL_ID,
        name: 'Negociar una quedada',
        description: 'Responde a un turno de negociación del plan del fin de semana.',
        tags: ['quedada', 'negociacion'],
      },
    ],
  });
}

/** Card en su forma JSON de cable, lista para `c.json(...)`. */
export function construirCard(agente: Pick<Persona, 'id' | 'personalidad'>, baseUrl: string): CardJson {
  return AgentCard.toJSON(construirCardSdk(agente, baseUrl)) as CardJson;
}
