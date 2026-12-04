import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BotonesPortada, empezarRapida, trasEmpezar } from './BotonesPortada';

const ERROR = 'No hemos podido empezar la quedada. Prueba otra vez.';

describe('empezarRapida', () => {
  it('con 201 devuelve el id y hace POST a /api/quedadas/rapida', async () => {
    const llamadas: { url: string; method?: string }[] = [];
    const f = async (url: string, init?: RequestInit) => {
      llamadas.push({ url, method: init?.method });
      return new Response(JSON.stringify({ id: 'abc' }), { status: 201, headers: { 'content-type': 'application/json' } });
    };
    expect(await empezarRapida(f)).toEqual({ ok: true, id: 'abc' });
    expect(llamadas).toEqual([{ url: '/api/quedadas/rapida', method: 'POST' }]);
  });

  it('con 500 o con una excepción devuelve el texto de error', async () => {
    expect(await empezarRapida(async () => new Response('{}', { status: 500 }))).toEqual({ ok: false, error: ERROR });
    expect(
      await empezarRapida(async () => {
        throw new Error('red');
      }),
    ).toEqual({ ok: false, error: ERROR });
  });

  it('con un 422 devuelve el texto de error', async () => {
    const f = async () => new Response(JSON.stringify({ errores: [{ campo: 'x', motivo: 'y' }] }), { status: 422 });
    expect(await empezarRapida(f)).toEqual({ ok: false, error: ERROR });
  });
});

describe('BotonesPortada si «Quedada rápida» falla', () => {
  it('avisa bajo el botón y el botón vuelve a estar activo', async () => {
    const r = await empezarRapida(async () => new Response('{}', { status: 500 }));
    const estado = trasEmpezar(r);
    expect(estado).toEqual({ enviando: false, error: ERROR });
    const h = renderToStaticMarkup(<BotonesPortada inicial={estado} />);
    expect(h).toMatch(new RegExp(`<p[^>]*role="alert"[^>]*>(?:(?!</p>).)*${ERROR.replace(/[.]/g, '\\.')}`, 's'));
    const boton = /<button[^>]*>(?:(?!<\/button>).)*<\/button>/s.exec(h)![0];
    expect(boton).toContain('Quedada rápida');
    expect(boton).not.toMatch(/\bdisabled\b|aria-disabled="true"|aria-busy="true"/);
    // El aviso va debajo del botón y antes de «Crear una quedada».
    expect(h.indexOf('Quedada rápida')).toBeLessThan(h.indexOf(ERROR));
    expect(h.indexOf(ERROR)).toBeLessThan(h.indexOf('Crear una quedada'));
  });

  it('mientras empieza, el botón lo anuncia; al ir bien no hay aviso', () => {
    expect(trasEmpezar({ ok: true, id: 'abc' })).toEqual({ enviando: true, error: null });
    expect(renderToStaticMarkup(<BotonesPortada inicial={{ enviando: true, error: null }} />)).toContain('aria-busy="true"');
  });
});

describe('BotonesPortada', () => {
  const html = renderToStaticMarkup(<BotonesPortada />);
  it('pinta el botón y el enlace en reposo', () => {
    expect(html).toMatch(/<button[^>]*>Quedada rápida<\/button>/);
    expect(html).toMatch(/<a[^>]*href="\/nueva\/"[^>]*>Crear una quedada<\/a>/);
    expect(html.indexOf('Quedada rápida')).toBeLessThan(html.indexOf('Crear una quedada'));
    expect(html).not.toContain('aria-busy="true"');
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('style=');
  });
});
