import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { manifestFiles, routeAssets, type Asset } from '../src/perf-budget.js';

/**
 * Informe de bundle por ruta: `pnpm build && pnpm exec tsx scripts/bundle-report.ts /` imprime, chunk a chunk,
 * los JS y CSS que carga la ruta (mismos ficheros que cuenta el presupuesto, `routeAssets` de src/perf-budget.ts)
 * con sus bytes sin comprimir y en br, y los 5 módulos o paquetes que más pesan según su `.map`
 * (`productionBrowserSourceMaps` en web/next.config.ts). Es una herramienta de diagnóstico: no bloquea nada.
 */

export interface ModuleBytes {
  name: string;
  bytes: number;
}

export interface ChunkReport {
  /** Ruta pública, p. ej. /_next/static/chunks/abc.js. */
  file: string;
  kind: 'js' | 'css';
  bytes: number;
  /** Tamaño del .br precomprimido, o null si no existe. */
  brBytes: number | null;
  /** Módulos de mayor a menor según el .map; null si el chunk no tiene mapa. */
  modules: ModuleBytes[] | null;
  /** Está en rootMainFiles del build-manifest de Next (runtime de arranque). */
  main?: boolean;
}

interface PlainMap {
  version: number;
  sources: string[];
  mappings: string;
}
interface SectionMap {
  version: number;
  sections: { offset: { line: number; column: number }; map: PlainMap | SectionMap }[];
}
export type SourceMap = PlainMap | SectionMap;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INDEX = new Map([...B64].map((c, i) => [c, i]));

function decodeVlq(segment: string): number[] {
  const out: number[] = [];
  let value = 0;
  let shift = 0;
  for (const c of segment) {
    const digit = B64_INDEX.get(c);
    if (digit === undefined) break;
    value += (digit & 31) << shift;
    if (digit & 32) {
      shift += 5;
    } else {
      out.push(value & 1 ? -(value >>> 1) : value >>> 1);
      value = 0;
      shift = 0;
    }
  }
  return out;
}

interface Segment {
  line: number;
  col: number;
  source: string | null;
}

function segments(map: SourceMap, lineOffset = 0, colOffset = 0, out: Segment[] = []): Segment[] {
  if ('sections' in map) {
    for (const s of map.sections) segments(s.map, lineOffset + s.offset.line, s.offset.line === 0 ? colOffset + s.offset.column : s.offset.column, out);
    return out;
  }
  let source = 0;
  map.mappings.split(';').forEach((line, i) => {
    let col = 0;
    for (const seg of line.split(',')) {
      if (!seg) continue;
      const f = decodeVlq(seg);
      col += f[0] ?? 0;
      if (f.length >= 4) source += f[1] ?? 0;
      out.push({ line: lineOffset + i, col: (i === 0 ? colOffset : 0) + col, source: f.length >= 4 ? (map.sources[source] ?? null) : null });
    }
  });
  return out;
}

/** Bytes (UTF-8) del código generado que el mapa atribuye a cada source. Lo no mapeado no cuenta. */
export function sourceBytes(code: string, map: SourceMap): Map<string, number> {
  const lines = code.split('\n');
  const byLine = new Map<number, Segment[]>();
  for (const s of segments(map)) {
    const l = byLine.get(s.line) ?? [];
    l.push(s);
    byLine.set(s.line, l);
  }
  const out = new Map<string, number>();
  for (const [n, segs] of byLine) {
    const text = lines[n] ?? '';
    segs.sort((a, b) => a.col - b.col);
    segs.forEach((s, i) => {
      if (!s.source) return;
      const end = segs[i + 1]?.col ?? text.length;
      const bytes = Buffer.byteLength(text.slice(s.col, end));
      if (bytes > 0) out.set(s.source, (out.get(s.source) ?? 0) + bytes);
    });
  }
  return out;
}

const SKIP_DIRS = new Set(['dist', 'src', 'cjs', 'esm', 'es', 'lib', 'compiled', 'build', 'umd']);

/**
 * Nombre legible de un source: paquete + primera carpeta útil (`next/react-dom`, `@astryxdesign/core/AppShell`)
 * o, si no hay carpeta, paquete + fichero (`react-dom/react-dom-client.production`); el código propio, por su
 * ruta desde web/src.
 */
