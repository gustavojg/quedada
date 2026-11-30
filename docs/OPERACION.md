# Operación de quedada

Cómo instalar, construir, arrancar, actualizar, copiar y deshacer quedada (stack `node-hono-next`: API
Hono sobre Node con SQLite, que además sirve la exportación estática de Next en `web/out`). Cada comando de
los bloques es real de este repo: la puerta `ops_docs_check` de la fábrica comprueba que los scripts,
ficheros y binarios citados existen, que la tabla de variables cuadra con `.env.example` y que no hay
credenciales. La puerta no ejecuta nada: que un comando funcione en el destino se comprueba allí (ver
«Verificación posterior»).

## Requisitos y versiones

- Node `>=22` (campo `engines` de `package.json` y de `web/package.json`). La imagen de staging de la
  fábrica es `node:24-slim`.
- pnpm `11.8.0`, fijado en `packageManager` de `package.json` y activado con corepack. El workspace tiene dos
  paquetes: la raíz (API) y `web` (Next).
- SQLite va dentro de Node (`node:sqlite`): no hay servidor de base de datos.

```sh
node --version
corepack enable
corepack prepare pnpm@11.8.0 --activate
pnpm --version
```

## Construcción de artefactos de producción

`pnpm build` genera la exportación estática de Next en `web/out` (`scripts/build.ts` y
`scripts/postbuild.ts`, que la precomprime). La API no se compila: `pnpm start` arranca `src/server.ts` con
`tsx`. El artefacto es el repo en la tag de la release (`release/*`) con dependencias instaladas y `web/out`
construido.

```sh verify=construir
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm test:build
```

`pnpm test:build` comprueba sobre `web/out` el presupuesto de peso (`perf-budget.json`) y que no se cuela
código de desarrollo en los chunks de producción.

## Variables y secretos

Los valores por defecto están en `.env.example` y los valida `src/config.ts`. El único secreto es `SMTP_URL`,
opcional (solo con `MAIL_TRANSPORT=smtp`): se carga en el almacén de la fábrica con
`sf secret set <producto> SMTP_URL` y nunca se escribe en el repo. `SF_COMMIT` no se configura a mano: lo
inyecta el arranque de staging con el commit desplegado.

| Nombre | Para qué | Secreto |
| --- | --- | --- |
| `HOST` | Interfaz en la que escucha el servidor (en un contenedor o detrás de un proxy, `0.0.0.0`). | no |
| `PORT` | Puerto HTTP de la API, que también sirve la web. | no |
| `DATA_DIR` | Directorio de datos: `app.db`, correos guardados (`mail/`) y ficheros subidos. Tiene que persistir. | no |
| `WEB_DIR` | Exportación estática que sirve Hono (por defecto `./web/out`, la que genera `pnpm build`). | no |
| `BASE_URL` | URL pública: sitemap, robots y enlaces de los correos. | no |
| `MAIL_TRANSPORT` | `file` (por defecto, `.eml` en `DATA_DIR/mail`, sin red) o `smtp`. | no |
| `MAIL_FROM` | Remitente de los correos. | no |
| `API_URL` | Solo para `pnpm dev`: adónde reenvía Next `/api` y `/health`. | no |
| `LLM_PROVIDER` | Motor de los agentes; por defecto `scripted`, el único del MVP. `ollama` y `claude-cli` llegan después del MVP; cualquier otro valor arranca con `scripted` y avisa en el log. | no |
| `MAX_RONDAS` | Rondas máximas de la negociación en la mesa: entero de 2 a 12; por defecto `6`. | no |
| `TURNO_PAUSA_MS` | Pausa entre turnos de los agentes, en milisegundos; por defecto `400` (`0` en tests). | no |
| `TURNO_TIMEOUT_MS` | Tiempo máximo que tiene un agente para responder en su turno, en milisegundos; por defecto `5000`. | no |
| `MESA_APRUEBA` | `on` (por defecto) o `off`: con `on` y todos los agentes locales, la mesa muestra los botones de voto; con `off` solo los enlaces de aprobación. | no |
| `SMTP_URL` | Servidor SMTP con credenciales, solo con `MAIL_TRANSPORT=smtp`. | sí (opcional) |

