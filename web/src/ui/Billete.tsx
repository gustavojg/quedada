'use client';

// Composición sin estado que pinta la isla de la mesa: ver la nota de frontera en ./Hilo.tsx.
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import type { ReactNode } from 'react';
import './billete.css';
import { cuanto, fechaLarga, franja, nombreDia, type PlanFinal, type SinPlanInfo } from '../lib/mesa-estado';

/**
 * Billete del plan final (brain/design-brief.md, «Plantillas UI/UX»: la página de evento de Partiful; y
 * docs/design/mockups/mesa-id.html): borde troquelado, rótulos Qué / Cuándo / Dónde / Cuánto / Cómo llegar y
 * un sello girado ACUERDO o ELEGIDO POR VOTACIÓN. Cada fila es «rótulo: valor» en texto plano, así que se
 * copia tal cual a WhatsApp. Los botones de voto y cierre llegan con «aprobar-y-cerrar».
 */

function Fila({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="sf-ficha__fila">
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Enlace o pista para saber más: web oficial, búsqueda sugerida (plan tipo, sin enlace inventado) o nada (en casa). */
function MasInfo({ plan }: { plan: PlanFinal }) {
  if (plan.en_casa) return null;
  if (plan.url_oficial)
    return (
      <p className="sf-billete__pie">
        <a href={plan.url_oficial} target="_blank" rel="noopener noreferrer">
          Web oficial de {plan.nombre}
        </a>
      </p>
    );
  if (plan.busqueda_sugerida)
    return (
      <p className="sf-billete__pie">
        Es un plan tipo: busca «{plan.busqueda_sugerida}» para elegir el sitio concreto.
      </p>
    );
  return null;
}

/** `ronda` es opcional: /aprobar/<id>/ no la conoce y el billete se pinta sin esa línea. */
export function TarjetaPlanFinal({ plan, ronda, id = 'billete' }: { plan: PlanFinal; ronda?: number; id?: string }) {
  const votacion = plan.motivo === 'votacion';
  const porQue = votacion
    ? (plan.explicacion ?? 'Al acabar las rondas, gana el plan con la nota mínima más alta.')
    : 'Todos lo han aceptado en la misma ronda.';
  return (
    <article className="sf-billete" aria-labelledby={`${id}-t`}>
      <div className="sf-billete__cabeza">
        <div className="sf-billete__titulo">
          <Heading level={2} id={`${id}-t`}>
            {plan.nombre}
          </Heading>
          {ronda !== undefined ? (
            <Text type="supporting" as="p">
              Llegada en la ronda {ronda}
            </Text>
          ) : null}
        </div>
        <p className={`sf-billete__sello${votacion ? ' sf-billete__sello--votacion' : ''}`}>{votacion ? 'ELEGIDO POR VOTACIÓN' : 'ACUERDO'}</p>
      </div>
      <div className="sf-billete__troquel" aria-hidden="true" />
      <dl className="sf-ficha sf-billete__cuerpo">
        <Fila rotulo="Qué">{plan.en_casa ? `${plan.nombre} (plan en casa)` : plan.nombre}</Fila>
        <Fila rotulo="Cuándo">
          {nombreDia(plan.dia)} {fechaLarga(plan.fecha)}, de {franja(plan.hora_inicio, plan.duracion_min)}
        </Fila>
        <Fila rotulo="Dónde">{plan.en_casa ? 'En casa de alguien de la mesa' : plan.zona}</Fila>
        <Fila rotulo="Cuánto">
          {cuanto(plan.coste_pp)}{' '}
          <Text type="supporting">(orientativo, revisado el {fechaLarga(plan.revisado_el)})</Text>
        </Fila>
        <Fila rotulo="Cómo llegar">{plan.como_llegar}</Fila>
        <Fila rotulo="Por qué">{porQue}</Fila>
      </dl>
      <MasInfo plan={plan} />
    </article>
  );
}

/** Billete roto: no hay ningún plan que respete las líneas rojas de todos; se listan los choques. */
export function SinPlan({ info, id = 'sin-plan' }: { info: SinPlanInfo; id?: string }) {
  const texto = info.texto || 'No hay ningún plan que cumpla las líneas rojas de todos';
  return (
    <article className="sf-billete sf-billete--roto" aria-labelledby={`${id}-t`}>
      <svg className="sf-billete__roto" viewBox="0 0 120 64" aria-hidden="true" focusable="false">
        <path d="M4 10 H54 L48 20 L56 30 L48 40 L56 50 L50 58 H4 Z" />
        <path d="M64 6 H116 V54 H66 L60 44 L68 34 L60 24 L68 14 Z" transform="rotate(6 90 30)" />
      </svg>
      <p className="sf-billete__error" id={`${id}-t`}>
        <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M6 6 L18 18 M18 6 L6 18" />
        </svg>
        <span>{texto.replace(/\.?$/, '.')}</span>
      </p>
      {info.choques.length ? (
        <>
          <Text as="p">Chocan las líneas rojas de:</Text>
          <ul className="sf-billete__choques">
            {info.choques.map((c) => (
              <li key={`${c.a}|${c.b}`}>
                {c.a} y {c.b}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {info.resumen ? (
        <Text type="supporting" as="p">
          {info.resumen}
        </Text>
      ) : null}
    </article>
  );
}
