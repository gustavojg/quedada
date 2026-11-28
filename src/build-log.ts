import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Guarda del build de Next (ver STACK.md, «Build»). `scripts/build.ts` escribe la salida completa de
 * `next build` en BUILD_LOG y `pnpm test:build` (tests/build/build-log.test.ts) falla si contiene un error fatal.
 */

/** Log del último `pnpm build`, relativo a la raíz del producto. Está en .gitignore. */
export const BUILD_LOG = 'web/.next-build.log';

/**
 * Errores que Next lanza desde su aviso de actualización para agentes (next/dist/lib/upgrade/nudge.js):
 * `SecurityFatalError` si la versión instalada tiene un aviso de seguridad, `UpgradeNudgeError` en las demás
 * políticas. El aviso que deja continuar («continuing after the upgrade reminder») no es fatal.
 */
const FATAL = [/SecurityFatalError/, /UpgradeNudgeError/];

/** Primera línea del log con un error fatal del build, o null. Función pura: no lee disco. */
export function findBuildFatal(log: string): string | null {
  return log.split(/\r?\n/).find((line) => FATAL.some((re) => re.test(line))) ?? null;
}

/**
 * Variables con las que @vercel/detect-agent (empaquetado en next/dist/compiled) decide que `next build` lo
 * lanza un agente. Next 16.4.4 trae `experimental.agentUpgrade: 'security'` por defecto y, con agente detectado
 * y la versión afectada por un aviso de npm, el primer build desde limpio aborta con SecurityFatalError; el
 * siguiente pasa porque deja un recibo en `.next/cache/next-agentic-upgrade-retries` (de ahí la intermitencia).
 * El build de la plantilla no es una sesión de agente: el aviso lo atiende la persona, no el build.
 * Evidencia en brain/operations.md, «Build de node-hono-next: SecurityFatalError».
 */
const AGENT_VARS = [
  'AI_AGENT',
  'CLAUDECODE',
  'CLAUDE_CODE',
  'CLAUDE_CODE_IS_COWORK',
  'CURSOR_TRACE_ID',
  'CURSOR_AGENT',
  'CURSOR_EXTENSION_HOST_ROLE',
  'GEMINI_CLI',
  'CODEX_SANDBOX',
  'CODEX_CI',
  'CODEX_THREAD_ID',
  'ANTIGRAVITY_AGENT',
  'AUGMENT_AGENT',
  'OPENCODE_CLIENT',
  'REPL_ID',
  'COPILOT_MODEL',
  'COPILOT_ALLOW_ALL',
  'COPILOT_GITHUB_TOKEN',
];

/** Entorno del hijo `next build`: el del proceso sin las variables de agente y sin telemetría. No muta `base`. */
export function buildEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base };
  for (const k of AGENT_VARS) delete env[k];
  env.NEXT_TELEMETRY_DISABLED = '1';
  return env;
}

export interface RunBuildOptions {
  cmd: string;
  args: string[];
  env: NodeJS.ProcessEnv;
  logPath: string;
  cwd?: string;
  /** No copiar la salida a la consola (tests). */
  quiet?: boolean;
}

/**
 * Lanza el build, copia stdout/stderr a la consola y escribe la salida completa en `logPath`. Devuelve el código
 * del hijo, o 1 si el log trae un error fatal aunque el hijo haya salido con 0.
 */
export async function runBuild({ cmd, args, env, logPath, cwd, quiet = false }: RunBuildOptions): Promise<number> {
  const chunks: Buffer[] = [];
  const code = await new Promise<number>((resolve) => {
    // Resolver una sola vez: tras un 'error' de spawn (p. ej. ENOENT) puede llegar también 'close'.
    let settled = false;
    const settle = (c: number): void => {
      if (settled) return;
      settled = true;
      resolve(c);
    };
    const child = spawn(cmd, args, { cwd, env, stdio: ['inherit', 'pipe', 'pipe'] });
    child.stdout.on('data', (b: Buffer) => {
      chunks.push(b);
      if (!quiet) process.stdout.write(b);
    });
    child.stderr.on('data', (b: Buffer) => {
      chunks.push(b);
      if (!quiet) process.stderr.write(b);
    });
    // Un error de spawn no rechaza: va al log (que se reescribe abajo) y el build sale con 1.
    child.on('error', (err: Error) => {
      if (settled) return;
      const msg = `build: no se pudo lanzar \`${cmd}\`: ${err.message}\n`;
      chunks.push(Buffer.from(msg));
      if (!quiet) process.stderr.write(msg);
      settle(1);
    });
    child.on('close', (c, signal) => settle(c ?? (signal ? 1 : 0)));
  });
  const log = Buffer.concat(chunks).toString('utf8');
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.writeFileSync(logPath, log);
  const fatal = findBuildFatal(log);
  if (fatal && !quiet) process.stderr.write(`\nbuild: error fatal en ${logPath}: ${fatal}\n`);
  return fatal && code === 0 ? 1 : code;
}
