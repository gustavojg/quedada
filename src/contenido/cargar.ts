import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { z } from 'zod';
import { Persona, Plan, Voces } from './esquemas.js';

/** `content/personas` resuelto desde este módulo (src/contenido → raíz del repo), no desde el cwd. */
export const DIR_PERSONAS = fileURLToPath(new URL('../../content/personas/', import.meta.url));

/** `content/catalogo` resuelto igual que `DIR_PERSONAS`. */
export const DIR_CATALOGO = fileURLToPath(new URL('../../content/catalogo/', import.meta.url));

/**
 * Lee y valida `<dir>/*.json` con `esquema`. Cualquier error lanza «<fichero>: <campo>: <motivo>» y la app no
 * arranca. Orden estable por nombre de fichero; `id` único e igual al nombre del fichero.
 */
function cargarDir<T extends { id: string }>(dir: string, esquema: z.ZodType<T>): T[] {
  const ficheros = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const vistos = new Set<string>();
  return ficheros.map((fichero) => {
    let datos: unknown;
    try {
      datos = JSON.parse(fs.readFileSync(path.join(dir, fichero), 'utf8'));
    } catch (e) {
      throw new Error(`${fichero}: (json): ${e instanceof Error ? e.message : 'JSON ilegible'}`);
    }
    const r = esquema.safeParse(datos);
    if (!r.success) {
      const issue = r.error.issues[0]!;
      const campo = issue.path.map(String).join('.') || '(raíz)';
      throw new Error(`${fichero}: ${campo}: ${issue.message}`);
    }
    if (vistos.has(r.data.id)) throw new Error(`${fichero}: id: duplicado`);
    vistos.add(r.data.id);
    const esperado = path.basename(fichero, '.json');
    if (r.data.id !== esperado) throw new Error(`${fichero}: id: debe coincidir con el nombre del fichero («${esperado}»)`);
    return r.data;
  });
}

/** Personas de `content/personas`. */
export function cargarPersonas(dir: string = DIR_PERSONAS): Persona[] {
  return cargarDir(dir, Persona);
}

/** `content/voces` resuelto igual que `DIR_PERSONAS`. */
export const DIR_VOCES = fileURLToPath(new URL('../../content/voces/', import.meta.url));
export const FICHERO_VOCES = path.join(DIR_VOCES, 'scripted.json');

/** Plantillas de voz de `scripted`. Un error lanza «<fichero>: <campo>: <motivo>», como `cargarDir`. */
export function cargarVoces(fichero: string = FICHERO_VOCES): Voces {
  const nombre = path.basename(fichero);
  let datos: unknown;
  try {
    datos = JSON.parse(fs.readFileSync(fichero, 'utf8'));
  } catch (e) {
    throw new Error(`${nombre}: (json): ${e instanceof Error ? e.message : 'JSON ilegible'}`);
  }
  const r = Voces.safeParse(datos);
  if (!r.success) {
    const issue = r.error.issues[0]!;
    throw new Error(`${nombre}: ${issue.path.map(String).join('.') || '(raíz)'}: ${issue.message}`);
  }
  return r.data;
}

/** Planes de `content/catalogo`. Si el directorio no existe lanza «catalogo: <dir>: no existe». */
export function cargarCatalogo(dir: string = DIR_CATALOGO): Plan[] {
  if (!fs.existsSync(dir)) throw new Error(`catalogo: ${dir}: no existe`);
  return cargarDir(dir, Plan);
}
