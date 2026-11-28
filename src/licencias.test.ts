import { describe, expect, it } from 'vitest';
import { evaluarLicencias } from './licencias.js';

/** Forma de `pnpm licenses list --prod --json`: licencia → paquetes. */
const pkg = (name: string, license?: string) => ({ name, versions: ['1.0.0'], paths: [`/x/${name}`], license });
const salida = (licencia: string, ...nombres: string[]) => ({ [licencia]: nombres.map((n) => pkg(n, licencia)) });

describe('evaluarLicencias', () => {
  it('MIT y Apache-2.0 pasan', () => {
    expect(evaluarLicencias({ ...salida('MIT', 'a'), ...salida('Apache-2.0', 'b') })).toEqual([]);
  });

  it('el resto de la lista blanca pasa', () => {
    for (const l of ['ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'MIT-0']) expect(evaluarLicencias(salida(l, 'x'))).toEqual([]);
  });

  it('GPL-3.0 falla y nombra el paquete', () => {
    expect(evaluarLicencias(salida('GPL-3.0', 'malo'))).toEqual([{ paquete: 'malo@1.0.0', licencia: 'GPL-3.0' }]);
  });

  it('(MIT OR GPL-3.0) pasa y (MIT AND GPL-3.0) falla', () => {
    expect(evaluarLicencias(salida('(MIT OR GPL-3.0)', 'o'))).toEqual([]);
    expect(evaluarLicencias(salida('MIT OR GPL-3.0', 'o'))).toEqual([]);
    expect(evaluarLicencias(salida('(MIT AND GPL-3.0)', 'y'))).toHaveLength(1);
    expect(evaluarLicencias(salida('(MIT AND Apache-2.0)', 'y'))).toEqual([]);
    expect(evaluarLicencias(salida('(GPL-3.0 OR (MIT AND ISC))', 'z'))).toEqual([]);
  });

  it('OFL-1.1 pasa solo en paquetes de fuente', () => {
    expect(evaluarLicencias(salida('OFL-1.1', '@fontsource-variable/figtree', 'roboto-font'))).toEqual([]);
    expect(evaluarLicencias(salida('OFL-1.1', 'iconos'))).toEqual([{ paquete: 'iconos@1.0.0', licencia: 'OFL-1.1' }]);
  });

  it('Unknown o licencia ausente falla', () => {
    expect(evaluarLicencias(salida('Unknown', 'u'))).toHaveLength(1);
    expect(evaluarLicencias({ Unknown: [pkg('sin')] })).toEqual([{ paquete: 'sin@1.0.0', licencia: 'Unknown' }]);
    expect(evaluarLicencias({ '': [pkg('vacia', '')] })).toHaveLength(1);
  });

  it('una salida con forma inesperada lanza', () => {
    expect(() => evaluarLicencias(null)).toThrow();
    expect(() => evaluarLicencias({ MIT: 'no es lista' })).toThrow();
    expect(() => evaluarLicencias({ error: { code: 'X', message: 'y' } })).toThrow();
  });

  it('las excepciones solo cubren paquete y licencia exactos', () => {
    const libvips = salida('LGPL-3.0-or-later', '@img/sharp-libvips-linux-x64');
    expect(evaluarLicencias(libvips)).toEqual([]);
    expect(evaluarLicencias(libvips, [])).toHaveLength(1);
    expect(evaluarLicencias(salida('LGPL-3.0-or-later', 'otro'))).toHaveLength(1);
    expect(evaluarLicencias(salida('GPL-3.0', '@img/sharp-libvips-linux-x64'))).toHaveLength(1);
    expect(evaluarLicencias(salida('CC-BY-4.0', 'caniuse-lite'))).toEqual([]);
    expect(evaluarLicencias(salida('CC-BY-4.0', 'otros-datos'))).toHaveLength(1);
  });
});
