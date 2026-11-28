# 0004 — Enlaces de aprobación con token en el fragmento y aprobación desde la mesa

## Contexto
F4 define el mecanismo: token opaco ≥ 128 bits por participante y quedada, solo su hash en BD, en el fragmento
`#t=`, enviado por `Authorization`, un voto por versión del plan, caduca al cierre o a los 7 días, nunca en
logs. La propuesta 3 añade aprobar desde la mesa si todos los agentes son locales.

## Decisión
- `POST /api/quedadas/:id/enlaces` genera 32 bytes aleatorios por participante, guarda SHA-256 y devuelve los
  enlaces una sola vez; volver a llamarlo los invalida. Los tokens nunca van a `evento` ni al SSE.
- `/aprobar/<id>` lee el fragmento, lo borra con `history.replaceState` y llama a `/api/aprobar/:id` con
  `Authorization: Bearer`. Comparación en tiempo constante; PK `(quedada, agente, version_plan)` en `voto`.
- `POST /api/quedadas/:id/votos` (sin token) solo si todos son locales y `MESA_APRUEBA` ≠ `off`.
- El logger registra el patrón de ruta, nunca cabeceras ni cuerpos de `/api/aprobar`.

## Alternativas descartadas
- Token en la ruta o en la query: queda en logs y en historiales de proxies.
- Cuentas o login por correo: la historia 5 pide «sin registrarme».

## Consecuencias
- Cualquiera con acceso a la instalación local puede generar enlaces y votar desde la mesa: aceptable en local;
  para una demo pública (pregunta 1 del PRD) se pone `MESA_APRUEBA=off` y habría que proteger `/enlaces`.
- Test de propiedad: ningún token aparece en logs.
