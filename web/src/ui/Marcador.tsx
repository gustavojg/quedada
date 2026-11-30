'use client';

// Composición sin estado que pinta la isla de la mesa: ver la nota de frontera en ./Hilo.tsx.
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import './marcador.css';
import { nombrePlan, type Nota, type PropuestaMesa } from '../lib/mesa-estado';
import { TextoNota } from './Hilo';

/**
 * Marcador de la mesa (brain/design-brief.md: la tabla participantes × opciones de Rallly, con cifras 0-10 y
 * los vetos tachados) y la línea de rondas, la firma visual: la negociación como una línea de metro que acaba
 * en el destino. Solo estado; el panel desplegable en móvil y su Esc los pone la isla de la mesa.
 */

export function ContadorRondas({ ronda, maxRondas }: { ronda: number; maxRondas: number }) {
  return (
    <Text weight="bold" hasTabularNumbers>
      Ronda {Math.max(ronda, 1)} de {maxRondas}
    </Text>
  );
}

export type FinalRondas = 'acuerdo' | 'votacion' | 'sin_plan';
const TEXTO_FINAL: Record<FinalRondas, string> = { acuerdo: 'acuerdo', votacion: 'elegido por votación', sin_plan: 'sin plan' };

/**
 * Línea de rondas: estaciones hechas (llenas), la actual (más grande, con anillo) y las libres (huecas), y el
 * destino como un cuadrado. Forma y texto además del color (WCAG 1.4.1); el pie dice la ronda en palabras.
 */
export function LineaRondas({ ronda, maxRondas, final, id }: { ronda: number; maxRondas: number; final?: FinalRondas | null; id?: string }) {
  const paso = 52;
  const x = (i: number) => 12 + i * paso;
  const ancho = x(maxRondas) + 12;
  const leyenda =
    ronda <= 0 ? 'Preparando la mesa' : `Ronda ${ronda} de ${maxRondas}${final ? `: ${TEXTO_FINAL[final]}` : ''}`;
  const hasta = ronda <= 0 ? 0 : final ? ronda : ronda - 1;
  return (
    <figure className="sf-rondas">
      <svg className="sf-linea-rondas" viewBox={`0 0 ${ancho} 24`} role="img" aria-labelledby={id ? `${id}-txt` : undefined} aria-label={id ? undefined : leyenda}>
        {hasta > 0 ? <path className="sf-linea--hecha" d={`M${x(0)} 12 H${x(hasta - 1)}`} /> : null}
        <path className="sf-linea--pendiente" d={`M${x(Math.max(hasta - 1, 0))} 12 H${x(maxRondas)}`} />
        {Array.from({ length: maxRondas }, (_, i) => {
          const n = i + 1;
          const clase = n < ronda || (final && n === ronda) ? 'hecha' : n === ronda ? 'actual' : 'libre';
          return <circle key={n} className={`sf-estacion sf-estacion--${clase}`} cx={x(i)} cy="12" r={clase === 'actual' ? 7 : clase === 'hecha' ? 6 : 5} />;
        })}
        <rect className={`sf-destino${final ? ' sf-destino--llegado' : ''}`} x={x(maxRondas) - 6} y="6" width="12" height="12" rx="2" />
      </svg>
      <figcaption id={id ? `${id}-txt` : undefined}>
        <Text type="supporting" hasTabularNumbers>
          {leyenda}
        </Text>
      </figcaption>
    </figure>
  );
}

export interface Participante {
  agente_id: string;
  nombre: string;
}

const minimo = (p: PropuestaMesa, ps: Participante[]): number | null => {
  const notas = ps.filter((x) => !p.autores.includes(x.agente_id)).map((x) => p.puntuaciones[x.agente_id]);
  if (notas.some((n) => n !== undefined && typeof n !== 'number')) return null;
  const cifras = notas.filter((n): n is number => typeof n === 'number');
  return cifras.length ? Math.min(...cifras) : null;
};

function Celda({ p, agente }: { p: PropuestaMesa; agente: string }) {
  if (p.autores.includes(agente)) return <td className="sf-marcador__autor">propone</td>;
  const n: Nota | undefined = p.puntuaciones[agente];
  if (n === undefined) return <td>—</td>;
  return <td className={typeof n === 'number' ? undefined : 'sf-marcador__veto'}>{<TextoNota nota={n} />}</td>;
}

export interface MarcadorProps {
  ronda: number;
  maxRondas: number;
  participantes: Participante[];
  propuestas: PropuestaMesa[];
  /** Id de la propuesta del plan final, para marcar su fila. */
  elegida?: string | null;
  id?: string;
}

/**
 * «Ronda X de N» y la nota 0-10 de cada agente a cada propuesta viva; las vetadas siguen con el veto tachado y
 * su motivo. Las descartadas por el moderador (tope de propuestas, guardia) no salen.
 */
export function Marcador({ ronda, maxRondas, participantes, propuestas, elegida, id = 'marcador' }: MarcadorProps) {
  const filas = propuestas.filter((p) => p.viva || Object.values(p.puntuaciones).some((n) => typeof n !== 'number'));
  return (
    <section className="sf-marcador" id={id} aria-labelledby={`${id}-t`}>
      <Heading level={2} id={`${id}-t`}>
        Marcador
      </Heading>
      <ContadorRondas ronda={ronda} maxRondas={maxRondas} />
      <Text type="supporting" as="p">
        Cada agente puntúa de 0 a 10. Gana el plan con la nota mínima más alta.
      </Text>
      {filas.length === 0 ? (
        <Text as="p">Aún no hay propuestas en la mesa.</Text>
      ) : (
        <div className="sf-tabla-scroll">
          <table className="sf-tabla-marcador">
            <thead>
              <tr>
                <th scope="col">Propuesta</th>
                {participantes.map((x) => (
                  <th key={x.agente_id} scope="col">
                    {x.nombre}
                  </th>
                ))}
                <th scope="col">Mínimo</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((p) => {
                const min = minimo(p, participantes);
                return (
                  <tr key={p.id} className={p.id === elegida ? 'sf-marcador__elegida' : undefined}>
                    <th scope="row">
                      {nombrePlan(p.opcion.plan_id)}
                      {p.id === elegida ? <Text type="supporting"> (elegida)</Text> : null}
                    </th>
                    {participantes.map((x) => (
                      <Celda key={x.agente_id} p={p} agente={x.agente_id} />
                    ))}
                    <td>{min === null ? '—' : <strong>{min}</strong>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
