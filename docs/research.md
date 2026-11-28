# Investigación: Quedada (agentes A2A que negocian el plan de fin de semana)

> Alcance: contrastar la visión de `docs/vision.md` (decisiones tomadas, no se cuestionan) con el mercado.
> Limitación honesta: la búsqueda devolvió sobre todo fichas de tienda y comparadores comerciales; las cifras de precios/valoraciones están marcadas cuando no se han podido verificar en la web oficial.

## 1. Productos existentes

| Producto | Qué hace / para quién | Precio | Punto fuerte | Crítica de usuarios |
|---|---|---|---|---|
| **Howbout** ([App Store](https://apps.apple.com/us/app/id1477248221?l=en-us)) | Calendario social: ver disponibilidad de amigos, proponer planes, chat por evento. Amigos, parejas, familia. | Gratis con compras in-app (Howbout+; precios no publicados de forma fiable) | Disponibilidad real y gran base de usuarios (cifras de la propia ficha, no verificadas) | Notificaciones abrumadoras en grupos ([reseña App Store](https://apps.apple.com/us/app/id1477248221?l=en-us)); Trustpilot 4,1 con solo 8 reseñas ([Trustpilot](https://www.trustpilot.com/review/howbout.app)) |
| **Doodle** ([comparativa](https://cal.com/blog/doodle-alternatives)) | Encuestas de disponibilidad y reservas; sobre todo trabajo. | Gratis limitado; de pago desde ~14,95 $/usuario/mes (no verificado en web oficial) | Marca conocida, integración con calendarios | Gratis recortado y caro para un grupo de amigos |
| **When2meet / Rallly** ([Koalendar](https://koalendar.com/blog/when2meet-vs-doodle), [Toolradar](https://toolradar.com/compare/doodates-vs-rallly)) | Cuadrícula de horas libres (When2meet); encuestas open source (Rallly). | When2meet gratis con anuncios; Rallly gratis, Pro ~4,67–6 $/mes (fuentes discrepan) | Cero fricción, sin registro; Rallly es open source | Solo resuelven CUÁNDO, no QUÉ; When2meet con diseño anticuado; Rallly borra encuestas inactivas a 30 días (plan gratis) |
| **Partiful** ([ayuda](https://help.partiful.com/hc/en-us/articles/27354376389403-Does-Partiful-cost-money), [Sacra](https://sacra.com/chat/h/5873224b-f6ea-46dd-a60d-9c575af80545/)) | Invitaciones y RSVP para fiestas/quedadas; público joven. | Gratis; ingresos por extras (pedidos de comida) y tickets (comisión no publicada) | Diseño divertido, viral, cero fricción | Pensado para anfitrión que ya tiene plan; no ayuda a decidir qué hacer |
| **Planazo / PlanApp** ([Planazo](https://apps.apple.com/py/app/planazo/id6758463450), [PlanApp](https://apps.apple.com/us/app/planapp-be-a-planner/id6670286366)) | Apps hispanas de planes en grupo: opciones votables, chat, gastos. | Gratis con compras in-app | Votación de varias opciones en un sitio | Fichas casi sin reseñas (adopción dudosa); los humanos siguen negociando por chat |
| **WhatsApp Eventos y encuestas** ([Xataka](https://www.xataka.com/aplicaciones/organizar-quedada-amigos-whatsapp-puede-ser-infierno-eventos-llegan-para-solucionarlo/amp)) | Es el sustituto real: ya está en el grupo. | Gratis | Sin instalar nada, todos lo tienen | Quien no vota, quien vota dos veces, hilo enterrado; no propone ni negocia |
| **Wanderlog** ([App Store](https://apps.apple.com/app/id1476732439)) | Itinerarios colaborativos de viaje (referencia de UX de plan colaborativo). | Gratis; Pro ~17 $/mes (varía por región) | Mapa + itinerario compartido en tiempo real | Pago para exportar/offline; "muy manual" ([Product Hunt](https://www.producthunt.com/products/wanderlog/reviews)) |

Investigación académica cercana: negociación multiagente para agendas (CMU, SRI PTIME) y bancos de pruebas recientes con agendas privadas y fuga de privacidad ([CalBench/MASBench vía búsqueda](https://arxiv.org/pdf/2610.04672)). No se encontró un proyecto open source maduro de "agentes con personalidad negociando un plan de ocio por A2A": nicho libre, pero también señal de que no hay demanda probada.

## 2. Funcionalidades

**Las tienen todos (must-have):**
- Crear un plan/quedada y compartirlo por enlace sin fricción (sin registro obligatorio o casi).
- Que cada participante exprese disponibilidad o voto.
- Ver el estado del grupo (quién ha respondido / qué opción gana).
- Confirmación final y recordatorio; exportar a calendario (.ics) o compartir en el chat.
- Móvil primero.

**Solo algunos:** chat integrado, reparto de gastos (Planazo, Wanderlog), sincronizar calendario (Howbout, Doodle), diseño de invitación vistoso (Partiful), mapas (Wanderlog), sugerencias de actividades.

Nadie ofrece: **catálogo local con puntuación de gustos/presupuesto/líneas rojas**, ni negociación automática entre representantes con personalidad.

## 3. Diferenciación realista para un MVP de una persona

1. **Resuelve el QUÉ, no solo el CUÁNDO.** Todos los comparables dan encuestas de fechas; Quedada propone planes concretos de Madrid que ya cumplen líneas rojas, presupuesto y horario.
2. **Personajes + transcripción como entretenimiento.** El valor lúdico (voz con muletillas, discusiones) hace que la demo funcione sin IA; es lo que se comparte en el grupo. Mantener `scripted` gracioso es la apuesta principal.
3. **Ejemplo de referencia A2A legible y ejecutable.** Para desarrolladores: moderador que solo habla A2A, agente externo con un comando, tests de propiedades. Nicho casi vacío y consistente con open source MIT.
4. (Secundaria) Garantía determinista: "ningún plan final viola una línea roja", comprobable por tests; ataca la desconfianza en agentes que dicen sí a todo.

## 4. Riesgos

**Adopción**
- El sustituto es "WhatsApp + 30 min de chat": hay que ganar en menos esfuerzo que escribir tres mensajes. Configurar preferencias de cada amigo puede ser más trabajo que decidir. Mitigar: 4 personas listas, formulario corto, enlace de invitado.
- Los amigos tienen que usar la app (o pasar su agente): efecto red nulo al inicio. El MVP funciona con un solo usuario manejando 2-3 personas, que es la parte que más valida la idea.
- Nicho dev: A2A es joven; poca gente tiene agentes remotos que conectar.

**Técnicos**
- SDK JS de A2A: la v1.0 se menciona estable (guía de la [AAIF](https://aaif.io/blog/a2a-v1-0-a-builder-s-guide-part-1-discovery-tasks-and-clients), fecha GA 22-jul-2026 sin confirmar en otra fuente; el paquete `@a2a-js/sdk` aparece en [1.1.0](https://socket.dev/npm/package/@a2a-js/sdk/overview/1.1.0)). Adaptadores oficiales de servidor son para **Express** (`jsonRpcHandler`, `restHandler`); el stack es **Hono**. Hay que montar el handler del SDK sobre Hono (adaptar req/res) o implementar el binding HTTP/JSON-RPC mínimo; validar pronto en un spike. v1.0 usa `supportedInterfaces` en la agent card en lugar de `url` (cambio respecto a v0.3) y la ruta `/.well-known/agent-card.json` (antes `agent.json`).
- Ruta de la card "bajo su ruta" (`/agents/<id>/.well-known/agent-card.json`): comprobar que el cliente del SDK resuelve la card desde una base URL con prefijo.
- `claude -p` y Ollama: latencia, JSON roto; ya cubierto con caída a scripted y timeouts. `claude -p` desde el servidor depende de que el CLI esté instalado y logueado en la máquina de quien ejecuta.
- Negociación que no converge o es trivial: puntuaciones deterministas y umbral decreciente por terquedad; probar con escenarios "líneas rojas incompatibles".
- Inyección de prompt entre agentes: ya decidido (solo campos estructurados; voz ajena como cita). Añadir límite de tamaño y validación Zod en la frontera A2A.
- SSE y SQLite en un solo proceso: sin problema para el MVP; cuidado con reconexión SSE (Last-Event-ID) en móvil.

**Legales**
- Datos personales (preferencias, horarios) y tokens: no ir en URLs ni logs; RGPD aplica si se aloja para terceros; en local es mínimo. Un agente externo nunca recibe preferencias crudas.
- Catálogo: datos factuales (nombre, precio orientativo, enlace) son seguros; no copiar descripciones ni imágenes de webs ni de guías (Time Out, ESMadrid). Precios y horarios cambian: etiquetar "orientativo" y fecha de última revisión.
- Marcas: usar "WhatsApp" solo descriptivamente (texto para copiar), sin logos. Las personalidades son ficticias; evitar personajes con marca.
- Licencia MIT: revisar licencias de dependencias y del design system Astryx.

**Pagos:** ninguno en MVP (sin servicios de pago). Riesgo de catálogo: enlaces de afiliados descartados.

## 5. Servicios externos

| Necesidad | Opción gratuita | Opción de pago |
|---|---|---|
| Modelo de IA | `scripted` (por defecto), Ollama local, `claude-cli` con la suscripción de quien ejecuta | APIs Anthropic/OpenAI (deshabilitadas en MVP) |
| Protocolo A2A | `@a2a-js/sdk` (open source) | — |
| Persistencia | SQLite integrado | — |
| Email/SMS/notificaciones | No hacen falta: el enlace de aprobación se copia y se pasa por WhatsApp | Resend, Twilio (post-MVP) |
| Calendario | Generar `.ics` en código (RFC 5545), sin API | Google Calendar API (post-MVP: disponibilidad) |
| Mapas / cómo llegar | Enlace a OpenStreetMap o a `google.com/maps/dir` sin clave; texto "cómo llegar" estático en el catálogo | Google Maps Platform |
| Tiempo/eventos | Fuera de MVP | AEMET (gratuita con clave), APIs de eventos |
| Avatares | SVG propios / emojis (sin servicios) | — |
| Hosting demo | Local; opcional hosting gratuito de estáticos | VPS |
| Transporte público | Texto estático (Metro/Cercanías/EMT) con enlace a [Consorcio de Transportes](https://www.crtm.es) | — |

Coste cero total es viable.

## 6. Catálogo de planes

Se deja una lista semilla de candidatos en `docs/catalog-candidates.md` (≈45 planes con web oficial probable). **No están verificados** precios ni horarios: el siguiente paso (fase de datos) debe revisar cada URL y rellenar los campos del esquema. Las fuentes consultadas confirman, entre otros, las franjas gratuitas del Prado (18–20 h) y Reina Sofía (19–21 h) con la advertencia de que están desfasadas ([guía Meliá](https://melia.com/sq/guides/discover-madrid/what-to-see-in-madrid/guide-for-a-perfect-weekend-discover-madrid)); no usar sin comprobar en la web oficial.

## 7. Recomendaciones para el diseño del producto

- Primera pantalla = demo grabada reproduciéndose sola; es el gancho frente a "otra app de planes".
- Un botón "Quedada rápida" con las 4 personas de ejemplo para probar en 10 segundos.
- Spike de A2A + Hono antes de nada (riesgo técnico mayor).
- Tests de propiedades (líneas rojas, rondas, inyección) como argumento de venta en el README.

## Fuentes

- Howbout: https://apps.apple.com/us/app/id1477248221?l=en-us ; https://www.trustpilot.com/review/howbout.app
- Doodle/alternativas: https://cal.com/blog/doodle-alternatives
- When2meet vs Doodle: https://koalendar.com/blog/when2meet-vs-doodle
- Rallly: https://toolradar.com/compare/doodates-vs-rallly
- Partiful: https://help.partiful.com/hc/en-us/articles/27354376389403-Does-Partiful-cost-money ; https://sacra.com/chat/h/5873224b-f6ea-46dd-a60d-9c575af80545/
- Planazo: https://apps.apple.com/py/app/planazo/id6758463450 ; PlanApp: https://apps.apple.com/us/app/planapp-be-a-planner/id6670286366
- WhatsApp Eventos (Xataka): https://www.xataka.com/aplicaciones/organizar-quedada-amigos-whatsapp-puede-ser-infierno-eventos-llegan-para-solucionarlo/amp
- Wanderlog: https://apps.apple.com/app/id1476732439 ; https://www.producthunt.com/products/wanderlog/reviews
- A2A JS SDK / v1.0: https://socket.dev/npm/package/@a2a-js/sdk/overview/1.1.0 ; https://aaif.io/blog/a2a-v1-0-a-builder-s-guide-part-1-discovery-tasks-and-clients ; https://aaif.io/blog/a2a-v1-0-a-builder-s-guide-part-2-migration-security-and-production ; https://raw.githubusercontent.com/a2aproject/A2A/main/docs/whats-new-v1.md
- Negociación multiagente (académico): https://arxiv.org/pdf/2610.04672 ; https://www.cs.cmu.edu/~coral/old/publinks/mmv/04aaais-liz.pdf ; https://sri.com/?p=7974
- Madrid: https://melia.com/sq/guides/discover-madrid/what-to-see-in-madrid/guide-for-a-perfect-weekend-discover-madrid ; https://www.esmadrid.com/en/week-madrid
