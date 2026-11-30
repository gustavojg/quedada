import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { agenteEnBlanco, type AgenteEntrada } from '../lib/agente';
import { borrarAgente, crearAgente, guardarAgente, leerAgente, restaurarAgente } from '../lib/api';
import { EtiquetasLineasRojas } from './EtiquetasLineasRojas';
import { FormAgente, idCampo } from './FormAgente';

const lucia = JSON.parse(readFileSync(join(process.cwd(), '../content/personas/lucia.json'), 'utf8')) as { id: string } & AgenteEntrada;
const valor: AgenteEntrada = { plantilla: 'lucia', personalidad: lucia.personalidad, preferencias: lucia.preferencias };
const nada = () => {};
const guardar = async () => null;
const pinta = (props: Partial<Parameters<typeof FormAgente>[0]> = {}) =>
  renderToStaticMarkup(<FormAgente modo="plantilla" valor={valor} onCambio={nada} onGuardar={guardar} tiposPlan={['museo', 'cine']} {...props} />);

/** Etiquetas (<label> y <legend>) del HTML dado. */
const etiquetas = (h: string) => [...h.matchAll(/<(label|legend)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]!.replace(/<[^>]+>/g, '').trim());

describe('FormAgente', () => {
  it('modo plantilla: solo nombre, presupuesto y líneas rojas fuera de <details> «Más ajustes»', () => {
    const h = pinta();
    const i = h.indexOf('<details');
    const j = h.indexOf('</details>');
    expect(i).toBeGreaterThan(0);
    const fuera = h.slice(0, i) + h.slice(j);
    const dentro = h.slice(i, j);
    expect(etiquetas(fuera).filter((e) => e !== '')).toEqual(['Nombre', 'Presupuesto máximo (€)', 'Líneas rojas', 'Añadir línea roja']);
    expect(dentro).toMatch(/<summary[^>]*>Más ajustes<\/summary>/);
    for (const e of ['Tono', 'Terquedad', 'Intereses', 'Sábado', 'Domingo']) expect(etiquetas(dentro).join('|')).toContain(e);
    // Precargado de la plantilla.
    expect(fuera).toMatch(/<input[^>]*id="fa-personalidad-nombre"[^>]*value="Lucía"/);
    expect(fuera).toMatch(/<input[^>]*id="fa-preferencias-presupuesto_max"[^>]*value="30"/);
    expect(fuera).toContain('Sin coche');
    // Un único botón primario «Guardar», fuera del plegable.
    expect(fuera.match(/sf-boton--primario/g)).toHaveLength(1);
    expect(fuera).toMatch(/<button[^>]*type="submit"[^>]*>Guardar<\/button>/);
  });

  it('modo completo: Heading «Personalidad» y «Preferencias», sin <details>, y «Guardar cambios» por prop', () => {
    const h = pinta({ modo: 'completo', textoGuardar: 'Guardar cambios' });
    expect(h).toMatch(/<h2[^>]*>Personalidad<\/h2>/);
    expect(h).toMatch(/<h2[^>]*>Preferencias<\/h2>/);
    expect(h).not.toContain('<details');
    expect(h).toMatch(/<button[^>]*type="submit"[^>]*>Guardar cambios<\/button>/);
    expect(h.indexOf('Personalidad')).toBeLessThan(h.indexOf('Preferencias'));
  });

  it('cada error sale bajo su campo con aria-invalid y aria-describedby a un id que existe', () => {
    const errores = [
      { campo: 'personalidad.nombre', motivo: 'El nombre es obligatorio.' },
      { campo: 'personalidad.terquedad', motivo: 'La terquedad va de 1 a 5.' },
      { campo: 'preferencias.presupuesto_max', motivo: 'El presupuesto no puede ser negativo.' },
      { campo: 'preferencias.franjas.sabado[0].hasta', motivo: 'La franja acaba antes de empezar: revisa la hora de fin.' },
    ];
    for (const modo of ['plantilla', 'completo'] as const) {
      const h = pinta({ modo, errores });
      for (const e of errores) {
        const id = idCampo(e.campo);
        const control = new RegExp(`<input[^>]*id="${id}"[^>]*>`).exec(h)?.[0];
        expect(control, `${modo} ${e.campo}`).toBeDefined();
        expect(control).toContain('aria-invalid="true"');
        const desc = /aria-describedby="([^"]+)"/.exec(control!)?.[1];
        expect(desc).toBe(`${id}-error`);
        const error = new RegExp(`<p[^>]*id="${desc}"[^>]*>([\\s\\S]*?)</p>`).exec(h)?.[1] ?? '';
        expect(error).toContain('✕');
        expect(error).toContain(e.motivo);
        // Bajo su campo: el mensaje va después del control.
        expect(h.indexOf(`id="${desc}"`)).toBeGreaterThan(h.indexOf(control!));
      }
      // Con errores dentro, «Más ajustes» se pinta abierto.
      if (modo === 'plantilla') expect(h).toMatch(/<details[^>]*open=""/);
      expect(h).toMatch(/role="status"[^>]*>[^<]*4 campos/);
    }
    // Sin errores no hay aria-invalid="true" ni descripción de error.
    const limpio = pinta();
    expect(limpio).not.toContain('aria-invalid="true"');
    expect(limpio).not.toContain('-error"');
  });

  it('agente en blanco en modo completo: nombre vacío y valores por defecto', () => {
    const h = pinta({ modo: 'completo', valor: agenteEnBlanco() });
    expect(h).toMatch(/<input[^>]*id="fa-personalidad-nombre"[^>]*value=""/);
    expect(h).toMatch(/<input[^>]*id="fa-personalidad-terquedad"[^>]*value="3"/);
  });

  it('error de red: el aviso de no guardado, por prop inicial', () => {
    const h = pinta({ errorRed: true });
    expect(h).toContain('No se ha guardado. Revisa la conexión y vuelve a pulsar Guardar.');
    expect(h).toMatch(/role="alert"/);
  });

  it('sin style= ni <style', () => {
    for (const modo of ['plantilla', 'completo'] as const) {
      const h = pinta({ modo });
      expect(h).not.toContain('style=');
      expect(h).not.toContain('<style');
    }
  });
});

