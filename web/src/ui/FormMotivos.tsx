'use client';

// Isla compartida por /aprobar/<id>/ (src/app/aprobar/AprobarIsla.tsx) y la mesa (src/ui/EstadoAprobacion.tsx):
// las dos la piden con import(), así que viaja en su propio chunk.
import { useId, useState, type FormEvent } from 'react';
import './aprobacion.css';
import { contador, MAX_COMENTARIO, MOTIVOS, validarVoto } from '../lib/aprobacion';

/**
 * Formulario de «No me vale» (docs/design/mockups/aprobar-id.html, `.form-motivo`): un fieldset «¿Qué falla?»
 * con los 7 motivos como checkbox nativos dentro de su chip (Espacio los marca, el chip entero es la zona
 * táctil de 44 px y el foco se ve en ladrillo), el comentario opcional con su contador y «Enviar «No me
 * vale»». Valida al enviar (guía «forms» de Modern Web Guidance: nada de errores mientras se escribe), deja el
 * error en role="alert" enlazado por aria-describedby y lleva el foco al primer chip.
 * El comentario solo sale por `onEnviar`: quien lo usa lo manda en el cuerpo del voto y no llega a ningún agente.
 */

const VALORES = new Set<string>(MOTIVOS.map((m) => m.valor));

export type Envio = { ok: true; motivos: string[]; comentario: string | null } | { ok: false; error: string; campo: 'motivos' | 'comentario' };

/** Valida lo marcado y lo escrito; el comentario vacío va como null y los motivos desconocidos se descartan. */
export function procesarEnvio(marcados: readonly string[], comentario: string): Envio {
  const motivos = [...new Set(marcados.filter((m) => VALORES.has(m)))];
  const texto = comentario.trim() === '' ? null : comentario;
  const error = validarVoto('no', motivos, texto);
  if (error) return { ok: false, error, campo: motivos.length === 0 ? 'motivos' : 'comentario' };
  return { ok: true, motivos, comentario: texto };
}

export interface FormMotivosProps {
  id: string;
  onEnviar: (motivos: string[], comentario: string | null) => void;
  /** Oculto (pero montado: conserva lo marcado) mientras «No me vale» está plegado. */
  hidden?: boolean;
  enviando?: boolean;
  /** Leyenda del fieldset; en la mesa nombra al agente. */
  leyenda?: string;
  textoEnviar?: string;
  /** Con comentario libre (en /aprobar). En la mesa no: el voto desde la mesa no lleva comentario. */
  conComentario?: boolean;
  /** Solo para pintar un estado concreto (tests y estados del mockup). */
  comentarioInicial?: string;
  errorInicial?: string;
}

export function FormMotivos({
  id,
  onEnviar,
  hidden = false,
  enviando = false,
  leyenda = '¿Qué falla?',
  textoEnviar = 'Enviar «No me vale»',
  conComentario = true,
  comentarioInicial = '',
  errorInicial,
}: FormMotivosProps) {
  const base = useId();
  const [comentario, setComentario] = useState(comentarioInicial);
  const [error, setError] = useState<{ texto: string; campo: 'motivos' | 'comentario' } | null>(
    errorInicial ? { texto: errorInicial, campo: 'motivos' } : null,
  );
  const idError = `${base}-error`;
  const idContador = `${base}-contador`;
  const idComentario = `${base}-comentario`;

  const alEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const marcados = new FormData(form).getAll('motivo').map(String);
    const r = procesarEnvio(marcados, comentario);
    if (!r.ok) {
      setError({ texto: r.error, campo: r.campo });
      const destino = r.campo === 'motivos' ? form.querySelector<HTMLInputElement>('input[name="motivo"]') : form.querySelector<HTMLTextAreaElement>('textarea');
      destino?.focus();
      return;
    }
    setError(null);
    onEnviar(r.motivos, r.comentario);
  };

  // Al marcar un motivo o corregir el comentario, el error se retira (no se avisa mientras se escribe).
  const alCambiar = () => {
    if (error) setError(null);
  };

  const alerta = (
    <p className="sf-motivos__error" id={idError} role="alert">
      <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 3 L22 20 H2 Z M12 10 V14 M12 17 V17.01" />
      </svg>
      <span>{error?.texto}</span>
    </p>
  );

  return (
    <form className="sf-motivos" id={id} hidden={hidden} aria-busy={enviando || undefined} aria-labelledby={`${base}-leyenda`} noValidate onSubmit={alEnviar}>
      <fieldset aria-describedby={error?.campo === 'motivos' ? idError : undefined} onChange={alCambiar}>
        <legend id={`${base}-leyenda`}>{leyenda}</legend>
        <div className="sf-motivos__chips">
          {MOTIVOS.map((m) => (
            <label className="chip chip-check" key={m.valor}>
              <input type="checkbox" name="motivo" value={m.valor} />
              {m.etiqueta}
            </label>
          ))}
        </div>
        {error?.campo === 'motivos' ? alerta : null}
      </fieldset>
      {conComentario ? (
      <div className="sf-motivos__campo">
        <label htmlFor={idComentario}>Comentario (opcional)</label>
        <textarea
          id={idComentario}
          name="comentario"
          rows={2}
          maxLength={MAX_COMENTARIO}
          value={comentario}
          aria-describedby={error?.campo === 'comentario' ? `${idContador} ${idError}` : idContador}
          aria-invalid={error?.campo === 'comentario' || undefined}
          onChange={(e) => {
            setComentario(e.target.value);
            alCambiar();
          }}
        />
        <span className="sf-motivos__contador" id={idContador}>
          {contador(comentario)}
        </span>
        {error?.campo === 'comentario' ? alerta : null}
      </div>
      ) : null}
      <button type="submit" className="sf-boton sf-motivos__enviar" disabled={enviando}>
        {textoEnviar}
      </button>
    </form>
  );
}
