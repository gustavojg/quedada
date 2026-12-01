import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const raiz = resolve(__dirname, "..");
const env = readFileSync(resolve(raiz, ".env.example"), "utf8");
const ops = readFileSync(resolve(raiz, "docs/OPERACION.md"), "utf8");

const NOMBRE = /^#?\s*([A-Z][A-Z0-9_]*)=/;

function variablesEnv(): { activas: Set<string>; todas: Set<string> } {
  const activas = new Set<string>();
  const todas = new Set<string>();
  for (const linea of env.split(/\r?\n/)) {
    const l = linea.trim();
    const m = NOMBRE.exec(l);
    if (!m || m[1] === "SF_COMMIT") continue;
    todas.add(m[1]);
    if (!l.startsWith("#")) activas.add(m[1]);
  }
  return { activas, todas };
}

/** Variable -> es secreto (columna Secreto empieza por «sí»). */
function tabla(): Map<string, boolean> {
  const filas = new Map<string, boolean>();
  let dentro = false;
  for (const linea of ops.split(/\r?\n/)) {
    if (/^##\s/.test(linea)) dentro = /^##\s+Variables y secretos\s*$/.test(linea);
    if (!dentro) continue;
    const celdas = linea.split("|").map((c) => c.trim());
    const m = /^`([A-Z][A-Z0-9_]*)`$/.exec(celdas[1] ?? "");
    if (!m) continue;
    const secreto = (celdas[celdas.length - 2] ?? "").toLowerCase().startsWith("sí");
    filas.set(m[1], secreto);
  }
  return filas;
}

describe("OPERACION.md y .env.example", () => {
  it("toda variable de .env.example está en la tabla de OPERACION.md", () => {
    const { todas } = variablesEnv();
    const t = tabla();
    expect([...todas].filter((v) => !t.has(v))).toEqual([]);
  });

  it("toda variable de la tabla está en .env.example (o es secreto comentado)", () => {
    const { activas, todas } = variablesEnv();
    const faltan = [...tabla()]
      .filter(([v, secreto]) => !(secreto ? todas : activas).has(v))
      .map(([v]) => v);
    expect(faltan).toEqual([]);
  });

  it("«Verificación posterior» cita el smoke de staging y el fichero existe", () => {
    const smoke = "tests/e2e/smoke-staging.spec.ts";
    expect(ops).toContain(smoke);
    expect(existsSync(resolve(raiz, smoke))).toBe(true);
  });

  it(".env.example declara las variables de la mesa", () => {
    const { activas } = variablesEnv();
    for (const v of ["MAX_RONDAS", "TURNO_PAUSA_MS", "TURNO_TIMEOUT_MS", "MESA_APRUEBA"]) {
      expect(activas.has(v), v).toBe(true);
    }
  });
});
