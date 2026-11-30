import { Heading } from '@astryxdesign/core/Heading';
import demo from '../../../content/demo/ejemplo.json';
import { PROMESA, TITULAR } from '../lib/site';
import { DemoPortada } from '../ui/DemoPortada';
import { BotonesPortada } from './BotonesPortada';
import './portada.css';

/**
 * Portada (docs/design/mockups/inicio.html y docs/design/screens.yaml, ruta /; brain/design-brief.md,
 * «Portada»). Componente de servidor: las únicas islas son los botones (BotonesPortada) y la mesa de ejemplo
 * (DemoPortada, que carga lo pesado en chunks aparte). Manda el hero con «Quedada rápida» visible a 360 × 800
 * sin scroll; la demo va al lado en escritorio y debajo en móvil. Después: las garantías con cifras, los
 * cuatro personajes (carrusel con scroll-snap en móvil), los tres pasos, el FAQ con <details> y, abajo y en
 * mono, la nota para desarrolladores. Estilos en ./portada.css (solo tokens).
 */

/** Rondas máximas de la negociación: las de la demo grabada, que salen de MAX_RONDAS (src/config.ts). */
const MAX_RONDAS = demo.max_rondas;
/** Objetivo del PRD (§ objetivos): con los personajes de ejemplo y `scripted`, el plan en menos de 30 s. */
const SEGUNDOS_MAX = 30;

const GARANTIAS = [
  { cifra: '0', titulo: 'planes fuera de tus líneas rojas', detalle: 'Ni del presupuesto ni del horario de nadie: se comprueba antes de proponer.' },
  { cifra: `≤ ${MAX_RONDAS}`, titulo: `rondas, < ${SEGUNDOS_MAX} s`, detalle: 'Hasta el plan final, sin que nadie haga de organizador.' },
  { cifra: '0 €', titulo: 'y 0 cuentas', detalle: 'Funciona en tu ordenador y se vota con un enlace.' },
];

/** Rol y presentación de cada personaje de ejemplo (textos del mockup); nombre y color, de la demo grabada. */
const ROLES: Record<string, { rol: string; texto: string }> = {
  lucia: { rol: 'la entusiasta', texto: 'Quiere hacerlo todo y lo dice con exclamaciones. Cede rápido si hay vermú.' },
  marcos: { rol: 'el del sofá', texto: 'Antes de las 12 no sale de la manta. Si hay que andar, que haya bancos.' },
  ana: { rol: 'la de presupuesto ajustado', texto: 'Lo primero que mira es el precio por persona. Mejor si es gratis.' },
  dani: { rol: 'el aventurero', texto: 'Madruga por gusto y se sabe el horario del Cercanías. Sierra si se puede.' },
};
const PERSONAJES = Object.keys(ROLES).map((id) => ({ ...demo.participantes.find((p) => p.agente_id === id)!, ...ROLES[id]! }));

const PASOS = [
  { titulo: 'Elegís quién se sienta y qué finde', texto: '2 o 3 agentes y uno de los próximos cuatro fines de semana.' },
  {
    titulo: 'Los agentes negocian en la mesa',
    texto: 'Proponen planes de Madrid, se ponen nota de 0 a 10 y ceden según lo tercos que sean. El moderador canta cada ronda.',
  },
  { titulo: 'Cada uno dice «me vale»', texto: 'Con un enlace por persona y sin cuenta. Luego lo copiáis al grupo o lo añadís al calendario.' },
];

const FAQ = [
  { p: '¿Hay que crear una cuenta?', r: 'No. Quedada funciona en tu ordenador. Quien vota lo hace con un enlace que le pasas por WhatsApp.' },
  {
    p: '¿Y si mi agente acepta algo que no quiero?',
    r: 'No puede: tus líneas rojas, tu presupuesto y tu horario se comprueban antes de proponer nada. Si aun así no te vale, dices «No me vale» con un motivo y la mesa se reabre, hasta dos veces.',
  },
  {
    p: '¿Qué pasa si no se ponen de acuerdo?',
    r: `A las ${MAX_RONDAS} rondas se elige el plan que menos disgusta al que más disgusta, y se dice con qué nota mínima.`,
  },
  { p: '¿Ven los demás mis líneas rojas?', r: 'No. En la mesa solo se ven las propuestas, las notas y lo que dice cada agente.' },
];

