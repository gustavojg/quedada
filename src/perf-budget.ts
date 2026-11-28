import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/**
 * Presupuesto de bundle sobre artefactos del build (lo comprueba `pnpm test:build`, tests/build/perf-budget.test.ts).
 * Es determinista: mide bytes sin comprimir de lo que el HTML exportado (web/out) manda cargar, que es lo que
 * sirve Hono. No es Lighthouse ni mide tiempos; esas mediciones son informativas y nunca bloquean.
 */
export interface Budget {
  /** JS de primera carga por ruta, en bytes sin comprimir. */
  maxJsBytes: number;
  /** CSS total por ruta, en bytes sin comprimir. */
  maxCssBytes: number;
  /** Rutas declaradas sin islas: no deben cargar ningún chunk con react-dom. */
  staticRoutes: string[];
}

/** 350 KB de JS y 120 KB de CSS por ruta. Se usan si perf-budget.json falta o no es válido. */
export const DEFAULT_BUDGET: Budget = { maxJsBytes: 358400, maxCssBytes: 122880, staticRoutes: [] };

const BudgetSchema = z
  .object({
    maxJsBytes: z.number().int().positive(),
    maxCssBytes: z.number().int().positive(),
    staticRoutes: z.array(z.string()).default([]),
  })
  .strip();

export interface Asset {
  /** Ruta pública, p. ej. /_next/static/chunks/abc.js. */
  file: string;
  bytes: number;
  /** El chunk contiene el runtime de react-dom. */
  reactDom: boolean;
}

export interface RouteAssets {
  /** Ruta servida, con la barra final del export (`/`, `/contacto/`). */
  route: string;
  js: Asset[];
  css: Asset[];
}

export interface Violation {
  route: string;
  kind: 'js' | 'css' | 'react-dom';
  bytes: number;
  limit: number;
  files: string[];
}

/** Lee perf-budget.json; si falta o no es válido, el presupuesto por defecto (sin mezclar campos). */
export function loadBudget(file: string): Budget {
  try {
    const parsed = BudgetSchema.safeParse(JSON.parse(fs.readFileSync(file, 'utf8')));
    if (parsed.success) return parsed.data;
  } catch {
    // ausente o JSON roto: presupuesto por defecto
  }
  return { ...DEFAULT_BUDGET, staticRoutes: [...DEFAULT_BUDGET.staticRoutes] };
}

const STATIC_PREFIX = '/_next/static/';
// Los precomprimidos y los source maps no son lo que ejecuta el navegador: el tamaño es el del original.
const SKIP = /\.(br|gz|map)$/;

function htmlFiles(dir: string): string[] {
  return (fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }) as string[])
    .filter((f) => path.basename(f) === 'index.html')
    .sort();
}

function attr(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(1).find((v) => v !== undefined);
}

/**
 * Por cada web/out/**\/index.html, los `<script src>` y `<link rel=stylesheet>` de /_next/static con su tamaño.
 * Los scripts `noModule` (polyfills que Next emite siempre) no cuentan: los navegadores con módulos ES no
 * los descargan. `webDir` es el proyecto Next (web/), no web/out.
 */
export function routeAssets(webDir: string): RouteAssets[] {
  const out = path.join(webDir, 'out');
  const sizes = new Map<string, Asset | null>();
  const asset = (href: string): Asset | null => {
    const file = href.split(/[?#]/)[0] ?? href;
    if (!file.startsWith(STATIC_PREFIX) || SKIP.test(file) || file.includes('..')) return null;
    if (!sizes.has(file)) {
      const abs = path.join(out, file);
      const exists = fs.statSync(abs, { throwIfNoEntry: false })?.isFile();
      sizes.set(
        file,
        exists ? { file, bytes: fs.statSync(abs).size, reactDom: fs.readFileSync(abs, 'utf8').includes('react-dom') } : null,
      );
    }
    return sizes.get(file) ?? null;
  };

  return htmlFiles(out).map((rel) => {
    const html = fs.readFileSync(path.join(out, rel), 'utf8');
    const dir = path.dirname(rel).split(path.sep).join('/');
    const route = dir === '.' ? '/' : `/${dir}/`;
    const js = new Map<string, Asset>();
    const css = new Map<string, Asset>();
    for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
      const src = attr(tag, 'src');
      if (!src || /\snomodule(?:[\s=>/])/i.test(tag)) continue;
      const a = asset(src);
      if (a) js.set(a.file, a);
    }
    for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
      const href = attr(tag, 'href');
      if (!href || (attr(tag, 'rel') ?? '').toLowerCase() !== 'stylesheet') continue;
      const a = asset(href);
      if (a) css.set(a.file, a);
    }
    return { route, js: [...js.values()], css: [...css.values()] };
  });
}

/** Ficheros que el build-manifest de Next declara para la carga inicial (solo para contrastar con el HTML). */
export function manifestFiles(webDir: string): { rootMainFiles: string[]; polyfillFiles: string[] } | null {
  const file = path.join(webDir, '.next', 'build-manifest.json');
  if (!fs.existsSync(file)) return null;
  const m = JSON.parse(fs.readFileSync(file, 'utf8')) as { rootMainFiles?: string[]; polyfillFiles?: string[] };
  const pub = (f: string) => `/_next/${f}`;
  return { rootMainFiles: (m.rootMainFiles ?? []).map(pub), polyfillFiles: (m.polyfillFiles ?? []).map(pub) };
}

const norm = (r: string) => (r.length > 1 ? `${r.replace(/\/+$/, '')}/` : r);
const sum = (as: Asset[]) => as.reduce((n, a) => n + a.bytes, 0);

export function checkBudget(assets: RouteAssets[], budget: Budget): Violation[] {
  const statics = new Set(budget.staticRoutes.map(norm));
  const out: Violation[] = [];
  for (const r of assets) {
    const js = sum(r.js);
    if (js > budget.maxJsBytes) out.push({ route: r.route, kind: 'js', bytes: js, limit: budget.maxJsBytes, files: r.js.map((a) => a.file) });
    const css = sum(r.css);
    if (css > budget.maxCssBytes) out.push({ route: r.route, kind: 'css', bytes: css, limit: budget.maxCssBytes, files: r.css.map((a) => a.file) });
    const rd = r.js.filter((a) => a.reactDom);
    if (statics.has(norm(r.route)) && rd.length) out.push({ route: r.route, kind: 'react-dom', bytes: sum(rd), limit: 0, files: rd.map((a) => a.file) });
  }
  return out;
}

const kb = (n: number) => `${Math.round(n / 1024)} KB`;
const BIG = 100 * 1024;

/** Mensaje del test de build: ruta, tamaño frente al límite y chunks de más de 100 KB. */
export function formatViolations(violations: Violation[], assets: RouteAssets[]): string {
  return violations
    .map((v) => {
      const route = assets.find((a) => a.route === v.route);
      const pool = v.kind === 'css' ? (route?.css ?? []) : (route?.js ?? []);
      const big = pool
        .filter((a) => v.files.includes(a.file) && (a.bytes > BIG || v.kind === 'react-dom'))
        .sort((a, b) => b.bytes - a.bytes)
        .map((a) => `${a.file.split('/').pop()} (${kb(a.bytes)})`);
      const head =
        v.kind === 'react-dom'
          ? `${v.route}: ruta de staticRoutes que carga react-dom`
          : `${v.route}: ${v.kind.toUpperCase()} ${kb(v.bytes)} > ${kb(v.limit)}`;
      return big.length ? `${head}; chunks > 100 KB: ${big.join(', ')}` : head;
    })
    .join('\n');
}