export function moduleName(source: string): string {
  const s = source.replace(/^[a-z]+:\/\/\/?/i, '');
  const nm = s.lastIndexOf('node_modules/');
  if (nm >= 0) {
    const parts = s.slice(nm + 'node_modules/'.length).split('/');
    const pkgLen = parts[0]?.startsWith('@') ? 2 : 1;
    const pkg = parts.slice(0, pkgLen).join('/');
    const rest = parts.slice(pkgLen);
    const file = rest.pop() ?? '';
    const dirs = rest.filter((d) => !SKIP_DIRS.has(d));
    return dirs.length ? `${pkg}/${dirs[0]}` : `${pkg}/${file.replace(/\.[cm]?[jt]sx?$|\.css$/, '')}`;
  }
  const rel = s.replace(/^\[project\]\//, '');
  const web = rel.lastIndexOf('web/src/');
  if (web >= 0) return rel.slice(web);
  if (rel.startsWith('[')) return rel.split('/').slice(0, 2).join('/');
  return rel;
}

function readMap(abs: string): SourceMap | null {
  const code = fs.readFileSync(abs, 'utf8');
  const url = [...code.matchAll(/sourceMappingURL=([^\s*]+)/g)].pop()?.[1];
  if (!url || url.startsWith('data:')) return null;
  const mapFile = path.join(path.dirname(abs), decodeURIComponent(url));
  if (!fs.existsSync(mapFile)) return null;
  try {
    return JSON.parse(fs.readFileSync(mapFile, 'utf8')) as SourceMap;
  } catch {
    return null;
  }
}

function chunkReport(out: string, asset: Asset, kind: 'js' | 'css', main: Set<string>): ChunkReport {
  const abs = path.join(out, asset.file);
  const br = fs.statSync(`${abs}.br`, { throwIfNoEntry: false });
  const map = readMap(abs);
  let modules: ModuleBytes[] | null = null;
  if (map) {
    const grouped = new Map<string, number>();
    for (const [src, n] of sourceBytes(fs.readFileSync(abs, 'utf8'), map)) {
      const name = moduleName(src);
      grouped.set(name, (grouped.get(name) ?? 0) + n);
    }
    modules = [...grouped].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes);
  }
  return { file: asset.file, kind, bytes: asset.bytes, brBytes: br?.isFile() ? br.size : null, modules, main: main.has(asset.file) };
}

const norm = (r: string) => (r === '/' || r === '' ? '/' : `/${r.replace(/^\/+|\/+$/g, '')}/`);

/** Chunks de una ruta de web/out, de mayor a menor. `webDir` es el proyecto Next (web/). */
export function routeReport(webDir: string, route: string): ChunkReport[] {
  const found = routeAssets(webDir).find((r) => r.route === norm(route));
  if (!found) throw new Error(`bundle-report: la ruta ${route} no está en ${path.join(webDir, 'out')}`);
  const main = new Set(manifestFiles(webDir)?.rootMainFiles ?? []);
  const out = path.join(webDir, 'out');
  return [...found.js.map((a) => chunkReport(out, a, 'js', main)), ...found.css.map((a) => chunkReport(out, a, 'css', main))].sort(
    (a, b) => b.bytes - a.bytes,
  );
}

export const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);

/** Tabla Markdown: JS y luego CSS, cada chunk de mayor a menor con sus `top` módulos más pesados, y totales. */
export function formatReport(route: string, chunks: ChunkReport[], top = 5): string {
  const rows: string[] = [`Ruta \`${route}\``, '', '| chunk | tipo | bytes | br | módulos más pesados |', '|---|---|---:|---:|---|'];
  for (const kind of ['js', 'css'] as const) {
    const list = chunks.filter((c) => c.kind === kind).sort((a, b) => b.bytes - a.bytes);
    for (const c of list) {
      const mods = c.modules === null ? 'sin mapa' : [...c.modules].sort((a, b) => b.bytes - a.bytes).slice(0, top).map((m) => `${m.name} ${fmtBytes(m.bytes)}`).join(', ');
      const name = `${c.file.split('/').pop()}${c.main ? ' (rootMain)' : ''}`;
      rows.push(`| ${name} | ${kind} | ${fmtBytes(c.bytes)} | ${c.brBytes === null ? '—' : fmtBytes(c.brBytes)} | ${mods} |`);
    }
    const total = list.reduce((n, c) => n + c.bytes, 0);
    const br = list.reduce((n, c) => n + (c.brBytes ?? c.bytes), 0);
    rows.push(`| **${kind.toUpperCase()} total** (${list.length} chunks) | ${kind} | ${fmtBytes(total)} | ${fmtBytes(br)} | |`);
  }
  return rows.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const route = process.argv[2] ?? '/';
  const webDir = path.resolve(process.argv[3] ?? 'web');
  console.log(formatReport(route, routeReport(webDir, route)));
}
