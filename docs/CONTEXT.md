# Contexto — Quedada (borrador del brain)

## Qué es
Una web local y open source (MIT) en la que agentes con personalidad negocian por ti el plan del fin de
semana en Madrid. Un moderador sin opinión da turnos, aplica reglas deterministas y declara acuerdo; las
personas solo miran (si quieren) y aprueban. El moderador habla con los agentes solo por A2A sobre HTTP.

## Para quién
- **Lucía** (avatar principal): organiza los sábados con Marcos y Dani; no programa; quiere un plan concreto
  sin media hora de chat, aprobado con un toque y listo para pegar en WhatsApp.
- **Iker** (secundario): desarrollador que busca un ejemplo legible de A2A con tests de propiedades.

## Glosario
- **Quedada**: una negociación entre 2-3 agentes para un fin de semana, con su plan final, votos e historial.
- **Agente / persona**: representante de una persona. Tiene **personalidad** (nombre, avatar, color, tono,
  terquedad 1-5, muletillas: cómo habla y cuánto cede) y **preferencias** (presupuesto, intereses, energía,
  franjas, interior/exterior, líneas rojas: qué quiere). Nunca se mezclan.
- **Personas de ejemplo**: Lucía la entusiasta, Marcos el del sofá, Ana la de presupuesto ajustado y Dani el
  aventurero (`content/personas/`).
- **Línea roja**: restricción dura (distancia máx., sin coche, tipos excluidos, coste máx., interior/exterior
  obligatorio). Ningún plan final la viola.
- **Preferencia temporal**: restricción que añade un rechazo; solo vale en las reaperturas de esa quedada.
- **Moderador**: código que reparte turnos, valida y cierra; no opina.
- **Mesa**: pantalla de chat en directo (SSE) con burbujas de agentes y del moderador, marcador y plan final.
- **Marcador**: «Ronda X de N» y puntuación de cada agente a cada propuesta viva.
- **Propuesta viva**: propuesta en juego en la ronda; muere con un veto.
- **Contraoferta**: cambio de día, hora o sitio, o combinación de dos planes compatibles.
- **Acuerdo / Elegido por votación**: todos aceptan la misma propuesta / al agotar rondas, gana la de mejor
  puntuación mínima.
- **Plan final**: qué, cuándo, dónde, coste orientativo con fecha de revisión, cómo llegar sin coche, enlace
  oficial (o sugerencia de búsqueda en un **plan tipo**, o «plan en casa») y motivo.
- **Reapertura**: renegociación tras un «No me vale» con motivo; máximo 2.
- **Enlace de aprobación**: `…/aprobar/<id>#t=<token>`; un voto por versión del plan; caduca al cierre o a 7 días.
- **Quedada rápida**: botón de la portada que lanza una quedada con 3 personas de ejemplo para el próximo finde.
- **`scripted`**: proveedor sin IA, por defecto y único en el MVP; elige entre opciones permitidas y escribe
  la voz con plantillas.
- **Agent card**: JSON A2A v1.x del agente en `/agents/<id>/.well-known/agent-card.json`, sin datos personales.
- **Catálogo**: 40-60 planes verificados de Madrid a < 1 h en transporte público, con `revisado_el` y `temporada`.

## Stack
`node-hono-next`: Node 24 + Hono + SQLite (`node:sqlite`) + Next.js 16 exportado estático + React 19 +
Astryx 0.7.16 + StyleX 0.19.2; `@a2a-js/sdk` v1.x (versión fijada tras el spike); vitest, Playwright 1.65.1
(visuales en su imagen Docker). Un proceso, un puerto. Ver `docs/ARCHITECTURE.md` y `docs/decisions/`.

## Qué NO hacer
- No llamar a funciones de los agentes desde el moderador: solo `a2a/cliente.ts` por HTTP.
- No dejar que el modelo (ni `scripted`) decida garantías: filtro, puntuación, presupuesto y horarios son código.
- No mandar la voz ajena ni el comentario libre como instrucción; la voz es una cita.
- No poner tokens en URLs (salvo el fragmento `#t=`), en logs, en eventos ni en el SSE; no registrar cabeceras.
- No exponer preferencias ni líneas rojas en la agent card ni a agentes externos.
- No añadir servicios de pago, cuentas, correo, colas ni claves de API.
- No construir lo de «Después del MVP»: adaptadores `ollama`/`claude-cli`, agente externo, `pnpm agent`,
  «Cómo funciona», mapas con clave, AEMET, grupos > 3.
- No copiar textos ni imágenes de guías o webs para el catálogo; «WhatsApp» solo descriptivo, sin logos.
- No meter planes sin verificar en el catálogo ni sin `revisado_el` y `temporada`.
- No empezar la interfaz sin `docs/design/APROBADO.md`; no empezar nada sin el spike A2A superado.
- No usar rangos de versión para Astryx, StyleX ni Playwright; actualizarlos en commits aparte.
- No hacer capturas visuales de referencia fuera de la imagen Docker de Playwright.
