import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Language guard: the files listed in TRADUCIDOS are written in English.
 * UI literals between «» (they stay in Spanish), fenced code blocks and inline code are ignored.
 * Later translation batches append their files to this list.
 */
export const TRADUCIDOS: string[] = [
  "brain/CONTEXT.md",
  "brain/architecture.md",
  "brain/conventions.md",
  "brain/avatar.md",
  "brain/decisions/0001-stack.md",
  "brain/decisions/0002-a2a-en-proceso.md",
  "brain/decisions/0003-motor-determinista.md",
  "brain/decisions/0004-tokens-de-aprobacion.md",
  "brain/decisions/0005-eventos-y-sse.md",
  "brain/decisions/0006-rutas-dinamicas-y-contenido.md",
  "brain/decisions/0007-pruebas-visuales.md",
  "docs/decisions/0001-stack.md",
  "docs/decisions/0002-a2a-en-proceso.md",
  "docs/decisions/0003-motor-determinista.md",
  "docs/decisions/0004-tokens-de-aprobacion.md",
  "docs/decisions/0005-eventos-y-sse.md",
  "docs/decisions/0006-rutas-dinamicas-y-contenido.md",
  "docs/decisions/0007-pruebas-visuales.md",
  "docs/ARCHITECTURE.md",
  "docs/CONTEXT.md",
];

const root = resolve(__dirname, "..");

const SPANISH_CHARS = /[áéíóúñ¿¡]/giu;
const SPANISH_WORDS =
  /(?<![\p{L}\p{N}_])(el|la|los|las|del|que|para|con|una|por|como|cuando|sin|pero)(?![\p{L}\p{N}_])/giu;

/** Removes fenced blocks, inline code and «…» UI literals. */
export function stripLiterals(text: string): string {
  return text
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, " ")
    .replace(/`[^`\n]*`/g, " ")
    .replace(/«[^»]*»/g, " ");
}

/** Lines that still carry Spanish signals once literals are stripped, as «line: match». */
export function spanishSignals(text: string): string[] {
  const found: string[] = [];
  stripLiterals(text)
    .split(/\r?\n/)
    .forEach((line, i) => {
      const hits = [...(line.match(SPANISH_CHARS) ?? []), ...(line.match(SPANISH_WORDS) ?? [])];
      if (hits.length > 0) found.push(`${i + 1}: ${hits.join(", ")} → ${line.trim()}`);
    });
  return found;
}

describe("spanishSignals", () => {
  it("detecta acentos y palabras vacías del español", () => {
    expect(spanishSignals("La quedada se cierra con acuerdo")).toHaveLength(1);
    expect(spanishSignals("Opción elegida")).toHaveLength(1);
    expect(spanishSignals("The moderator closes the meetup")).toEqual([]);
  });

  it("ignora literales de UI entre «», código inline y bloques con fences", () => {
    const text = [
      "The button reads «Quedada rápida» and calls `crearQuedada({ con: 'la mesa' })`.",
      "```ts",
      "const opción = 'para el sábado';",
      "```",
      "Words like island, last or delete do not match.",
    ].join("\n");
    expect(spanishSignals(text)).toEqual([]);
  });
});

describe("guardián de idioma de la documentación", () => {
  it("todos los ficheros listados existen", () => {
    const missing = TRADUCIDOS.filter((f) => !existsSync(resolve(root, f)));
    expect(missing).toEqual([]);
  });

  it.each(TRADUCIDOS)("%s está en inglés (salvo literales de UI entre «» y código)", (file) => {
    const text = readFileSync(resolve(root, file), "utf8");
    expect(spanishSignals(text)).toEqual([]);
  });
});
