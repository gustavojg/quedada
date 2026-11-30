'use client';

import { Text } from '@astryxdesign/core/Text';
import type { ReactNode } from 'react';
import './hilo.css';
import { cuando, cuanto, nombrePlan, type Nota, type Opcion, type VarianteRotulo } from '../lib/mesa-estado';

/**
 * Hilo de la mesa (brain/design-brief.md, «Plantillas UI/UX»; docs/design/mockups/mesa-id.html): todos los
 * agentes a la izquierda con avatar, nombre y una franja de su color; el moderador no es una burbuja sino un
 * rótulo centrado en mono sobre crema, como la pizarra del camarero. Estilos solo con clases `sf-*` de
 * globals.css (tokens).
 *
 * Composiciones sin estado ni efectos: las pinta la isla de la mesa (src/app/mesa/MesaIsla.tsx) con lo que
 * llega por SSE, así que viajan al cliente con ella. Por eso llevan 'use client' y están en la lista blanca de
 * islas (src/setup.test.ts): la frontera queda explícita y tests/build/islas.test.ts no ve un componente de
 * servidor colado en un chunk de cliente.
 */

/** Agentes con color de ejemplo en globals.css (`--color-agente-<id>`); el resto lleva la franja neutra. */
const CON_COLOR = new Set(['lucia', 'marcos', 'ana', 'dani']);
export const claseAgente = (avatar: string) => `sf-agente--${CON_COLOR.has(avatar) ? avatar : 'otro'}`;

/**
 * Rasgo de cada personaje, distinguible sin color (WCAG 1.4.1): Lucía lleva flor en el pelo, Marcos gafas y
 * manta, Ana moño y monedero, Dani gorro de lana. Un agente propio lleva flequillo.
 */
function Rasgo({ avatar }: { avatar: string }) {
  switch (avatar) {
    case 'lucia':
      return (
        <>
          <path className="sf-avatar__trazo" d="M8 17 Q20 4 32 17" />
          <circle className="sf-avatar__ojo" cx="15" cy="20" r="1.6" />
          <circle className="sf-avatar__ojo" cx="25" cy="20" r="1.6" />
          <ellipse className="sf-avatar__ojo" cx="20" cy="27" rx="3.5" ry="2.6" />
          <circle className="sf-avatar__flor" cx="29" cy="10" r="4.5" />
          <circle className="sf-avatar__ojo" cx="29" cy="10" r="1.8" />
        </>
      );
    case 'marcos':
      return (
        <>
          <path className="sf-avatar__trazo" d="M11 18 H18 M22 18 H29 M12 18 Q14.5 21 17 18 M23 18 Q25.5 21 28 18" />
          <path className="sf-avatar__trazo" d="M16 26 H24" />
          <path className="sf-avatar__trazo sf-avatar__trazo--grueso" d="M6 31 Q20 24 34 31" />
        </>
      );
    case 'ana':
      return (
        <>
          <circle className="sf-avatar__relleno" cx="20" cy="5" r="4" />
          <path className="sf-avatar__trazo" d="M9 15 Q20 8 31 15" />
          <circle className="sf-avatar__ojo" cx="15" cy="20" r="1.6" />
          <circle className="sf-avatar__ojo" cx="25" cy="20" r="1.6" />
          <path className="sf-avatar__trazo" d="M16 26 Q20 28 24 26" />
          <rect className="sf-avatar__flor" x="26" y="27" width="8" height="6" rx="1.5" />
        </>
      );
    case 'dani':
      return (
        <>
          <path className="sf-avatar__relleno" d="M9 15 Q20 1 31 15 Z" />
          <circle className="sf-avatar__relleno" cx="20" cy="5" r="2.2" />
          <circle className="sf-avatar__ojo" cx="15" cy="20" r="1.6" />
          <circle className="sf-avatar__ojo" cx="25" cy="20" r="1.6" />
          <path className="sf-avatar__trazo" d="M15 25 Q20 29 25 25" />
          <path className="sf-avatar__trazo" d="M10 33 L14 27" />
        </>
      );
    default:
      return (
        <>
          <path className="sf-avatar__trazo" d="M10 14 L14 11 L18 14 L22 11 L26 14 L30 11" />
          <circle className="sf-avatar__ojo" cx="15" cy="20" r="1.6" />
          <circle className="sf-avatar__ojo" cx="25" cy="20" r="1.6" />
          <path className="sf-avatar__trazo" d="M15 26 Q20 29 25 26" />
        </>
      );
  }
}

/** Avatar del personaje: forma propia más un anillo de su color como refuerzo. Decorativo (el nombre va al lado). */
export function AvatarPersona({ avatar, pequeno = false }: { avatar: string; pequeno?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 40 40"
      className={`sf-avatar ${pequeno ? 'sf-avatar--sm ' : ''}${claseAgente(avatar)}`}
    >
      <circle className="sf-avatar__franja" cx="20" cy="20" r="19" />
      <circle className="sf-avatar__cara" cx="20" cy="20" r="16.5" />
      <Rasgo avatar={avatar} />
    </svg>
  );
}

export interface NotaDe {
  nombre: string;
  nota: Nota;
}

