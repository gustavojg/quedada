/**
 * `pnpm test:licencias`: falla (código 1) si alguna dependencia de producción queda fuera de la lista blanca
 * de `src/licencias.ts`. Lee `pnpm licenses list --prod --json` (offline, con el lockfile instalado).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { evaluarLicencias } from '../src/licencias.js';

/**
 * `pnpm licenses` no lee el store con el que se instaló `node_modules` (queda en `.modules.yaml`) y busca el
 * de por defecto; si no coinciden (contenedores con store en /tmp), falla con ERR_PNPM_MISSING_PACKAGE_INDEX_FILE.
 * Se le pasa ese store explícitamente cuando existe.
 */
function storeDeLaInstalacion(): string[] {
  const modulos = fileURLToPath(new URL('../node_modules/.modules.yaml', import.meta.url));
  const texto = fs.existsSync(modulos) ? fs.readFileSync(modulos, 'utf8') : '';
  const m = /"?storeDir"?\s*:\s*"?([^"\n]+?)"?\s*,?\s*$/m.exec(texto);
  return m ? [`--config.store-dir=${m[1]!.replace(/[\\/]v\d+$/, '')}`] : [];
}

let salida: string;
try {
  salida = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json', ...storeDeLaInstalacion()], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
} catch (e) {
  const out = (e as { stdout?: string }).stdout ?? '';
  console.error(`pnpm licenses list falló:\n${out || (e as Error).message}`);
  process.exit(1);
}

let violaciones;
try {
  violaciones = evaluarLicencias(JSON.parse(salida));
} catch (e) {
  console.error(`No se pudo interpretar la salida de pnpm licenses: ${(e as Error).message}`);
  process.exit(1);
}

if (violaciones.length > 0) {
  console.error('Licencias fuera de la lista blanca:');
  for (const v of violaciones) console.error(`  ${v.paquete}: ${v.licencia}`);
  process.exit(1);
}
console.log('Licencias de producción: todas en la lista blanca.');
