'use client';

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { AgenteEntrada } from '../../../lib/agente';
import '../agentes.css';

// Patrón de src/app/nueva/NuevaIsla.tsx (perf-budget.json): la ruta solo carga el estado de la isla y los
// esqueletos. Heading, Text y el avatar van con React.lazy; el formulario (FormAgente con sus etiquetas y su
// CSS) solo se descarga al llegar al paso 2; el cliente de la API y el esquema (lib/agente.ts) con import(),
// como en src/app/BotonesPortada.tsx.
const Heading = lazy(() => import('@astryxdesign/core/Heading').then((m) => ({ default: m.Heading })));
const Text = lazy(() => import('@astryxdesign/core/Text').then((m) => ({ default: m.Text })));
const AvatarPersona = lazy(() => import('../../../ui/Hilo').then((m) => ({ default: m.AvatarPersona })));
const cargarFormulario = () => import('../../../ui/FormAgente');
const FormAgente = lazy(() => cargarFormulario().then((m) => ({ default: m.FormAgente })));
const api = () => import('../../../lib/api');
const esquema = () => import('../../../lib/agente');

/**
 * Isla de «Crear agente» (docs/design/screens.yaml de main, revisión 28b2787b0f6201b67f62390efc844413524a3540,
 * /agentes/nuevo/; sin mockup en docs/design/mockups; brain/design-brief.md, «Crear agente»: el test por pasos
 * de Timeleft, un paso por pantalla, tarjetas enteras pulsables y un solo CTA).
 *   - Paso 1: grupo de radios nativo con las 4 plantillas y «En blanco» (flechas cambian de tarjeta; Enter o
 *     «Continuar» siguen). Mientras llegan las plantillas, 5 tarjetas esqueleto.
 *   - Paso 2: FormAgente en modo plantilla (nombre, presupuesto y líneas rojas precargados; el resto en «Más
 *     ajustes») o completo si es «En blanco». «Atrás» vuelve al paso 1 sin perder lo escrito (un borrador por
 *     tarjeta). Al guardar, a /agentes/.
 * Guías de Modern Web Guidance: `forms` (radios para 2-5 opciones; formulario por pasos con el foco en el
 * título del paso nuevo y sin perder datos al volver) y `card`.
 */

const BLANCO = 'blanco';

interface Opcion {
  id: string;
  avatar: string | null;
  titulo: string;
  detalle: string;
  entrada: AgenteEntrada;
}

type Carga = { tipo: 'cargando' } | { tipo: 'error' } | { tipo: 'lista'; opciones: Opcion[] };

