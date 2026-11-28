import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Persona } from './esquemas.js';

/** `content/personas` resuelto desde este módulo (src/contenido → raíz del repo), no desde el cwd. */
export const DIR_PERSONAS = fileURLToPath(new URL('../../content/personas/', import.meta.url));

/**
 * Lee y valida `<dir>/*.json`. Cualquier error lanza «<fichero>: <campo>: <motivo>» y la app no arranca.
 * Orden estable por nombre de fichero.
 */
export function cargarPersonas(dir: string = DIR_PERSONAS): Persona[] {
  const ficheros = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  return ficheros.map((fichero) => {
    let datos: unknown;
    try {
      datos = JSON.parse(fs.readFileSync(path.join(dir, fichero), 'utf8'));
    } catch (e) {
      throw new Error(`${fichero}: (json): ${e instanceof Error ? e.message : 'JSON ilegible'}`);
    }
    const r = Persona.safeParse(datos);
    if (!r.success) {
      const issue = r.error.issues[0]!;
      const campo = issue.path.map(String).join('.') || '(raíz)';
      throw new Error(`${fichero}: ${campo}: ${issue.message}`);
    }
    const esperado = path.basename(fichero, '.json');
    if (r.data.id !== esperado) throw new Error(`${fichero}: id: debe coincidir con el nombre del fichero («${esperado}»)`);
    return r.data;
  });
}
