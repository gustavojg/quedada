/*
 * Purga de astryx.css (plugin de PostCSS, lo registra postcss.config.mjs).
 *
 * @astryxdesign/core 0.7.16 solo publica astryx.css entero (~274 KB, «Required on every path» en
 * `astryx docs styling-overview`; no hay CSS por componente). Sus reglas son clases atómicas de StyleX
 * (`.x1abc23`) que el JS precompilado de cada componente cita como cadenas literales. Este plugin:
 *   1. lee los imports de @astryxdesign/core de web/src (sin tests): `import … from '@astryxdesign/core/X'`,
 *      `import '@astryxdesign/core/X'`, `import('@astryxdesign/core/X')` e `import { X } from
 *      '@astryxdesign/core'` (X se resuelve a la subruta si existe dist/X/index.js);
 *   2. recorre, desde dist/<Componente>/index.js, todos los módulos relativos que importan (cierre
 *      transitivo dentro de @astryxdesign/core) y junta las clases `x…` que aparecen en ellos;
 *   3. en astryx.css deja solo las reglas cuyas clases StyleX están en ese conjunto.
 * Lista segura (se conserva siempre): reglas sin clases StyleX (reset, `:root`, `[data-…]`, tokens
 * `:root, .xhash{--…}`), clases que no son de StyleX (`.astryx-*`), `@layer`, `@property`,
 * `@keyframes` y `@font-face`. Un selector con varias partes (`a, b`) se conserva si una lo merece.
 *
 * Es determinista (mismo web/src y misma versión de Astryx → mismo CSS) y conservadora: ante la duda deja
 * la regla. Si no puede leer web/src o un componente importado, lanza un Error y el build falla. Si web/src no
 * importa ningún componente, o importa de la raíz algo que no se resuelve a una subruta (`import * as`,
 * import por defecto, hooks, tokens…), avisa (aviso de PostCSS y console.warn en el log del build) y deja
 * astryx.css entero.
 * Solo toca astryx.css de @astryxdesign/core: globals.css (clases sf-*), reset y tema pasan sin cambios.
 * Si un componente se usa solo desde un fichero que el escaneo no ve (p. ej. fuera de web/src), sus
 * estilos no estarán: importa los componentes de Astryx desde web/src.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PLUGIN = 'postcss-astryx-purga';
/** Clase atómica de StyleX: `x` + hash base 36. */
const STYLEX_CLASS = /^x[a-z0-9]{4,9}$/;
const CLASS_IN_SELECTOR = /\.(-?[_a-zA-Z][\w-]*)/g;
const CLASS_IN_JS = /\bx[a-z0-9]{4,9}\b/g;
const RELATIVE_IMPORT = /(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;
const SAFE_AT_RULES = new Set(['layer', 'property', 'keyframes', 'font-face', 'import', 'charset']);

function fail(msg, cause) {
  return new Error(`${PLUGIN}: ${msg}`, cause ? { cause } : undefined);
}

/** Aviso de PostCSS (si hay `result`) y en el log del build. */
function warn(helpers, msg) {
  if (helpers && helpers.result && typeof helpers.result.warn === 'function') helpers.result.warn(msg, { plugin: PLUGIN });
  console.warn(`[${PLUGIN}] ${msg}`);
}

/** Ficheros .ts/.tsx de srcDir, sin tests, ordenados. */
function sourceFiles(srcDir) {
  let entries;
  try {
    entries = fs.readdirSync(srcDir, { recursive: true, encoding: 'utf8' });
  } catch (e) {
    throw fail(`no puedo leer los fuentes de ${srcDir}`, e);
  }
  return entries
    .filter((f) => /\.(ts|tsx|js|jsx|mjs)$/.test(f) && !/\.(test|spec)\.[jt]sx?$/.test(f) && !/(^|[\\/])node_modules[\\/]/.test(f))
    .map((f) => path.join(srcDir, f))
    .sort();
}

/** Nombres de una lista `{ A, B as C, type D }` (el nombre de origen, sin tipos). */
function names(list) {
  return list
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('type '))
    .map((s) => s.split(/\s+as\s+/)[0].trim());
}

/**
 * Imports de @astryxdesign/core en el código de srcDir. Devuelve:
 *   - components: subrutas usadas (Card, Heading, theme…). Cuenta `import … from '@astryxdesign/core/X'`,
 *     `import '@astryxdesign/core/X'` (solo efecto secundario; no `reset.css` ni `astryx.css`) e
 *     `import('@astryxdesign/core/X')`. Un reexportador (`export { Theme } from '@astryxdesign/core/theme'`,
 *     p. ej. src/ui/AstryxMarco.tsx) no cuenta por sí solo: su subruta entra cuando otro fichero importa ese
 *     nombre (`import { Theme } from './AstryxMarco'`). Así el marco de cliente que nadie usa no mete su CSS
 *     en la portada.
 *   - rootNames: nombres importados desde la raíz (`import { A, B as C } from '@astryxdesign/core'` → A, B).
 *   - rootOpaque: hay un import de la raíz que no dice qué nombres usa (`import * as X`, `import X from`,
 *     `import('@astryxdesign/core')`).
 * Los `import type` y los `export … from '@astryxdesign/core'` no cuentan.
 */
