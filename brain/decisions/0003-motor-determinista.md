# 0003 — Motor determinista, `scripted` y guardia del moderador

## Contexto
La visión: «lo duro va en código, no en el modelo». F2 exige que ningún plan final viole líneas rojas,
presupuesto u horario, que la misma semilla dé la misma transcripción y que la terquedad se note. F5 exige que
un texto inyectado en la voz no cambie el resultado.

## Decisión
- `src/motor/` es puro: filtro, puntuación 0-10, `umbral(r, t) = max(3, 9 − (r−1)(6−t)/2)`, combinación,
  votación por mejor puntuación mínima, factibilidad y traducción de motivos de rechazo. El único azar es
  `mulberry32(semilla)`.
- El proveedor (`scripted` en el MVP) solo elige entre opciones ya permitidas por el código y escribe la voz
  con plantillas de `content/voces/scripted.json`.
- El moderador decide solo con la parte estructurada validada con zod. Antes de publicar el plan final,
  `moderador/guardia.ts` revalida con `filtro.ts` y la persona congelada (`persona_json`) + temporales de
  cada participante; lo que falla se descarta.
- `LLM_PROVIDER` distinto de `scripted` → aviso en el log y `scripted`.

## Alternativas descartadas
- Confiar en que cada agente filtre lo suyo: un agente con fallo o inyección podría aceptar un plan inválido.
- Puntuación por modelo: no reproducible ni testeable por propiedades.

## Consecuencias
- Tests de propiedades sobre 200 semillas: terminación, líneas rojas, terquedad, determinismo, inyección.
- La guardia usa datos de participantes locales; con agentes externos (post-MVP) solo podrá validar a los
  locales y el resto dependerá de los vetos que declare el agente externo.
