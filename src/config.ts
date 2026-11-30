import path from 'node:path';
import { z } from 'zod';

/**
 * Configuración por entorno. Único sitio que lee process.env; nunca secretos en el repo
 * (`.env.example` solo lleva nombres). Las rutas relativas se resuelven contra el cwd (la raíz del repo).
 */
const Env = z.object({
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATA_DIR: z.string().default('./data'),
  WEB_DIR: z.string().default('./web/out'),
  BASE_URL: z.url().default('http://127.0.0.1:3000'),
  SF_COMMIT: z.string().optional(),
  /** Proveedor de voz/decisión de los agentes; en el MVP solo `scripted` (otro valor avisa y usa scripted). */
  LLM_PROVIDER: z.string().default('scripted'),
  /** Tope de rondas de la negociación (F2): entero 2..12. */
  MAX_RONDAS: z.coerce.number().int().min(2).max(12).default(6),
  /** Pausa entre mensajes para que la mesa se lea; 0 en tests. */
  TURNO_PAUSA_MS: z.coerce.number().int().min(0).default(400),
  /** Tiempo máximo de respuesta de un agente a su turno. */
  TURNO_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  /** Votar desde la mesa sin token cuando todos los agentes son locales (ARCHITECTURE §4.4). */
  MESA_APRUEBA: z.enum(['on', 'off']).default('on'),
});

export interface Config {
  host: string;
  port: number;
  dataDir: string;
  webDir: string;
  baseUrl: string;
  /** Commit servido (SF_COMMIT, lo inyecta el arranque del staging); null si no se inyecta. */
  commit: string | null;
  /** Motor de los agentes: en el MVP solo `scripted` (PRD §94, ADR 0003); se pasa a `crearProveedor`. */
  llmProvider: 'scripted';
  /** MAX_RONDAS: tope de rondas antes de la votación. */
  maxRondas: number;
  /** TURNO_PAUSA_MS: pausa entre eventos de la negociación (0 = sin pausa). */
  turnoPausaMs: number;
  /** TURNO_TIMEOUT_MS: espera máxima por turno de agente. */
  turnoTimeoutMs: number;
  /** MESA_APRUEBA: true si se puede votar desde la mesa. */
  mesaAprueba: boolean;
  /** Avisos de configuración no fatales (p. ej. LLM_PROVIDER no disponible); el arranque los escribe en el log. */
  warnings: string[];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const e = Env.parse(env);
  const warnings: string[] = [];
  if (e.LLM_PROVIDER !== 'scripted') {
    warnings.push(`LLM_PROVIDER=${e.LLM_PROVIDER} no está disponible en el MVP; se usa scripted`);
  }
  return {
    host: e.HOST,
    port: e.PORT,
    dataDir: path.resolve(e.DATA_DIR),
    webDir: path.resolve(e.WEB_DIR),
    baseUrl: e.BASE_URL.replace(/\/+$/, ''),
    commit: e.SF_COMMIT?.trim() || null,
    llmProvider: 'scripted',
    maxRondas: e.MAX_RONDAS,
    turnoPausaMs: e.TURNO_PAUSA_MS,
    turnoTimeoutMs: e.TURNO_TIMEOUT_MS,
    mesaAprueba: e.MESA_APRUEBA === 'on',
    warnings,
  };
}