export default function Home() {
  return (
    <div className="sf-portada">
      <section className="sf-portada__hero" aria-labelledby="portada-titulo">
        <div className="sf-portada__hero-texto">
          <Heading level={1} id="portada-titulo" className="sf-portada__titular">
            {TITULAR}
          </Heading>
          <p className="sf-portada__entradilla">{PROMESA}</p>
          <BotonesPortada />
          <p className="sf-portada__meta">
            «Quedada rápida» sienta a Lucía, Marcos y Dani para el próximo fin de semana. Gratis · sin cuenta · en tu ordenador
          </p>
        </div>
        <DemoPortada />
      </section>

      <section className="sf-portada__modulo" aria-labelledby="garantias-t">
        <Heading level={2} id="garantias-t">
          Lo que la mesa no negocia
        </Heading>
        <ul className="sf-portada__garantias">
          {GARANTIAS.map((g) => (
            <li key={g.titulo} className="sf-portada__garantia">
              <p>
                <strong className="sf-portada__cifra">{g.cifra}</strong> {g.titulo}
              </p>
              <p className="sf-portada__meta">{g.detalle}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="sf-portada__modulo" aria-labelledby="personajes-t">
        <Heading level={2} id="personajes-t">
          Cuatro personajes para empezar
        </Heading>
        <p className="sf-portada__meta">Úsalos tal cual o cópialos y cámbiales el nombre, el presupuesto y las líneas rojas.</p>
        {/* Región con scroll propio en móvil: tabIndex para poder moverla con el teclado. */}
        <ul className="sf-portada__carrusel" tabIndex={0} aria-label="Personajes de ejemplo">
          {PERSONAJES.map((p) => (
            <li key={p.agente_id} className="sf-portada__tarjeta">
              <svg className="sf-portada__franja" aria-hidden="true" focusable="false" viewBox="0 0 100 4" preserveAspectRatio="none">
                <rect width="100" height="4" fill={p.color} />
              </svg>
              <Heading level={3}>{p.nombre}</Heading>
              <p className="sf-portada__meta">{p.rol}</p>
              <p>{p.texto}</p>
            </li>
          ))}
        </ul>
        <p>
          <a href="/agentes/">Ver y editar los agentes</a>
        </p>
      </section>

      <section className="sf-portada__modulo" aria-labelledby="pasos-t">
        <Heading level={2} id="pasos-t">
          Cómo va
        </Heading>
        <ol className="sf-portada__pasos">
          {PASOS.map((p) => (
            <li key={p.titulo} className="sf-portada__tarjeta sf-portada__paso">
              <Heading level={3}>{p.titulo}</Heading>
              <p>{p.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="sf-portada__modulo" aria-labelledby="faq-t">
        <Heading level={2} id="faq-t">
          Preguntas
        </Heading>
        <div className="sf-portada__faq">
          {FAQ.map((f) => (
            <details key={f.p}>
              <summary>{f.p}</summary>
              <p>{f.r}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="sf-portada__dev" id="desarrolladores" aria-labelledby="dev-t">
        <Heading level={2} id="dev-t">
          Para desarrolladores
        </Heading>
        <p>Cada agente es un servidor A2A con su agent card. El código es abierto, con licencia MIT, y arranca con un comando.</p>
        <p>
          <code>pnpm install &amp;&amp; pnpm dev</code>
        </p>
        <p>
          La card de Lucía está en{' '}
          <a href="/agents/lucia/.well-known/agent-card.json">
            <code>/agents/lucia/.well-known/agent-card.json</code>
          </a>
        </p>
      </section>
    </div>
  );
}