function scanAstryxImports(srcDir) {
  const out = new Set();
  const rootNames = new Set();
  let rootOpaque = false;
  const reexports = new Map();
  const imported = new Set();
  for (const file of sourceFiles(srcDir)) {
    // Sin comentarios: la documentación de un fichero puede citar imports de ejemplo.
    const code = fs
      .readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:\\'"`\w])\/\/[^\n]*/g, '$1');
    for (const m of code.matchAll(/\b(import|export)\s+(?:type\s+)?([^;'"]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
      const [, kind, clause, spec] = m;
      const astryx = /^@astryxdesign\/core\/([\w-]+)$/.exec(spec);
      if (/^type\b/.test(m[0].slice(kind.length).trim())) continue;
      if (kind === 'import' && astryx) out.add(astryx[1]);
      if (kind === 'import' && spec === '@astryxdesign/core') {
        const list = /\{([^}]*)\}/.exec(clause);
        for (const n of list ? names(list[1]) : []) rootNames.add(n);
        // Lo que queda fuera de las llaves es un import por defecto o `* as X`: no dice qué nombres usa.
        if (clause.replace(/\{[^}]*\}/, '').replace(/[\s,]/g, '') !== '') rootOpaque = true;
      }
      if (kind === 'export' && astryx) {
        const list = /\{([^}]*)\}/.exec(clause);
        for (const n of list ? names(list[1]) : []) reexports.set(n, astryx[1]);
      }
      if (kind === 'import' && spec.startsWith('.')) {
        const list = /\{([^}]*)\}/.exec(clause);
        for (const n of list ? names(list[1]) : []) imported.add(n);
      }
    }
    for (const m of code.matchAll(/\bimport\s*['"]@astryxdesign\/core\/([\w-]+)['"]/g)) out.add(m[1]);
    for (const m of code.matchAll(/\bimport\s*\(\s*['"]@astryxdesign\/core\/([\w-]+)['"]/g)) out.add(m[1]);
    if (/\bimport\s*\(\s*['"]@astryxdesign\/core['"]/.test(code)) rootOpaque = true;
  }
  for (const [n, sub] of reexports) if (imported.has(n)) out.add(sub);
  return { components: [...out].sort(), rootNames: [...rootNames], rootOpaque };
}

/** Subrutas de @astryxdesign/core que usa el código de srcDir (ver scanAstryxImports). */
function astryxImports(srcDir) {
  return scanAstryxImports(srcDir).components;
}

/**
 * Nombres importados desde la raíz que son un componente por subruta: `Card` se resuelve si existe
 * dist/Card/index.js (la subruta es el propio nombre). Los demás (hooks, tokens…) van a `unresolved`.
 */
function resolveRootNames(coreDir, rootNames) {
  const resolved = [];
  const unresolved = [];
  for (const n of rootNames) {
    if (/^[\w-]+$/.test(n) && fs.existsSync(path.join(coreDir, 'dist', n, 'index.js'))) resolved.push(n);
    else unresolved.push(n);
  }
  return { resolved, unresolved };
}

/** Clases StyleX citadas por los módulos de dist (cierre transitivo de imports relativos desde cada entrada). */
function usedClasses(coreDir, components) {
  const seen = new Set();
  const classes = new Set();
  const stack = components.map((c) => {
    const entry = path.join(coreDir, 'dist', c, 'index.js');
    if (!fs.existsSync(entry)) throw fail(`no encuentro ${entry} (import @astryxdesign/core/${c})`);
    return entry;
  });
  while (stack.length) {
    const file = stack.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    let code;
    try {
      code = fs.readFileSync(file, 'utf8');
    } catch (e) {
      throw fail(`no puedo leer ${file}`, e);
    }
    for (const [cls] of code.matchAll(CLASS_IN_JS)) classes.add(cls);
    for (const m of code.matchAll(RELATIVE_IMPORT)) {
      const dep = path.resolve(path.dirname(file), m[1]);
      // Los .css importados desde JS no cuentan; lo que no exista se ignora (p. ej. tipos).
      if (/\.[cm]?js$/.test(dep) && fs.existsSync(dep)) stack.push(dep);
    }
  }
  return classes;
}

/** Parte un selector por las comas de primer nivel (no las de `:is(a, b)`). */
function topLevelParts(selector) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (ch === '\\') i += 1;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));
  return parts;
}

/** Quita el contenido de `:not(...)`: una clase negada no hace falta en el DOM para que la regla aplique. */
function withoutNot(part) {
  let out = '';
  for (let i = 0; i < part.length; i += 1) {
    if (part.startsWith(':not(', i)) {
      let depth = 0;
      let j = i + 4;
      for (; j < part.length; j += 1) {
        if (part[j] === '(') depth += 1;
        else if (part[j] === ')' && --depth === 0) break;
      }
      i = j;
      continue;
    }
    out += part[i];
  }
  return out;
}

/**
 * ¿Se conserva una regla con este selector? Pura: depende solo del selector y del conjunto. Una parte
 * (`a` en `a, b`) aplica solo si existen todas sus clases StyleX (salvo las de `:not()`), así que se
 * conserva si no tiene clases StyleX o si todas están en `used`.
 */
function keepSelector(selector, used) {
  return topLevelParts(selector).some((part) => {
    const stylex = [...withoutNot(part).matchAll(CLASS_IN_SELECTOR)].map((m) => m[1]).filter((c) => STYLEX_CLASS.test(c));
    return stylex.every((c) => used.has(c));
  });
}

/** Purga un Root de PostCSS en sitio. Devuelve cuántas reglas quitó. */
function purgeRoot(root, used) {
  let removed = 0;
  root.walkRules((rule) => {
    const parent = rule.parent;
    if (parent && parent.type === 'atrule' && /keyframes$/i.test(parent.name)) return;
    if (!keepSelector(rule.selector, used)) {
      rule.remove();
      removed += 1;
    }
  });
  // At-rules condicionales que se han quedado vacías (@media, @supports, @container), de dentro afuera.
  let changed = true;
  while (changed) {
    changed = false;
    root.walkAtRules((at) => {
      if (SAFE_AT_RULES.has(at.name.toLowerCase()) && at.name.toLowerCase() !== 'layer') return;
      if (at.nodes && at.nodes.length === 0) {
        at.remove();
        changed = true;
      }
    });
  }
  return removed;
}

const isAstryxCss = (file) => typeof file === 'string' && /@astryxdesign[\\/]core[\\/]dist[\\/]astryx\.css$/.test(file.replaceAll('\\', '/').replace(/\/+/g, '/'));

/**
 * Carpeta real del paquete @astryxdesign/core, buscando node_modules hacia arriba desde `from` (como Node).
 * Sin require.resolve: Turbopack reescribe esa llamada al empaquetar el config.
 */
function resolveCoreDir(from) {
  for (let dir = path.resolve(from); ; dir = path.dirname(dir)) {
    const pkg = path.join(dir, 'node_modules', '@astryxdesign', 'core');
    if (fs.existsSync(path.join(pkg, 'package.json'))) return fs.realpathSync(pkg);
    if (path.dirname(dir) === dir) throw fail(`no encuentro node_modules/@astryxdesign/core desde ${from}`);
  }
}

/**
 * opts.srcDir: código que usa Astryx (por defecto `src` del directorio de trabajo, que en `next build` y
 * `next dev` es web/). No se usa __dirname: Turbopack evalúa este fichero empaquetado bajo una ruta
 * virtual (/ROOT/...).
 * opts.coreDir: paquete @astryxdesign/core (por defecto, el que resuelve Node desde el directorio de trabajo).
 */
function plugin(opts = {}) {
  return {
    postcssPlugin: PLUGIN,
    Once(root, helpers) {
      const file = root.source && root.source.input && root.source.input.file;
      if (!isAstryxCss(file)) return;
      const srcDir = opts.srcDir ?? path.join(process.cwd(), 'src');
      // El resultado depende de web/src: se declara para que el bundler (caché de dev) lo recalcule al cambiar.
      if (helpers && helpers.result && Array.isArray(helpers.result.messages)) helpers.result.messages.push({ type: 'dir-dependency', plugin: PLUGIN, dir: srcDir, glob: '**/*.{ts,tsx,js,jsx,mjs}', parent: file });
      const scan = scanAstryxImports(srcDir);
      const coreDir = opts.coreDir ?? resolveCoreDir(process.cwd());
      const components = new Set(scan.components);
      const { resolved, unresolved } = scan.rootNames.length ? resolveRootNames(coreDir, scan.rootNames) : { resolved: [], unresolved: [] };
      for (const n of resolved) components.add(n);
      if (scan.rootOpaque || unresolved.length) {
        const why = [scan.rootOpaque ? 'import de @astryxdesign/core sin nombres (`* as`, por defecto o import())' : '', unresolved.length ? `nombres de @astryxdesign/core sin subruta: ${unresolved.join(', ')}` : '']
          .filter(Boolean)
          .join('; ');
        warn(helpers, `${why}; astryx.css sin purgar`);
        return;
      }
      if (components.size === 0) {
        warn(helpers, `ningún componente de @astryxdesign/core importado en ${srcDir}; astryx.css sin purgar`);
        return;
      }
      purgeRoot(root, usedClasses(coreDir, [...components].sort()));
    },
  };
}
plugin.postcss = true;

module.exports = plugin;
module.exports.astryxImports = astryxImports;
module.exports.scanAstryxImports = scanAstryxImports;
module.exports.resolveRootNames = resolveRootNames;
module.exports.usedClasses = usedClasses;
module.exports.keepSelector = keepSelector;
module.exports.purgeRoot = purgeRoot;
module.exports.isAstryxCss = isAstryxCss;
