import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cargarPersonas } from '../contenido/cargar.js';
import { sembrarPersonas } from '../contenido/sembrar.js';
import { openDb } from '../db.js';
import { obtenerSecreto, tokenAgente, verificarToken } from './tokens.js';

function dbSembrada() {
  const db = openDb(':memory:');
  sembrarPersonas(db, cargarPersonas(), new Date('2026-01-01T10:00:00Z'));
  return db;
}

describe('obtenerSecreto', () => {
  it('crea 32 bytes en meta y devuelve el mismo la segunda vez', () => {
    const db = openDb(':memory:');
    const s1 = obtenerSecreto(db);
    expect(s1).toHaveLength(32);
    const fila = db.prepare("SELECT value FROM meta WHERE key = 'a2a_secret'").get() as { value: string };
    expect(Buffer.from(fila.value, 'base64url').equals(s1)).toBe(true);
    expect(obtenerSecreto(db).equals(s1)).toBe(true);
  });
});

describe('tokenAgente', () => {
  const secreto = Buffer.alloc(32, 7);

  it('es determinista y coincide con el HMAC calculado a mano', () => {
    const esperado = createHmac('sha256', secreto).update('lucia:1').digest('base64url');
    expect(tokenAgente(secreto, 'lucia', 1)).toBe(esperado);
    expect(tokenAgente(secreto, 'lucia', 1)).toBe(tokenAgente(secreto, 'lucia', 1));
  });

  it('cambia con el agente y con token_version', () => {
    const t = tokenAgente(secreto, 'lucia', 1);
    expect(tokenAgente(secreto, 'marcos', 1)).not.toBe(t);
    expect(tokenAgente(secreto, 'lucia', 2)).not.toBe(t);
  });
});

describe('verificarToken', () => {
  it('acepta el correcto y rechaza los demás', () => {
    const db = dbSembrada();
    const secreto = obtenerSecreto(db);
    const bueno = tokenAgente(secreto, 'lucia', 1);
    expect(verificarToken(db, 'lucia', bueno)).toBe(true);
    expect(verificarToken(db, 'lucia', tokenAgente(secreto, 'marcos', 1))).toBe(false);
    const alterado = (bueno[0] === 'A' ? 'B' : 'A') + bueno.slice(1);
    expect(verificarToken(db, 'lucia', alterado)).toBe(false);
    expect(verificarToken(db, 'lucia', bueno.slice(0, -1))).toBe(false);
    expect(verificarToken(db, 'lucia', '')).toBe(false);
    expect(verificarToken(db, 'nadie', tokenAgente(secreto, 'nadie', 1))).toBe(false);
  });

  it('respeta token_version del agente', () => {
    const db = dbSembrada();
    const secreto = obtenerSecreto(db);
    db.prepare("UPDATE agente SET token_version = 2 WHERE id = 'ana'").run();
    expect(verificarToken(db, 'ana', tokenAgente(secreto, 'ana', 1))).toBe(false);
    expect(verificarToken(db, 'ana', tokenAgente(secreto, 'ana', 2))).toBe(true);
  });
});
