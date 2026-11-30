'use client';

// Lo pintan las islas de /agentes/nuevo/ y /agentes/<id>/ (con lazy): viaja al cliente con ellas, así que
// lleva 'use client' y está en la lista blanca de islas (src/setup.test.ts).
import { Heading } from '@astryxdesign/core/Heading';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import './formagente.css';
import { EtiquetasLineasRojas } from './EtiquetasLineasRojas';
import {
  AVATARES,
  INTERESES,
  TEXTO_TONO,
  TONOS,
  validarAgente,
  type AgenteEntrada,
  type ErrorCampo,
  type FranjaEntrada,
  type PersonalidadEntrada,
  type PreferenciasEntrada,
} from '../lib/agente';

/**
 * Formulario de un agente (brain/design-brief.md, «Crear agente»; docs/design/screens.yaml de main, revisión
 * 28b2787b0f6201b67f62390efc844413524a3540, /agentes/nuevo/). Controlado: el valor vive en la isla, que así
 * conserva lo escrito al volver atrás o si falla la red.
 *
 * - Modo `plantilla`: solo 3 campos a la vista (Nombre, Presupuesto máximo y Líneas rojas); el resto plegado
 *   en <details> «Más ajustes» (se abre con Enter o Espacio en su <summary>, sin JS).
 * - Modo `completo`: bloques «Personalidad» y «Preferencias», cada uno con su Heading.
 *
 * Validación al enviar con `validarAgente` (las mismas reglas que el servidor): si hay errores no se envía,
 * cada mensaje sale bajo su campo con ✕ y el motivo, el campo lleva aria-invalid y aria-describedby al mensaje
 * (que solo existe mientras hay error), una región viva cuenta los campos a revisar y el foco salta al primer
 * campo con error (abriendo «Más ajustes» si está dentro). Un 422 del servidor se pinta igual. Al tocar un
 * campo se limpia su error. Guías de Modern Web Guidance: `forms` (validar al enviar, foco al primer error,
 * aria-invalid/aria-describedby, `type="button"` en lo secundario), `accessible-error-announcement` (el
 * mensaje no se referencia mientras no se muestra; una sola región viva) y `html` (<details>/<summary>).
 *
 * Controles nativos con clases `sf-*` y formagente.css solo con variables del tema: SelectableCard y Button
 * de Astryx desbordaban perf-budget.json (ver src/app/nueva/NuevaIsla.tsx).
 */

export const ERROR_RED = 'No se ha guardado. Revisa la conexión y vuelve a pulsar Guardar.';

/** Id del control de un campo: `preferencias.franjas.sabado[0].hasta` → `fa-preferencias-franjas-sabado-0-hasta`. */
export const idCampo = (campo: string) => `fa-${campo.replace(/\[(\d+)\]/g, '.$1').replaceAll('.', '-')}`;

/** Control que recibe el error de un `campo` del validador; null si no tiene uno propio (va arriba). */
export function destino(campo: string): string | null {
  if (/^personalidad\.(nombre|avatar|color|tono|terquedad)$/.test(campo)) return campo;
  if (/^personalidad\.muletillas(\[\d+\])?$/.test(campo)) return 'personalidad.muletillas';
  if (/^preferencias\.(presupuesto_max|energia|ambiente)$/.test(campo)) return campo;
  if (/^preferencias\.intereses(\[\d+\])?$/.test(campo)) return 'preferencias.intereses';
  if (/^preferencias\.franjas\.(sabado|domingo)\[\d+\]\.(desde|hasta)$/.test(campo)) return campo;
  const dia = /^preferencias\.franjas\.(sabado|domingo)/.exec(campo);
  if (dia) return `preferencias.franjas.${dia[1]}`;
  if (campo === 'preferencias.franjas') return 'preferencias.franjas.sabado';
  if (campo.startsWith('preferencias.lineas_rojas')) return 'preferencias.lineas_rojas';
  return null;
}

/** Campos que el modo plantilla deja a la vista (fuera de «Más ajustes»). */
const A_LA_VISTA = new Set(['personalidad.nombre', 'preferencias.presupuesto_max', 'preferencias.lineas_rojas']);
const dentroDeAjustes = (errores: ErrorCampo[]) => errores.some((e) => !A_LA_VISTA.has(destino(e.campo) ?? 'personalidad.nombre'));

