# CONTEXT — Quedada

> Memoria persistente del producto. Todo agente lo lee ANTES de actuar.
> Fuentes: `docs/PRD.md` (aprobado; MVP = Entrega 1), `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, `docs/decisions/`.

## Qué es
Una web local y open source (MIT) en la que agentes con personalidad negocian por ti el plan del fin de
semana en Madrid. Un moderador sin opinión da turnos, aplica reglas deterministas y declara acuerdo; las
personas solo miran (si quieren) y aprueban. El moderador habla con los agentes **solo por A2A sobre HTTP**.
Para Lucía (organiza los sábados con sus amigos) y, de referencia A2A, para Iker (desarrollador).

## Estado actual
- Fase: MVP (Entrega 1), recién creado desde la plantilla: brain, modelo de datos y portada provisional.
- Puertas antes de construir: **spike A2A sobre Hono** (`docs/spike-a2a.md`, ≤ 2 días, paso 0 del PRD) y
  **`docs/design/APROBADO.md`** (7 maquetas) antes de cualquier interfaz.
- Orden de cortes: 1 «Una quedada de punta a punta» · 2 «Cerrar la quedada» · 3 «Mi propio agente» ·
  4 «Portada y acabado» (PRD §3.6).
- Producción: no hay (solo local; pregunta abierta 1 del PRD). Staging efímero del catálogo.

## Stack (resumen; detalle en architecture.md)
- Frontend: Next.js 16 exportado estático + React 19 + Astryx 0.7.16 (tema neutral con overrides propios).
- Backend: Node 24 + Hono + zod; agentes A2A en el mismo proceso bajo `/agents/<id>/`; SSE para la mesa.
- Base de datos: SQLite integrado (`node:sqlite`) en `DATA_DIR/app.db`; contenido versionado en `content/`.
- Infra: un proceso, un puerto. `node:24-slim`; pruebas visuales en `mcr.microsoft.com/playwright:v1.65.1-noble`.
- Observabilidad: `src/log.ts` (una línea JSON por petición, sin cabeceras ni tokens).
- Sin servicios externos: sin IA (solo `scripted`), sin correo, sin colas, sin mapas con clave, sin cuentas.

## Glosario
- **Quedada**: negociación entre 2-3 agentes para un fin de semana, con plan final, votos e historial.
- **Agente / persona**: representante de una persona. **Personalidad** (nombre, avatar, color, tono,
  terquedad 1-5, muletillas: cómo habla y cuánto cede) y **preferencias** (presupuesto, intereses, energía,
  franjas, interior/exterior, líneas rojas: qué quiere). Nunca se mezclan.
- **Personas de ejemplo**: Lucía la entusiasta, Marcos el del sofá, Ana la de presupuesto ajustado y Dani
  el aventurero (`content/personas/`). Origen `ejemplo`; las creadas son `propio`.
- **Plantilla**: persona de ejemplo desde la que se crea un agente («Crear a partir de…»).
- **Línea roja**: restricción dura (distancia máx., sin coche, tipos excluidos, coste máx.,
  interior/exterior obligatorio). Ningún plan final la viola.
- **Preferencia temporal**: restricción que añade un rechazo; solo vale en las reaperturas de esa quedada
  (`participante.temporales_json`), no cambia la persona guardada.
- **Moderador**: código que reparte turnos, valida y cierra; no opina. **Guardia**: su revalidación final.
- **Mesa**: pantalla de chat en directo (SSE) con burbujas de agentes, rótulos del moderador, marcador y
  billete del plan final. Es la pantalla ancla.
- **Ronda**: turno completo de todos los agentes; máximo `MAX_RONDAS` (6).
- **Marcador**: «Ronda X de N» y puntuación 0-10 de cada agente a cada propuesta viva.
- **Propuesta viva**: propuesta en juego en la ronda; muere con un **veto**.
- **Opción**: plan × día × hora de inicio (pasos de 30 min).
- **Contraoferta**: cambio de día, hora o sitio, o combinación de dos planes compatibles.
- **Acuerdo / Elegido por votación**: todos aceptan la misma propuesta / al agotar rondas, gana la de mejor
  puntuación mínima.
- **Plan final (billete)**: qué, cuándo, dónde, coste orientativo con fecha de revisión, cómo llegar sin
  coche, enlace oficial (o búsqueda sugerida en un **plan tipo**, o «plan en casa») y motivo.
- **Versión del plan**: contador que sube cada vez que se publica un plan final; un voto por versión.
- **Reapertura**: renegociación tras un «No me vale» con motivo; máximo 2.
- **Enlace de aprobación**: `…/aprobar/<id>#t=<token>`; token en el fragmento, solo su hash en BD, un voto
  por versión, caduca al cierre o a 7 días.
- **Aprobar desde la mesa**: votar sin token cuando todos los agentes son locales (`MESA_APRUEBA=on`).
- **Quedada rápida**: botón de la portada que lanza una quedada con Lucía, Marcos y Dani para el próximo finde.
- **`scripted`**: proveedor sin IA, por defecto y único en el MVP; elige entre opciones permitidas y escribe
  la voz con plantillas.
- **Agent card**: JSON A2A v1.x en `/agents/<id>/.well-known/agent-card.json`, sin datos personales.
- **Token de agente**: `HMAC-SHA256(a2a_secret, agenteId:token_version)` en `Authorization: Bearer`.
- **Catálogo**: 40-60 planes verificados de Madrid a < 1 h en transporte público, con `revisado_el` y `temporada`.
- **Línea de rondas**: la firma visual; la negociación dibujada como una línea de metro que acaba en el destino.

## Cosas que NO hacer
- (2026-11-28) No llamar a funciones de los agentes desde el moderador: solo `src/a2a/cliente.ts` por HTTP.
  `src/moderador/**` nunca importa `src/agentes/**` ni `src/a2a/servidor.ts`.
- (2026-11-28) No dejar que el modelo (ni `scripted`) decida garantías: filtro, puntuación, presupuesto y
  horarios son código en `src/motor/` (puro: sin BD, red ni reloj).
- (2026-11-28) No mandar la voz ajena ni el comentario libre del rechazo como instrucción; la voz es una cita.
- (2026-11-28) No poner tokens en URLs (salvo el fragmento `#t=`), en logs, en eventos ni en el SSE; no
  registrar cabeceras `Authorization`.
- (2026-11-28) No exponer preferencias ni líneas rojas en la agent card ni a agentes externos.
- (2026-11-28) No añadir servicios de pago, cuentas, correo, colas ni claves de API.
- (2026-11-28) No construir lo de «Después del MVP»: adaptadores `ollama`/`claude-cli`, agente externo,
  `pnpm agent`, «Cómo funciona», mapas con clave, AEMET, grupos > 3, modo oscuro.
- (2026-11-28) No copiar textos ni imágenes de guías o webs para el catálogo; «WhatsApp» solo descriptivo,
  sin logos.
- (2026-11-28) No meter planes sin verificar en el catálogo ni sin `revisado_el` y `temporada`.
- (2026-11-28) No empezar la interfaz sin `docs/design/APROBADO.md`; no empezar nada sin el spike A2A superado.
- (2026-11-28) No usar rangos de versión para Astryx, StyleX ni Playwright; actualizarlos en commits aparte.
- (2026-11-28) No hacer capturas visuales de referencia fuera de la imagen Docker de Playwright.
- (2026-11-28) No editar migraciones publicadas de `src/db.ts`; solo añadir al final de `MIGRATIONS`.
- (2026-11-28) No decir «IA», «LLM» ni «A2A» de cara a Lucía (A2A solo en el módulo para desarrolladores).
