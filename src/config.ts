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
  MAIL_TRANSPORT: z.enum(['file', 'smtp']).default('file'),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default('quedada <no-reply@localhost>'),
  SF_COMMIT: z.string().optional(),
  /** Proveedor de voz/decisión de los agentes; en el MVP solo `scripted` (otro valor avisa y usa scripted). */
  LLM_PROVIDER: z.string().default('scripted'),
});

export interface Config {
  host: string;
  port: number;
  dataDir: string;
  webDir: string;
  baseUrl: string;
  mail: { transport: 'file' | 'smtp'; smtpUrl?: string; from: string };
  /** Commit servido (SF_COMMIT, lo inyecta el arranque del staging); null si no se inyecta. */
  commit: string | null;
  /** Motor de los agentes: en el MVP solo `scripted` (PRD §94, ADR 0003); se pasa a `crearProveedor`. */
  llmProvider: 'scripted';
  /** Avisos de configuración no fatales (p. ej. LLM_PROVIDER no disponible); el arranque los escribe en el log. */
  warnings: string[];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const e = Env.parse(env);
  if (e.MAIL_TRANSPORT === 'smtp' && !e.SMTP_URL) throw new Error('MAIL_TRANSPORT=smtp necesita SMTP_URL');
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
    mail: { transport: e.MAIL_TRANSPORT, smtpUrl: e.SMTP_URL, from: e.MAIL_FROM },
    commit: e.SF_COMMIT?.trim() || null,
    llmProvider: 'scripted',
    warnings,
  };
}
