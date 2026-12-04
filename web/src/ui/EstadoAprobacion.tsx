'use client';

// Composición de la mesa: la pide src/app/mesa/MesaIsla.tsx con import() cuando llega el plan final, así que
// viaja al cliente en su propio chunk (con aprobacion.css y FormMotivos).
import { useCallback, useState } from 'react';
import './aprobacion.css';
import type { DecisionVoto, ResultadoVotar } from '../lib/api';
import { MAX_REAPERTURAS, TEXTO_LIMITE, textoTemporal, type Temporal } from '../lib/aprobacion';
import { FormMotivos } from './FormMotivos';
import { AvatarPersona } from './Hilo';

/**
 * Aprobación por agente en la mesa (brain/design-brief.md, «Estructura de pantallas»: el billete con la
 * aprobación por agente; docs/design/mockups/mesa-id.html, `.aprobacion`). Una tarjeta por agente con avatar,
 * nombre y su estado en texto con icono («Ha aprobado», «Ha rechazado», «Falta su voto»: nunca solo color) y
 * las temporales visibles que dejó un «no me vale» («Hoy: máx. 14 €»). Las preferencias de los agentes no
 * aparecen nunca. Con voto en la mesa, el que falta lleva «Me vale» y «No me vale» (que despliega los motivos).
 * Por aquí no pasa ningún token: solo quién y qué ha votado.
 */

export interface ParticipanteAprobacion {
  agente_id: string;
  nombre: string;
  avatar: string;
  orden: number;
  temporales: readonly Temporal[];
}

type Votos = Readonly<Record<string, DecisionVoto>>;

/** «A», «A y B», «A, B y C». */
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

/** «Han aprobado Lucía y Dani · Falta Marcos». */
export function resumenVotos(participantes: readonly ParticipanteAprobacion[], votos: Votos): string {
  const orden = [...participantes].sort((a, b) => a.orden - b.orden);
  const de = (pred: (p: ParticipanteAprobacion) => boolean) => orden.filter(pred).map((p) => p.nombre);
  const si = de((p) => votos[p.agente_id] === 'si');
  const no = de((p) => votos[p.agente_id] === 'no');
  const falta = de((p) => votos[p.agente_id] === undefined);
  const partes: string[] = [];
  if (si.length) partes.push(`${si.length === 1 ? 'Ha aprobado' : 'Han aprobado'} ${lista(si)}`);
  if (no.length) partes.push(`${no.length === 1 ? 'Ha rechazado' : 'Han rechazado'} ${lista(no)}`);
  if (falta.length) partes.push(`${falta.length === 1 ? 'Falta' : 'Faltan'} ${lista(falta)}`);
  return partes.join(' · ');
}

const ERROR_RED = 'No hemos podido enviar el voto. Prueba otra vez.';

/** Texto que ve la mesa tras votar (null si fue bien: el cambio llega por SSE). */
export function mensajeVoto(r: ResultadoVotar | Error): string | null {
  if (r instanceof Error) return ERROR_RED;
  switch (r.tipo) {
    case 'ok':
      return null;
    case 'ya_voto':
      return 'Ya ha votado esta versión del plan.';
    case 'sin_reaperturas':
      return TEXTO_LIMITE;
    case 'no_vale':
      return 'Ya no se puede votar este plan: la mesa ha cambiado.';
    default:
      return r.errores.map((e) => e.motivo).join(' ') || ERROR_RED;
  }
}

const ESTADO: Record<DecisionVoto | 'falta', { texto: string; icono: string }> = {
  si: { texto: 'Ha aprobado', icono: 'M5 12.5 L10 17 L19 7' },
  no: { texto: 'Ha rechazado', icono: 'M6 6 L18 18 M18 6 L6 18' },
  falta: { texto: 'Falta su voto', icono: 'M12 7 V12 L15 14 M21 12 A9 9 0 1 1 3 12 A9 9 0 0 1 21 12' },
};

export interface VistaEstadoAprobacionProps {
  participantes: readonly ParticipanteAprobacion[];
  votos: Votos;
  reaperturas: number;
  puedeVotarEnMesa: boolean;
  /** Agente con los motivos desplegados. */
  abierto: string | null;
  /** Agente con el voto en vuelo. */
  enVuelo: string | null;
  errores: Readonly<Record<string, string>>;
  onVotar: (agente_id: string, decision: DecisionVoto, motivos?: string[]) => void;
  onAlternar: (agente_id: string) => void;
  /** Prefijo de los ids (por si hubiera dos en la página). */
  id?: string;
}