const TEXTO_AVATAR: Record<string, string> = {
  propio: 'Genérico, con flequillo',
  lucia: 'Con flor en el pelo',
  marcos: 'Con gafas y manta',
  ana: 'Con moño y monedero',
  dani: 'Con gorro de lana',
};
const ENERGIA = [
  [1, 'Tranquila'],
  [2, 'Normal'],
  [3, 'A tope'],
] as const;
const AMBIENTE = [
  ['igual', 'Me da igual'],
  ['interior', 'Interior'],
  ['exterior', 'Exterior'],
] as const;
const DIA = { sabado: 'Sábado', domingo: 'Domingo' } as const;

/** Lo que se envía: sin las líneas vacías de las muletillas (el textarea las deja mientras se escribe). */
const normalizar = (v: AgenteEntrada): AgenteEntrada => ({
  ...v,
  personalidad: { ...v.personalidad, muletillas: v.personalidad.muletillas.filter((m) => m.trim() !== '') },
});

const numero = (n: number) => (Number.isNaN(n) ? '' : String(n));

export interface FormAgenteProps {
  modo: 'plantilla' | 'completo';
  valor: AgenteEntrada;
  onCambio: (v: AgenteEntrada) => void;
  /**
   * Guarda el agente ya validado. Devuelve los errores del servidor (422) o null si se guardó; si lanza, sale
   * el aviso de red y los datos se quedan como estaban.
   */
  onGuardar: (v: AgenteEntrada) => Promise<ErrorCampo[] | null>;
  /** Tipos de plan del catálogo para «Sin un tipo de plan». */
  tiposPlan: string[];
  /** Errores iniciales (los tests y un 422 que llegue de fuera). */
  errores?: ErrorCampo[];
  /** Aviso de red inicial. */
  errorRed?: boolean;
  /** Texto del botón primario: «Guardar» (crear) o «Guardar cambios» (editar). */
  textoGuardar?: string;
  /** Acciones secundarias junto a «Guardar» («Atrás»). */
  acciones?: ReactNode;
}

