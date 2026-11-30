import { prerender } from 'react-dom/static';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { FormMotivos, procesarEnvio } from './FormMotivos';

const html = async (el: ReactElement) => new Response((await prerender(el)).prelude).text();
const sin = () => {};

describe('FormMotivos', () => {
  it('fieldset con «¿Qué falla?» y los 7 chips con su etiqueta literal, como checkbox nativos dentro de su label', async () => {
    const h = await html(<FormMotivos id="m" onEnviar={sin} />);
    expect(h).toMatch(/<form[^>]*id="m"/);
    expect(h).toMatch(/<fieldset[^>]*>\s*<legend[^>]*>¿Qué falla\?<\/legend>/);
    const chips = [...h.matchAll(/<label class="chip chip-check"[^>]*>([\s\S]*?)<\/label>/g)].map((m) => m[1]!);
    expect(chips.map((c) => c.replace(/<[^>]+>/g, '').trim())).toEqual([
      'Es muy caro',
      'Me pilla lejos',
      'Ese día u hora no puedo',
      'No me apetece ese tipo de plan',
      'Demasiado movido',
      'Demasiado tranquilo',
      'Otro motivo',
    ]);
    // Espacio marca el chip: es un <input type="checkbox"> nativo (sin role ni tabindex propios).
    for (const c of chips) {
      expect(c).toMatch(/<input type="checkbox" name="motivo" value="[a-z_]+"/);
      expect(c).not.toMatch(/tabindex|role=/);
    }
    expect(h).toContain('value="muy_caro"');
    expect(h).toMatch(/<button type="submit"[^>]*>Enviar «No me vale»<\/button>/);
    expect(h).not.toContain('style=');
  });

  it('comentario opcional con maxlength 140 y el contador enlazado por aria-describedby', async () => {
    const h = await html(<FormMotivos id="m" onEnviar={sin} comentarioInicial="Con 10 € llego." />);
    expect(h).toContain('Comentario (opcional)');
    const area = /<textarea[^>]*>/.exec(h)?.[0] ?? '';
    expect(area).toContain('maxLength="140"');
    expect(area).toContain('name="comentario"');
    const describe = /aria-describedby="([^"]+)"/.exec(area)?.[1];
    expect(describe).toBeTruthy();
    expect(h).toMatch(new RegExp(`id="${describe}"[^>]*>15 de 140 caracteres<`));
    const vacio = await html(<FormMotivos id="m" onEnviar={sin} />);
    expect(vacio).toContain('0 de 140 caracteres');
  });

  it('sin error no hay alerta; el error de motivos va en role=alert y lo describe el fieldset', async () => {
    const limpio = await html(<FormMotivos id="m" onEnviar={sin} />);
    expect(limpio).not.toContain('role="alert"');
    const conError = await html(<FormMotivos id="m" onEnviar={sin} errorInicial="Marca al menos un motivo." />);
    const id = /<p[^>]*id="([^"]+)"[^>]*role="alert"[^>]*>|<p[^>]*role="alert"[^>]*id="([^"]+)"/.exec(conError);
    const errId = id?.[1] ?? id?.[2];
    expect(errId).toBeTruthy();
    expect(conError).toContain('Marca al menos un motivo.');
    expect(conError).toMatch(new RegExp(`<fieldset[^>]*aria-describedby="${errId}"`));
  });

  it('procesarEnvio: sin motivos no envía; 141 caracteres no se envía; 140 emojis sí; vacío va como null', () => {
    expect(procesarEnvio([], '')).toEqual({ ok: false, error: 'Marca al menos un motivo.', campo: 'motivos' });
    expect(procesarEnvio(['otro'], 'a'.repeat(141))).toMatchObject({ ok: false, campo: 'comentario' });
    expect(procesarEnvio(['otro'], '😀'.repeat(140))).toEqual({ ok: true, motivos: ['otro'], comentario: '😀'.repeat(140) });
    expect(procesarEnvio(['muy_caro'], 'Con 10 € llego.')).toEqual({ ok: true, motivos: ['muy_caro'], comentario: 'Con 10 € llego.' });
    expect(procesarEnvio(['muy_caro'], '   ')).toEqual({ ok: true, motivos: ['muy_caro'], comentario: null });
    // Motivos desconocidos (DOM manipulado) se descartan.
    expect(procesarEnvio(['muy_caro', 'hackeo'], '')).toEqual({ ok: true, motivos: ['muy_caro'], comentario: null });
  });

  it('enviando: el botón queda desactivado y el formulario avisa con aria-busy', async () => {
    const h = await html(<FormMotivos id="m" onEnviar={sin} enviando />);
    expect(h).toMatch(/<form[^>]*aria-busy="true"/);
    expect(h).toMatch(/<button type="submit"[^>]*disabled=""/);
  });
});
