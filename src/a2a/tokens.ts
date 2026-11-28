import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

/**
 * Tokens de agente (ADR 0002): base64url(HMAC-SHA256(a2a_secret, `${agenteId}:${tokenVersion}`)).
 * El secreto vive en `meta.a2a_secret` (base64url de 32 bytes) y nunca se registra ni sale en un error.
 */

const CLAVE = 'a2a_secret';

/** Lee el secreto de `meta`; si no existe, lo crea (32 bytes aleatorios). */
export function obtenerSecreto(db: DatabaseSync): Buffer {
  const leer = () => db.prepare('SELECT value FROM meta WHERE key = ?').get(CLAVE) as { value: string } | undefined;
  let fila = leer();
  if (!fila) {
    // OR IGNORE: si otro arranque lo creó a la vez, gana el primero y se relee.
    db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)').run(CLAVE, randomBytes(32).toString('base64url'));
    fila = leer();
  }
  const secreto = fila ? Buffer.from(fila.value, 'base64url') : Buffer.alloc(0);
  if (secreto.length !== 32) throw new Error('meta.a2a_secret no es válido');
  return secreto;
}

export function tokenAgente(secreto: Buffer, agenteId: string, tokenVersion: number): string {
  return createHmac('sha256', secreto).update(`${agenteId}:${tokenVersion}`).digest('base64url');
}

/** true solo si el agente existe y `presentado` es su token actual (comparación en tiempo constante). */
export function verificarToken(db: DatabaseSync, agenteId: string, presentado: string): boolean {
  const fila = db.prepare('SELECT token_version FROM agente WHERE id = ?').get(agenteId) as
    | { token_version: number }
    | undefined;
  if (!fila) return false;
  const esperado = Buffer.from(tokenAgente(obtenerSecreto(db), agenteId, fila.token_version));
  const dado = Buffer.from(presentado);
  if (dado.length !== esperado.length) return false;
  return timingSafeEqual(dado, esperado);
}
