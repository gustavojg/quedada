'use client';

// Lo pinta FormAgente.tsx dentro de las islas de /agentes/: ver su nota de frontera.
import { useState, type KeyboardEvent } from 'react';
import './formagente.css';
import {
  ETIQUETA_LINEA_ROJA,
  etiquetaLineaRoja,
  nombreTipoPlan,
  TIPOS_LINEA_ROJA,
  type LineaRojaEntrada,
  type TipoLineaRoja,
} from '../lib/agente';

/**
 * Líneas rojas de un agente como etiquetas (brain/design.md, «Componentes»: EtiquetasLineasRojas). Cada
 * etiqueta lleva su texto de cara a la persona («Sin coche», «A menos de 60 min») y un botón nativo «Quitar
 * <etiqueta>» de ≥ 44×44 px (Espacio o Enter lo activan, sin JS de teclado propio). Debajo, «Añadir línea
 * roja»: un <select> con los 5 tipos y, según el tipo, su parámetro (minutos, euros, tipo de plan del catálogo
 * o ambiente) y el botón «Añadir». Enter en el parámetro añade la línea en vez de enviar el formulario.
 *
 * Controles nativos con clases `sf-*` y solo variables del tema (formagente.css): los de Astryx desbordaban
 * perf-budget.json (ver src/app/nueva/NuevaIsla.tsx).
 */

export interface EtiquetasLineasRojasProps {
  lineas: LineaRojaEntrada[];
  onCambio: (lineas: LineaRojaEntrada[]) => void;
  /** Tipos de plan del catálogo para «Sin un tipo de plan» (GET /api/lineas-rojas). */
  tiposPlan: string[];
  /** Id del selector «Añadir línea roja» (único en la página): el foco va ahí si el grupo tiene un error. */
  idBase: string;
  /** Id del mensaje de error del grupo, si lo hay: el selector lo lleva en aria-describedby y aria-invalid. */
  errorId?: string;
}

function nuevaLinea(tipo: TipoLineaRoja, minutos: number, euros: number, tipoPlan: string, ambiente: 'interior' | 'exterior'): LineaRojaEntrada {
  switch (tipo) {
    case 'distancia_max':
      return { tipo, minutos };
    case 'sin_coche':
      return { tipo };
    case 'tipos_excluidos':
      return { tipo, tipos: [tipoPlan] };
    case 'coste_max':
      return { tipo, euros };
    case 'ambiente_obligatorio':
      return { tipo, ambiente };
  }
}

export function EtiquetasLineasRojas({ lineas, onCambio, tiposPlan, idBase, errorId }: EtiquetasLineasRojasProps) {
  const [tipo, setTipo] = useState<TipoLineaRoja>('distancia_max');
  const [minutos, setMinutos] = useState(45);
  const [euros, setEuros] = useState(20);
  const [tipoPlan, setTipoPlan] = useState('');
  const [ambiente, setAmbiente] = useState<'interior' | 'exterior'>('exterior');
  const planElegido = tipoPlan || tiposPlan[0] || '';
  const sinParametro = (tipo === 'tipos_excluidos' && !planElegido) || (tipo === 'distancia_max' && !(minutos > 0 && Number.isInteger(minutos))) || (tipo === 'coste_max' && !(euros >= 0));

  const quitar = (i: number) => onCambio(lineas.filter((_, j) => j !== i));
  const anadir = () => {
    if (sinParametro) return;
    onCambio([...lineas, nuevaLinea(tipo, minutos, euros, planElegido, ambiente)]);
  };
  // Enter en el parámetro añade la línea (no envía el formulario de fuera).
  const enter = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      anadir();
    }
  };

  return (
    <div className="sf-lineas">
      {lineas.length ? (
        <ul className="sf-etiquetas" aria-label="Líneas rojas puestas">
          {lineas.map((l, i) => {
            const texto = etiquetaLineaRoja(l);
            return (
              <li key={`${i}-${texto}`} className="sf-etiqueta">
                <span>{texto}</span>
                <button type="button" className="sf-etiqueta__quitar" onClick={() => quitar(i)}>
                  <span aria-hidden="true">✕</span>
                  <span className="sf-oculto">Quitar {texto}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="sf-campo__ayuda">Sin líneas rojas: cualquier plan del catálogo le vale.</p>
      )}

      <div className="sf-lineas__anadir">
        <label htmlFor={idBase}>Añadir línea roja</label>
        <div className="sf-lineas__fila">
          <select
            id={idBase}
            className="sf-control"
            value={tipo}
            onChange={(e) => setTipo(e.currentTarget.value as TipoLineaRoja)}
            aria-describedby={errorId}
            aria-invalid={errorId ? true : false}
          >
            {TIPOS_LINEA_ROJA.map((t) => (
              <option key={t} value={t}>
                {ETIQUETA_LINEA_ROJA[t]}
              </option>
            ))}
          </select>
          {tipo === 'distancia_max' ? (
            <input
              aria-label="Minutos como mucho"
              className="sf-control sf-control--corto"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={Number.isNaN(minutos) ? '' : minutos}
              onChange={(e) => setMinutos(e.currentTarget.valueAsNumber)}
              onKeyDown={enter}
            />
          ) : tipo === 'coste_max' ? (
            <input
              aria-label="Euros como mucho"
              className="sf-control sf-control--corto"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={Number.isNaN(euros) ? '' : euros}
              onChange={(e) => setEuros(e.currentTarget.valueAsNumber)}
              onKeyDown={enter}
            />
          ) : tipo === 'tipos_excluidos' ? (
            <select aria-label="Tipo de plan" className="sf-control" value={planElegido} onChange={(e) => setTipoPlan(e.currentTarget.value)}>
              {tiposPlan.map((t) => (
                <option key={t} value={t}>
                  {nombreTipoPlan(t)}
                </option>
              ))}
            </select>
          ) : tipo === 'ambiente_obligatorio' ? (
            <select aria-label="Ambiente" className="sf-control" value={ambiente} onChange={(e) => setAmbiente(e.currentTarget.value as 'interior' | 'exterior')}>
              <option value="exterior">exterior</option>
              <option value="interior">interior</option>
            </select>
          ) : null}
          <button type="button" className="sf-boton" onClick={anadir} aria-disabled={sinParametro}>
            Añadir
          </button>
        </div>
      </div>
    </div>
  );
}