export function FormAgente({ modo, valor, onCambio, onGuardar, tiposPlan, errores: iniciales = [], errorRed: redInicial = false, textoGuardar = 'Guardar', acciones }: FormAgenteProps) {
  const [errores, setErrores] = useState<ErrorCampo[]>(iniciales);
  const [errorRed, setErrorRed] = useState(redInicial);
  const [guardando, setGuardando] = useState(false);
  const [abierto, setAbierto] = useState(() => modo === 'plantilla' && dentroDeAjustes(iniciales));
  const [intento, setIntento] = useState(0);
  const form = useRef<HTMLFormElement>(null);

  // Tras un envío con errores, el foco va al primer campo marcado (en el orden del formulario).
  useEffect(() => {
    if (intento) form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalido]')?.focus();
  }, [intento]);

  const porCampo = new Map<string, string[]>();
  const generales: string[] = [];
  for (const e of errores) {
    const d = destino(e.campo);
    if (!d) generales.push(e.motivo);
    else if (!porCampo.get(d)?.includes(e.motivo)) porCampo.set(d, [...(porCampo.get(d) ?? []), e.motivo]);
  }
  const nCampos = porCampo.size + (generales.length ? 1 : 0);

  /** aria-invalid y aria-describedby del control de `campo` (el mensaje solo existe si hay error). */
  const a11y = (campo: string) =>
    porCampo.has(campo) ? { 'aria-invalid': true as const, 'aria-describedby': `${idCampo(campo)}-error` } : { 'aria-invalid': false as const };
  const error = (campo: string) =>
    porCampo.has(campo) ? (
      <p id={`${idCampo(campo)}-error`} className="sf-campo__error">
        <span aria-hidden="true">✕</span> {porCampo.get(campo)!.join(' ')}
      </p>
    ) : null;

  const limpiar = (campo: string) => setErrores((es) => (es.some((e) => destino(e.campo) === campo) ? es.filter((e) => destino(e.campo) !== campo) : es));
  const per = (campo: keyof PersonalidadEntrada, v: PersonalidadEntrada[typeof campo]) => {
    onCambio({ ...valor, personalidad: { ...valor.personalidad, [campo]: v } });
    limpiar(`personalidad.${campo}`);
  };
  const pre = <K extends keyof PreferenciasEntrada>(campo: K, v: PreferenciasEntrada[K], limpia: string = `preferencias.${campo}`) => {
    onCambio({ ...valor, preferencias: { ...valor.preferencias, [campo]: v } });
    limpiar(limpia);
  };

  function mostrar(es: ErrorCampo[]) {
    setErrores(es);
    if (modo === 'plantilla' && dentroDeAjustes(es)) setAbierto(true);
    setIntento((n) => n + 1);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (guardando) return;
    const r = validarAgente(normalizar(valor));
    if (!r.ok) return mostrar(r.errores);
    setGuardando(true);
    setErrorRed(false);
    try {
      const delServidor = await onGuardar(r.valor);
      if (delServidor?.length) mostrar(delServidor);
      else setErrores([]);
    } catch {
      setErrorRed(true);
    }
    setGuardando(false);
  }

  const p = valor.personalidad;
  const q = valor.preferencias;

  const nombre = (
    <div className="sf-campo">
      <label htmlFor={idCampo('personalidad.nombre')}>Nombre</label>
      <input
        id={idCampo('personalidad.nombre')}
        name="nombre"
        className="sf-control"
        type="text"
        autoComplete="off"
        required
        enterKeyHint="done"
        value={p.nombre}
        onChange={(e) => per('nombre', e.currentTarget.value)}
        {...a11y('personalidad.nombre')}
      />
      {error('personalidad.nombre')}
    </div>
  );

  const presupuesto = (
    <div className="sf-campo">
      <label htmlFor={idCampo('preferencias.presupuesto_max')}>Presupuesto máximo (€)</label>
      <input
        id={idCampo('preferencias.presupuesto_max')}
        name="presupuesto_max"
        className="sf-control sf-control--corto"
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={numero(q.presupuesto_max)}
        onChange={(e) => pre('presupuesto_max', e.currentTarget.valueAsNumber)}
        {...a11y('preferencias.presupuesto_max')}
      />
      {error('preferencias.presupuesto_max')}
    </div>
  );

  const lineas = (
    <fieldset className="sf-campo sf-grupo">
      <legend>Líneas rojas</legend>
      <p className="sf-campo__ayuda">Lo que no acepta nunca: ningún plan que las incumpla llega a la mesa.</p>
      <EtiquetasLineasRojas
        lineas={q.lineas_rojas}
        onCambio={(l) => pre('lineas_rojas', l)}
        tiposPlan={tiposPlan}
        idBase={idCampo('preferencias.lineas_rojas')}
        errorId={porCampo.has('preferencias.lineas_rojas') ? `${idCampo('preferencias.lineas_rojas')}-error` : undefined}
      />
      {error('preferencias.lineas_rojas')}
    </fieldset>
  );

  const restoPersonalidad = (
    <>
      <div className="sf-campo">
        <label htmlFor={idCampo('personalidad.avatar')}>Avatar</label>
        <select
          id={idCampo('personalidad.avatar')}
          name="avatar"
          className="sf-control"
          value={p.avatar}
          onChange={(e) => per('avatar', e.currentTarget.value)}
          {...a11y('personalidad.avatar')}
        >
          {(AVATARES as readonly string[]).includes(p.avatar) ? null : <option value={p.avatar}>{p.avatar}</option>}
          {AVATARES.map((a) => (
            <option key={a} value={a}>
              {TEXTO_AVATAR[a]}
            </option>
          ))}
        </select>
        {error('personalidad.avatar')}
      </div>
      <div className="sf-campo">
        <label htmlFor={idCampo('personalidad.color')}>Color</label>
        <input
          id={idCampo('personalidad.color')}
          name="color"
          className="sf-control sf-control--color"
          type="color"
          value={p.color.toLowerCase()}
          onChange={(e) => per('color', e.currentTarget.value)}
          {...a11y('personalidad.color')}
        />
        {error('personalidad.color')}
      </div>
      <div className="sf-campo">
        <label htmlFor={idCampo('personalidad.tono')}>Tono</label>
        <select
          id={idCampo('personalidad.tono')}
          name="tono"
          className="sf-control"
          value={p.tono}
          onChange={(e) => per('tono', e.currentTarget.value as PersonalidadEntrada['tono'])}
          {...a11y('personalidad.tono')}
        >
          {TONOS.map((t) => (
            <option key={t} value={t}>
              {TEXTO_TONO[t]}
            </option>
          ))}
        </select>
        {error('personalidad.tono')}
      </div>
      <div className="sf-campo">
        <label htmlFor={idCampo('personalidad.terquedad')}>Terquedad (de 1 a 5)</label>
        <input
          id={idCampo('personalidad.terquedad')}
          name="terquedad"
          className="sf-control sf-control--corto"
          type="number"
          inputMode="numeric"
          min={1}
          max={5}
          step={1}
          value={numero(p.terquedad)}
          onChange={(e) => per('terquedad', e.currentTarget.valueAsNumber)}
          aria-describedby={porCampo.has('personalidad.terquedad') ? undefined : `${idCampo('personalidad.terquedad')}-ayuda`}
          {...a11y('personalidad.terquedad')}
        />
        {porCampo.has('personalidad.terquedad') ? null : (
          <p id={`${idCampo('personalidad.terquedad')}-ayuda`} className="sf-campo__ayuda">
            1 cede enseguida; 5 no se mueve de lo suyo.
          </p>
        )}
        {error('personalidad.terquedad')}
      </div>
      <div className="sf-campo">
        <label htmlFor={idCampo('personalidad.muletillas')}>Muletillas (una por línea, hasta 5)</label>
        <textarea
          id={idCampo('personalidad.muletillas')}
          name="muletillas"
          className="sf-control"
          rows={3}
          value={p.muletillas.join('\n')}
          onChange={(e) => per('muletillas', e.currentTarget.value.split('\n'))}
          {...a11y('personalidad.muletillas')}
        />
        {error('personalidad.muletillas')}
      </div>
    </>
  );

  const franjas = (dia: 'sabado' | 'domingo') => {
    const lista = q.franjas[dia];
    const cambiar = (nueva: FranjaEntrada[], limpia: string) => pre('franjas', { ...q.franjas, [dia]: nueva }, limpia);
    const grupo = `preferencias.franjas.${dia}`;
    return (
      <fieldset key={dia} className="sf-grupo sf-franjas">
        <legend>{DIA[dia]}</legend>
        {lista.length === 0 ? <p className="sf-campo__ayuda">Sin hueco este día.</p> : null}
        {lista.map((f, i) => (
          <div key={i} className="sf-franja">
            {(['desde', 'hasta'] as const).map((lado) => {
              const campo = `${grupo}[${i}].${lado}`;
              return (
                <div key={lado} className="sf-campo">
                  <label htmlFor={idCampo(campo)}>{lado === 'desde' ? 'Desde' : 'Hasta'}</label>
                  <input
                    id={idCampo(campo)}
                    className="sf-control sf-control--corto"
                    type="time"
                    value={f[lado]}
                    onChange={(e) => cambiar(lista.map((g, j) => (j === i ? { ...g, [lado]: e.currentTarget.value } : g)), campo)}
                    {...a11y(campo)}
                  />
                  {error(campo)}
                </div>
              );
            })}
            <button type="button" className="sf-boton sf-boton--terciario" onClick={() => cambiar(lista.filter((_, j) => j !== i), grupo)}>
              Quitar<span className="sf-oculto"> la franja {i + 1} del {DIA[dia].toLowerCase()}</span>
            </button>
          </div>
        ))}
        <button
          type="button"
          id={idCampo(grupo)}
          className="sf-boton sf-boton--terciario"
          onClick={() => cambiar([...lista, { desde: '10:00', hasta: '14:00' }], grupo)}
          aria-describedby={porCampo.has(grupo) ? `${idCampo(grupo)}-error` : undefined}
          data-invalido={porCampo.has(grupo) ? '' : undefined}
        >
          Añadir franja<span className="sf-oculto"> el {DIA[dia].toLowerCase()}</span>
        </button>
        {error(grupo)}
      </fieldset>
    );
  };

  const radios = <V extends string | number>(campo: string, nombreCampo: string, opciones: readonly (readonly [V, string])[], actual: V, elegir: (v: V) => void) => (
    <div className="sf-chips">
      {opciones.map(([v, texto], i) => (
        <label key={String(v)} className="sf-chip">
          <input
            type="radio"
            name={nombreCampo}
            value={String(v)}
            id={i === 0 ? idCampo(campo) : undefined}
            checked={actual === v}
            onChange={() => elegir(v)}
            {...a11y(campo)}
          />
          <span>{texto}</span>
        </label>
      ))}
    </div>
  );

  const restoPreferencias = (
    <>
      <fieldset className="sf-campo sf-grupo">
        <legend>Intereses</legend>
        <div className="sf-chips">
          {INTERESES.map((x, i) => (
            <label key={x} className="sf-chip">
              <input
                type="checkbox"
                name="intereses"
                value={x}
                id={i === 0 ? idCampo('preferencias.intereses') : undefined}
                checked={q.intereses.includes(x)}
                onChange={(e) => pre('intereses', e.currentTarget.checked ? [...q.intereses, x] : q.intereses.filter((y) => y !== x))}
                {...a11y('preferencias.intereses')}
              />
              <span>{x}</span>
            </label>
          ))}
        </div>
        {error('preferencias.intereses')}
      </fieldset>
      <fieldset className="sf-campo sf-grupo">
        <legend>Energía</legend>
        {radios('preferencias.energia', 'energia', ENERGIA, q.energia as 1 | 2 | 3, (v) => pre('energia', v))}
        {error('preferencias.energia')}
      </fieldset>
      <fieldset className="sf-campo sf-grupo">
        <legend>Cuándo puede</legend>
        {franjas('sabado')}
        {franjas('domingo')}
      </fieldset>
      <fieldset className="sf-campo sf-grupo">
        <legend>Ambiente</legend>
        {radios('preferencias.ambiente', 'ambiente', AMBIENTE, q.ambiente, (v) => pre('ambiente', v))}
        {error('preferencias.ambiente')}
      </fieldset>
    </>
  );

  return (
    <form ref={form} className="sf-form-agente" onSubmit={enviar} noValidate aria-busy={guardando}>
      <p role="status" className={nCampos ? 'sf-form-agente__resumen' : 'sf-oculto'}>
        {nCampos ? `No se ha guardado: revisa ${nCampos === 1 ? '1 campo' : `${nCampos} campos`}.` : ''}
      </p>
      {generales.length ? (
        <p className="sf-campo__error">
          <span aria-hidden="true">✕</span> {generales.join(' ')}
        </p>
      ) : null}

      {modo === 'plantilla' ? (
        <>
          {nombre}
          {presupuesto}
          {lineas}
          <details className="sf-ajustes" open={abierto} onToggle={(e) => setAbierto(e.currentTarget.open)}>
            <summary>Más ajustes</summary>
            <div className="sf-ajustes__cuerpo">
              <section className="sf-bloque" aria-labelledby="fa-t-personalidad">
                <Heading level={2} id="fa-t-personalidad">
                  Personalidad
                </Heading>
                {restoPersonalidad}
              </section>
              <section className="sf-bloque" aria-labelledby="fa-t-preferencias">
                <Heading level={2} id="fa-t-preferencias">
                  Preferencias
                </Heading>
                {restoPreferencias}
              </section>
            </div>
          </details>
        </>
      ) : (
        <>
          <section className="sf-bloque" aria-labelledby="fa-t-personalidad">
            <Heading level={2} id="fa-t-personalidad">
              Personalidad
            </Heading>
            {nombre}
            {restoPersonalidad}
          </section>
          <section className="sf-bloque" aria-labelledby="fa-t-preferencias">
            <Heading level={2} id="fa-t-preferencias">
              Preferencias
            </Heading>
            {presupuesto}
            {restoPreferencias}
            {lineas}
          </section>
        </>
      )}

      <div className="sf-form-agente__acciones">
        {errorRed ? (
          <p className="sf-form-agente__red" role="alert">
            <span aria-hidden="true">✕</span> {ERROR_RED}
          </p>
        ) : null}
        <button type="submit" className="sf-boton sf-boton--primario" aria-busy={guardando}>
          {textoGuardar}
        </button>
        {acciones}
      </div>
    </form>
  );
}