export function NuevoAgenteIsla() {
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' });
  const [tiposPlan, setTiposPlan] = useState<string[]>([]);
  const [elegida, setElegida] = useState<string | null>(null);
  const [paso, setPaso] = useState<1 | 2>(1);
  const [borradores, setBorradores] = useState<Record<string, AgenteEntrada>>({});
  const titulo = useRef<HTMLHeadingElement>(null);
  const continuar = useRef<HTMLButtonElement>(null);

  const cargar = useCallback(() => {
    setCarga({ tipo: 'cargando' });
    Promise.all([api().then((m) => m.listarPlantillas()), esquema()])
      .then(([plantillas, e]) => {
        const opciones: Opcion[] = plantillas.map((p) => ({
          id: p.id,
          avatar: p.personalidad.avatar,
          titulo: `${p.personalidad.nombre} ${e.TEXTO_TONO[p.personalidad.tono].toLowerCase()}`,
          detalle: e.resumenPreferencias(p.preferencias),
          entrada: structuredClone({ plantilla: p.id, personalidad: p.personalidad, preferencias: p.preferencias }),
        }));
        opciones.push({ id: BLANCO, avatar: null, titulo: 'En blanco', detalle: 'Todo desde cero: personalidad y preferencias.', entrada: e.agenteEnBlanco() });
        setCarga({ tipo: 'lista', opciones });
        setElegida((x) => x ?? opciones[0]!.id);
        // Con el paso 1 ya pintado se trae el formulario del paso 2 (fuera de la carga de la ruta), para que al
        // pulsar «Continuar» el foco y el Tab encuentren los campos sin esperar al chunk.
        void cargarFormulario().catch(() => {});
      })
      .catch(() => setCarga({ tipo: 'error' }));
    // El catálogo solo hace falta para «Sin un tipo de plan»: si falla, ese tipo se queda sin opciones.
    api()
      .then((m) => m.leerCatalogoLineasRojas())
      .then((c) => setTiposPlan(c.tipos_plan))
      .catch(() => setTiposPlan([]));
  }, []);
  useEffect(cargar, [cargar]);

  // Al cambiar de paso, el foco va al título del paso 2 (o a «Continuar» al volver al 1).
  const primerRender = useRef(true);
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false;
      return;
    }
    if (paso === 2) titulo.current?.focus();
    else continuar.current?.focus();
  }, [paso]);

  const opciones = carga.tipo === 'lista' ? carga.opciones : [];
  const opcion = opciones.find((o) => o.id === elegida) ?? null;
  const valor = opcion ? (borradores[opcion.id] ?? opcion.entrada) : null;

  function siguiente(e?: FormEvent) {
    e?.preventDefault();
    if (opcion) setPaso(2);
  }
  // Enter sobre un radio sigue (no todos los navegadores envían el formulario desde un radio).
  const enter = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).matches('input[type="radio"]')) {
      e.preventDefault();
      siguiente();
    }
  };

  async function guardar(v: AgenteEntrada) {
    const r = await (await api()).crearAgente(v);
    if (!r.ok) return r.errores;
    location.assign('/agentes/');
    return null;
  }

  return (
    <Suspense>
      <section className="sf-pagina sf-crear" aria-labelledby="crear-t">
        <Heading level={1} id="crear-t">
          Crear agente
        </Heading>

        {paso === 1 || !opcion || !valor ? (
          <form className="sf-crear__paso" onSubmit={siguiente} onKeyDown={enter} aria-labelledby="crear-p1">
            <p id="crear-p1" className="sf-crear__progreso">
              Paso 1 de 2: elige de quién partes
            </p>
            <Text as="p">Copia a uno de estos y cambia lo que quieras, o empieza en blanco.</Text>
            {carga.tipo === 'error' ? (
              <div className="sf-aviso" role="alert">
                <Text as="p">No hemos podido cargar las plantillas.</Text>
                <button type="button" className="sf-boton" onClick={cargar}>
                  Reintentar
                </button>
              </div>
            ) : null}
            <fieldset className="sf-plantillas" aria-busy={carga.tipo === 'cargando'}>
              <legend className="sf-oculto">Plantilla</legend>
              <ul className="sf-plantillas__rejilla">
                {carga.tipo === 'cargando'
                  ? [0, 1, 2, 3, 4].map((i) => (
                      <li key={i} className="sf-plantilla sf-plantilla--esqueleto" aria-hidden="true">
                        <span className="sf-esqueleto sf-esqueleto--avatar" />
                        <span className="sf-esqueleto sf-esqueleto--linea" />
                      </li>
                    ))
                  : null}
                {opciones.map((o) => (
                  <li key={o.id}>
                    <label className="sf-plantilla">
                      <input type="radio" name="plantilla" value={o.id} checked={elegida === o.id} onChange={() => setElegida(o.id)} />
                      {o.avatar ? (
                        <Suspense fallback={<span className="sf-esqueleto sf-esqueleto--avatar" aria-hidden="true" />}>
                          <AvatarPersona avatar={o.avatar} />
                        </Suspense>
                      ) : (
                        <span className="sf-plantilla__blanco" aria-hidden="true" />
                      )}
                      <span className="sf-plantilla__texto">
                        <Text weight="bold">{o.titulo}</Text>
                        <span className="sf-plantilla__resumen">{o.detalle}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <div className="sf-crear__acciones">
              <button ref={continuar} type="submit" className="sf-boton sf-boton--primario" aria-disabled={!opcion}>
                Continuar
              </button>
            </div>
          </form>
        ) : (
          <div className="sf-crear__paso">
            <h2 ref={titulo} tabIndex={-1} className="sf-crear__progreso">
              {`Paso 2 de 2: ${opcion.id === BLANCO ? 'cuéntanos cómo es' : `tu versión de ${opcion.titulo}`}`}
            </h2>
            {opcion.id !== BLANCO ? <Text as="p">Cambia el nombre, el presupuesto y sus líneas rojas. Lo demás está en «Más ajustes».</Text> : null}
            <Suspense fallback={<span className="sf-esqueleto sf-esqueleto--linea" aria-busy="true" />}>
              <FormAgente
                modo={opcion.id === BLANCO ? 'completo' : 'plantilla'}
                valor={valor}
                onCambio={(v) => setBorradores((b) => ({ ...b, [opcion.id]: v }))}
                onGuardar={guardar}
                tiposPlan={tiposPlan}
                acciones={
                  <button type="button" className="sf-boton sf-boton--terciario" onClick={() => setPaso(1)}>
                    Atrás
                  </button>
                }
              />
            </Suspense>
          </div>
        )}
      </section>
    </Suspense>
  );
}
