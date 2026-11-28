import path from 'node:path';
import { BUILD_LOG, buildEnv, runBuild } from '../src/build-log.js';

/**
 * `pnpm build` (antes de scripts/postbuild.ts): `pnpm --filter web build` (next build) con un entorno sin
 * variables de agente, para que el aviso de actualización de Next no aborte el build con SecurityFatalError
 * (ver src/build-log.ts). Copia la salida a la consola y la deja en web/.next-build.log, que revisa
 * `pnpm test:build`. Sale con el código del build, o 1 si el log trae un error fatal.
 */
const root = path.resolve(import.meta.dirname, '..');
const code = await runBuild({
  cmd: 'pnpm',
  args: ['--filter', 'web', 'build'],
  cwd: root,
  env: buildEnv(process.env),
  logPath: path.join(root, BUILD_LOG),
});
process.exit(code);