describe('EtiquetasLineasRojas', () => {
  it('una etiqueta por línea roja con su botón «Quitar …» y el selector «Añadir línea roja»', () => {
    const lineas = valor.preferencias.lineas_rojas;
    const h = renderToStaticMarkup(<EtiquetasLineasRojas lineas={lineas} onCambio={nada} tiposPlan={['museo']} idBase="lr" />);
    expect(h.match(/class="sf-etiqueta"/g)).toHaveLength(lineas.length);
    expect(h).toContain('Sin coche');
    expect(h).toContain('A menos de 60 min');
    expect(h).toMatch(/<button[^>]*type="button"[^>]*>[\s\S]*?Quitar Sin coche[\s\S]*?<\/button>/);
    expect(h).toMatch(/<button[^>]*type="button"[^>]*>[\s\S]*?Quitar A menos de 60 min[\s\S]*?<\/button>/);
    expect(h).toContain('Añadir línea roja');
    for (const t of ['Sin coche', 'A menos de X min', 'Máx. X €']) expect(h).toContain(`>${t}</option>`);
    expect(h).not.toContain('style=');
  });

  it('sin líneas rojas lo dice en texto', () => {
    const h = renderToStaticMarkup(<EtiquetasLineasRojas lineas={[]} onCambio={nada} tiposPlan={[]} idBase="lr" />);
    expect(h).toContain('Sin líneas rojas');
  });
});

describe('ficheros sin estilos sueltos', () => {
  it('ni style={{ ni hex en FormAgente, EtiquetasLineasRojas y formagente.css', () => {
    for (const f of ['src/ui/FormAgente.tsx', 'src/ui/EtiquetasLineasRojas.tsx', 'src/ui/formagente.css'])
      expect(readFileSync(join(process.cwd(), f), 'utf8'), f).not.toMatch(/style=\{\{|#[0-9A-Fa-f]{6}/);
  });
});

describe('cliente de la API de agentes', () => {
  const respuesta = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

  it('crearAgente envía POST JSON y devuelve {ok:false, errores} en 422', async () => {
    const errores = [{ campo: 'personalidad.nombre', motivo: 'El nombre es obligatorio.' }];
    const f = vi.fn(async () => respuesta(422, errores));
    expect(await crearAgente(valor, f)).toEqual({ ok: false, errores });
    expect(f).toHaveBeenCalledWith('/api/agentes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(valor) });
    expect(await crearAgente(valor, async () => respuesta(201, { id: 'ag_x' }))).toEqual({ ok: true, id: 'ag_x' });
    await expect(crearAgente(valor, async () => respuesta(500))).rejects.toThrow();
  });

  it('borrarAgente: 204 ok, 409 tipado como ejemplo, 404 como no_existe', async () => {
    const f = vi.fn(async () => respuesta(204));
    expect(await borrarAgente('ag_x', f)).toEqual({ ok: true });
    expect(f).toHaveBeenCalledWith('/api/agentes/ag_x', { method: 'DELETE' });
    expect(await borrarAgente('lucia', async () => respuesta(409, { error: 'ejemplo' }))).toEqual({ ok: false, motivo: 'ejemplo' });
    expect(await borrarAgente('ag_y', async () => respuesta(404, { error: 'not_found' }))).toEqual({ ok: false, motivo: 'no_existe' });
    await expect(borrarAgente('ag_y', async () => respuesta(500))).rejects.toThrow();
  });

  it('leerAgente, guardarAgente y restaurarAgente', async () => {
    const ficha = { id: 'lucia', origen: 'ejemplo', plantilla: 'lucia', ...valor };
    expect(await leerAgente('lucia', async () => respuesta(200, ficha))).toEqual(ficha);
    expect(await leerAgente('nada', async () => respuesta(404))).toBeNull();
    const f = vi.fn(async () => respuesta(200, ficha));
    expect(await guardarAgente('lucia', valor, f)).toEqual({ ok: true, agente: ficha });
    expect(f).toHaveBeenCalledWith('/api/agentes/lucia', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(valor) });
    expect(await guardarAgente('nada', valor, async () => respuesta(404))).toEqual({ ok: false, motivo: 'no_existe' });
    expect(await guardarAgente('lucia', valor, async () => respuesta(422, []))).toEqual({ ok: false, errores: [] });
    expect(await restaurarAgente('lucia', async () => respuesta(200, ficha))).toEqual({ ok: true, agente: ficha });
    expect(await restaurarAgente('ag_x', async () => respuesta(409, { error: 'propio' }))).toEqual({ ok: false, motivo: 'propio' });
  });
});