/** Vista sin estado: el envoltorio `EstadoAprobacion` le pasa qué está abierto, en vuelo o con error. */
export function VistaEstadoAprobacion({
  participantes,
  votos,
  reaperturas,
  puedeVotarEnMesa,
  abierto,
  enVuelo,
  errores,
  onVotar,
  onAlternar,
  id = 'aprobacion',
}: VistaEstadoAprobacionProps) {
  const orden = [...participantes].sort((a, b) => a.orden - b.orden);
  const limite = reaperturas >= MAX_REAPERTURAS;
  const idLimite = `${id}-limite`;
  return (
    <section className="sf-aprobacion" aria-labelledby={`${id}-t`}>
      <h2 className="sf-aprobacion__titulo" id={`${id}-t`}>
        ¿Os vale?
      </h2>
      <p className="sf-aprobacion__resumen" role="status" aria-live="polite">
        {resumenVotos(orden, votos)}
      </p>
      <ul className="sf-aprobacion__votos">
        {orden.map((p) => {
          const voto = votos[p.agente_id];
          const estado = ESTADO[voto ?? 'falta'];
          const votar = puedeVotarEnMesa && voto === undefined;
          const ocupado = enVuelo === p.agente_id;
          const temporales = [...new Set(p.temporales.map(textoTemporal))];
          const idForm = `${id}-motivos-${p.agente_id}`;
          return (
            <li className="sf-aprobacion__voto" key={p.agente_id} aria-busy={ocupado || undefined}>
              <AvatarPersona avatar={p.avatar} pequeno />
              <span className="sf-aprobacion__nombre">{p.nombre}</span>
              <span className={`sf-aprobacion__estado sf-aprobacion__estado--${voto ?? 'falta'}`}>
                <svg className="sf-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d={estado.icono} />
                </svg>
                {estado.texto}
              </span>
              {temporales.length ? (
                <ul className="sf-aprobacion__temporales" aria-label={`Lo que pide hoy ${p.nombre}`}>
                  {temporales.map((t) => (
                    <li className="sf-aprobacion__temporal" key={t}>
                      {t}
                    </li>
                  ))}
                </ul>
              ) : null}
              {votar ? (
                <div className="sf-aprobacion__voto-acciones">
                  <div className="sf-aprobacion__acciones">
                    <button type="button" className="sf-boton sf-boton--primario" disabled={ocupado} onClick={() => onVotar(p.agente_id, 'si')}>
                      Me vale
                    </button>
                    <button
                      type="button"
                      className="sf-boton"
                      aria-expanded={abierto === p.agente_id}
                      aria-controls={idForm}
                      aria-describedby={limite ? idLimite : undefined}
                      disabled={limite || ocupado}
                      onClick={() => onAlternar(p.agente_id)}
                    >
                      No me vale
                    </button>
                  </div>
                  {errores[p.agente_id] ? (
                    <p className="sf-aprobacion__alerta" role="alert">
                      {errores[p.agente_id]}
                    </p>
                  ) : null}
                  <FormMotivos
                    id={idForm}
                    hidden={abierto !== p.agente_id || limite}
                    enviando={ocupado}
                    leyenda={`¿Por qué no le vale a ${p.nombre}?`}
                    textoEnviar="No me vale"
                    conComentario={false}
                    onEnviar={(motivos) => onVotar(p.agente_id, 'no', motivos)}
                  />
                </div>
              ) : errores[p.agente_id] ? (
                <p className="sf-aprobacion__alerta" role="alert">
                  {errores[p.agente_id]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {limite && puedeVotarEnMesa ? (
        <p className="sf-aprobacion__meta" id={idLimite}>
          {TEXTO_LIMITE}
        </p>
      ) : null}
      <p className="sf-aprobacion__meta">
        {`Reaperturas: ${reaperturas} de ${MAX_REAPERTURAS}`}
      </p>
      <p className="sf-aprobacion__cita">Cada agente vota con lo que decida su dueño.</p>
    </section>
  );
}

export interface EstadoAprobacionProps {
  participantes: readonly ParticipanteAprobacion[];
  votos: Votos;
  reaperturas: number;
  puedeVotarEnMesa: boolean;
  /** Vota por un agente. El resultado no se pinta a mano: llega por SSE; aquí solo se muestran los errores. */
  onVotar: (agente_id: string, decision: DecisionVoto, motivos?: string[]) => Promise<ResultadoVotar>;
}

export function EstadoAprobacion({ onVotar, ...props }: EstadoAprobacionProps) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const [enVuelo, setEnVuelo] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});

  const votar = useCallback(
    (agente: string, decision: DecisionVoto, motivos?: string[]) => {
      if (enVuelo) return;
      setEnVuelo(agente);
      setErrores(({ [agente]: _, ...resto }) => resto);
      onVotar(agente, decision, motivos)
        .then(
          (r) => mensajeVoto(r),
          (e: unknown) => mensajeVoto(e instanceof Error ? e : new Error(String(e))),
        )
        .then((msg) => {
          setEnVuelo(null);
          if (msg) setErrores((x) => ({ ...x, [agente]: msg }));
          else setAbierto((a) => (a === agente ? null : a));
        });
    },
    [enVuelo, onVotar],
  );

  return (
    <VistaEstadoAprobacion
      {...props}
      abierto={abierto}
      enVuelo={enVuelo}
      errores={errores}
      onVotar={votar}
      onAlternar={(agente) => setAbierto((a) => (a === agente ? null : agente))}
    />
  );
}