/** Celda de una nota: cifra 0-10 o veto tachado con su motivo (no solo color). */
export function TextoNota({ nota }: { nota: Nota }) {
  if (typeof nota === 'number') return <>{nota}</>;
  return (
    <>
      <s>Veto</s> <Text type="supporting">{nota.motivo ?? nota.veto}</Text>
    </>
  );
}

/** Detalle plegado de una propuesta: qué, cuándo, dónde, cuánto y lo que le ponen los demás. */
export function TarjetaPropuesta({ opcion, notas = [] }: { opcion: Opcion; notas?: NotaDe[] }) {
  const que = opcion.plan_id_2 ? `${nombrePlan(opcion.plan_id)} y ${nombrePlan(opcion.plan_id_2)}` : nombrePlan(opcion.plan_id);
  return (
    <dl className="sf-ficha">
      <Fila rotulo="Qué">{que}</Fila>
      <Fila rotulo="Cuándo">{cuando(opcion.dia, opcion.hora_inicio, opcion.duracion_min)}</Fila>
      <Fila rotulo="Dónde">{opcion.zona}</Fila>
      <Fila rotulo="Cuánto">{cuanto(opcion.coste_pp)}</Fila>
      {notas.length ? (
        <Fila rotulo="Notas">
          <ul className="sf-notas">
            {notas.map((n) => (
              <li key={n.nombre}>
                <Text weight="bold">{n.nombre}</Text> <TextoNota nota={n.nota} />
              </li>
            ))}
          </ul>
        </Fila>
      ) : null}
    </dl>
  );
}

function Fila({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="sf-ficha__fila">
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export interface BurbujaAgenteProps {
  nombre: string;
  avatar: string;
  voz: string;
  /** «HH:MM» del mensaje. */
  hora?: string;
  propuesta?: { id: string; opcion: Opcion };
  notas?: NotaDe[];
  /** Id del nombre, para nombrar el article (único en la página). */
  id?: string;
}

/** Mensaje de un agente: avatar, nombre, hora, voz y, si trae propuesta, su detalle plegado en <details>. */
export function BurbujaAgente({ nombre, avatar, voz, hora, propuesta, notas, id }: BurbujaAgenteProps) {
  return (
    <article className={`sf-burbuja ${claseAgente(avatar)}`} aria-labelledby={id}>
      <AvatarPersona avatar={avatar} />
      <div className="sf-burbuja__cuerpo">
        <p className="sf-burbuja__quien">
          <Text weight="bold" id={id}>
            {nombre}
          </Text>
          {hora ? (
            <Text type="supporting">
              <time>{hora}</time>
            </Text>
          ) : null}
        </p>
        <p className="sf-voz">{voz}</p>
        {propuesta ? (
          <details className="sf-propuesta">
            <summary>Ver su propuesta</summary>
            <TarjetaPropuesta opcion={propuesta.opcion} notas={notas} />
          </details>
        ) : null}
      </div>
    </article>
  );
}

function IconoRotulo({ variante }: { variante: VarianteRotulo }) {
  if (variante === 'ronda') return null;
  const d =
    variante === 'acuerdo'
      ? 'M5 12.5 L10 17 L19 7'
      : variante === 'votacion'
        ? 'M4 11 H20 V20 H4 Z M9 11 V5 H15 V11'
        : 'M12 3 L22 20 H2 Z M12 10 V14 M12 17 V17.01';
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="sf-icono">
      <path d={d} />
    </svg>
  );
}

/** Rótulo del moderador: mono, centrado, sobre crema. No es una burbuja ni un article. */
export function RotuloModerador({ texto, variante }: { texto: string; variante: VarianteRotulo }) {
  return (
    <p className={`sf-rotulo sf-rotulo--${variante}`}>
      <IconoRotulo variante={variante} />
      <span>{texto}</span>
    </p>
  );
}

/** «Lucía está pensando…» mientras llega su turno. */
export function Pensando({ nombre, avatar }: { nombre: string; avatar: string }) {
  return (
    <p className="sf-pensando">
      <AvatarPersona avatar={avatar} pequeno />
      <span>{nombre} está pensando…</span>
      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 8" className="sf-pensando__puntos">
        <circle cx="4" cy="4" r="2.5" />
        <circle cx="12" cy="4" r="2.5" />
        <circle cx="20" cy="4" r="2.5" />
      </svg>
    </p>
  );
}

/** Carga de la mesa: «Preparando la mesa…» y tres burbujas esqueleto. */
export function EsqueletoHilo() {
  return (
    <div className="sf-hilo" aria-busy="true">
      <p className="sf-rotulo sf-rotulo--ronda">
        <span>Preparando la mesa…</span>
      </p>
      {[0, 1, 2].map((i) => (
        <div key={i} className="sf-burbuja sf-burbuja--esqueleto" aria-hidden="true">
          <span className="sf-esqueleto sf-esqueleto--avatar" />
          <span className="sf-burbuja__cuerpo">
            <span className="sf-esqueleto sf-esqueleto--linea" />
            <span className="sf-esqueleto sf-esqueleto--linea sf-esqueleto--corta" />
          </span>
        </div>
      ))}
    </div>
  );
}