## Instalación inicial

En la máquina de destino, clonando el repo en la tag que se despliega (los bloques siguientes se ejecutan
dentro de `quedada`):

```sh verify=instalar
git clone <url-del-repo> quedada
cd quedada
git checkout <tag-release>
corepack enable
pnpm install --frozen-lockfile
pnpm build
mkdir -p data
```

Después se crea el `.env` del destino a partir de `.env.example` con los valores de esa máquina (`DATA_DIR`
en un disco que persista y `BASE_URL` con el dominio público).

## Base de datos y migraciones

- SQLite en `DATA_DIR/app.db` (`src/db.ts`); el fichero se crea al primer arranque.
- No hay herramienta de migraciones: hoy el esquema lo crea el código al abrir la base. Cómo se versionan y
  aplican los cambios de esquema es una decisión pendiente (ver «Decisiones pendientes»).

## Arranque, parada y reinicio

Arranque en producción, después de `pnpm build`:

```sh verify=arrancar
HOST=0.0.0.0 pnpm start
```

- Parada: señal `SIGTERM` (o Ctrl+C) al proceso de `pnpm start`; el estado vive en `DATA_DIR`.
- Reinicio: parar y volver a arrancar con el mismo comando. Si cambió la web, antes `pnpm build`.
- Quién vigila el proceso (systemd, un contenedor, un PaaS) depende del destino, que aún no está decidido.
- En local, `pnpm dev` arranca Next y la API con recarga; no se usa en producción.

## Dominio, HTTPS y proxy

El servidor solo habla HTTP en `HOST:PORT` y sirve API y web en el mismo puerto. HTTPS y el dominio los pone
un proxy delante (Caddy, nginx o el del proveedor), que reenvía a `PORT`. Las cabeceras de seguridad las pone
la propia app (`src/security-headers.ts`); HSTS solo cuando se sirve por https. `BASE_URL` tiene que ser la
URL pública final. Qué proxy y qué dominio es una decisión pendiente del destino.

## Verificación posterior

Tras cada despliegue, en el destino y no en la fábrica (un éxito del CLI o del proveedor no sustituye esta
comprobación):

```sh verify=salud
curl -fsS http://127.0.0.1:3000/health
```

Y la portada servida por la misma app:

```sh verify=esencial
curl -fsSI http://127.0.0.1:3000/
```

- `/health` responde `{"ok":true,...}` con el campo `commit`: tiene que ser el commit de la tag desplegada.
- Si el destino publica `/sf-release.txt` (ADR 0026), su tag tiene que coincidir con la release aprobada.
- La portada responde 200 y la función esencial del producto funciona, a mano o con su smoke.

## Actualización desde la versión anterior

1. Copia de la base (ver «Copias y restauración»).
2. Traer la tag nueva, instalar y reconstruir la web:

```sh verify=actualizar
git fetch --tags
git checkout <tag-release-nueva>
pnpm install --frozen-lockfile
pnpm build
```

3. Reiniciar el proceso y repetir «Verificación posterior».

## Copias y restauración

Lo que hay que copiar es `DATA_DIR` entero (base, correos y ficheros subidos), con el servicio parado para
no copiar una escritura a medias:

```sh verify=copia
mkdir -p backups
tar -czf backups/data.tar.gz data
```

Restaurar, también con el servicio parado:

```sh verify=restauracion
tar -xzf backups/data.tar.gz
```

Si `DATA_DIR` no es `./data`, se usa esa ruta. `web/out` no se copia: se regenera con `pnpm build`. Dónde se
guardan las copias fuera de la máquina depende del destino.

## Rollback y sus límites

- Volver a la tag `release/*` anterior con el procedimiento de «Actualización desde la versión anterior»
  (incluido `pnpm build`) y reiniciar.
- Los datos no se deshacen: si la versión nueva cambió el esquema o los datos, hay que restaurar la copia
  hecha antes de actualizar, y se pierde lo escrito después. Los correos ya enviados por SMTP no vuelven.
- En la fábrica, el rollback de un despliegue con `deploy` configurado lo lanza la persona con
  sf release rollback <producto>; es un comando de la fábrica, no de esta máquina.

## Despliegue por la fábrica

Si el producto declara `deploy` en `projects.yaml` (hoy, Vercel), lo publica la release de la fábrica y no
esta máquina. Los comandos de este apartado son de la fábrica: se lanzan allí y van en prosa, no en un bloque.

- Antes de aprobar, `sf deploy check <producto>` comprueba sin tocar nada el acceso y las credenciales del
  destino (por nombre, nunca su valor) y nombra las migraciones; `sf deploy-guard <producto>` comprueba que el
  proyecto del proveedor no tiene un repositorio git enlazado que publique por su cuenta. Ojo:
  disponer de acceso no equivale a permiso para desplegar; publicar exige la release aprobada y etiquetada.
- Tras publicar, `sf deploy status <producto>` dice a qué despliegue apunta el dominio y qué tag sirve
  `/sf-release.txt`, pedido sin caché. Un éxito de la CLI o un READY del proveedor no bastan: cuenta lo que sirve
  el dominio, y el navegador sobre producción tiene que pasar.
- La release deja un registro con `sf deploy record <producto>` en `brain/operations.md` con el estado
  final, las evidencias (tag, `/sf-release.txt`, id del despliegue, URL, rutas del navegador), las migraciones y
  la recuperación.
- Estados de aceptación (ADR 0030): `estado 1 · verificado en desarrollo`, `estado 2 · preparado para despliegue`,
  `estado 3 · verificado en staging`, `estado 4 · desplegado y verificado en producción` y
  `estado 5 · pendiente de credenciales, autorización o aprobación externa` (espera, no fallo).
- Para volver atrás, la persona lanza `sf release rollback <producto> --yes`, que redespliega la tag anterior por
  el mismo camino; los datos no se deshacen (ver «Rollback y sus límites»).

## Logs y diagnóstico

- El servidor escribe sus logs en la salida estándar y de error del proceso de `pnpm start`; dónde quedan
  depende de quién lo vigila (journal de systemd, logs del contenedor o del proveedor).
- Con `MAIL_TRANSPORT=file`, cada correo queda como `.eml` en `DATA_DIR/mail`: es la forma de ver qué se ha
  enviado.
- Primer diagnóstico: `/health` (arriba), que `WEB_DIR` exista (si no, falta `pnpm build`), que `DATA_DIR` se
  pueda escribir y la integridad de la base:

```sh
sqlite3 data/app.db "PRAGMA integrity_check;"
```

## Componentes y orden

Un solo componente: el servidor Hono, que sirve la API y la web construida. El orden interno es construir la
web (`pnpm build`) y después arrancar (`pnpm start`).

## Decisiones pendientes

- Destino de producción sin decidir. Lo conocido: el artefacto es el repo en la tag `release/*` con
  `pnpm install --frozen-lockfile` y `pnpm build`; necesita Node `>=22`, pnpm `11.8.0`, un disco persistente
  para `DATA_DIR` y un proxy con HTTPS delante. Queda explícito por decidir: proveedor o máquina, supervisor
  del proceso, dominio, proxy y política de copias fuera de la máquina.
- Correo: por defecto `file` (sin red). Enviar de verdad por SMTP (`MAIL_TRANSPORT=smtp` con el secreto
  `SMTP_URL`) y con qué proveedor está sin decidir.
- Herramienta de migraciones de SQLite: sin decidir.
