# Accesos del CRM desde Taquion Gluon (2026-12-16)

> **Estado: implementado en la rama `claude/accesos-desde-equipo`, sin desplegar.** El pedido es de Tecnología; las decisiones de detalle de este documento se tomaron al implementarlo y están [para validar](#para-validar). El despliegue y el pase están en [pasar los accesos a Gluon](../docs/how-to/pasar-los-accesos-a-gluon.md).

## Contexto

Hasta ahora quién entra al CRM y con qué rol se administra adentro del CRM, en la pestaña **Usuarios** ([`2026-10-21-sso-cloudflare-y-roles.md`](2026-10-21-sso-cloudflare-y-roles.md)). Cada plataforma de Taquion hace lo mismo por su lado, así que nadie ve en un solo lugar a qué entra cada persona, y cuando alguien se va hay que acordarse de sacarlo de cada una.

Taquion creó una base central, **«equipo»** (repo `base-equipo`, con su contrato en `docs/contrato.md`), que se administra desde **Taquion Gluon**: ahí quien lidera cada área define qué personas (por su mail; empleados o proveedores) entran a cada plataforma y con qué nivel.

Pedido: que el acceso al CRM ya no se controle dentro del CRM sino desde Gluon.

Lo que la central le ofrece a una plataforma (contrato, secciones 1, 3, 4.3 y 4.5):

- Una conexión de Postgres, por el pooler en modo transacción, con el rol `equipo_plataformas`. Ese rol **no lee ninguna tabla**: solo ejecuta dos funciones.
- `equipo.acceso_a('crm-comunidades', mail)` → una fila con `central` (si la plataforma ya tiene que obedecer la respuesta), `permitido` y `nivel`.
- `equipo.sembrar_accesos('crm-comunidades', lista)` → carga los accesos que la plataforma ya tenía, sin tocar los que la central ya tiene. Con la plataforma ya integrada no hace nada.
- El CRM tiene tres niveles: `marketing`, `general` y `admin`. Cada persona tiene exactamente uno.

## Decisiones

| # | Decisión | Por qué | Alternativa descartada |
|---|---|---|---|
| 1 | **A la central se le pregunta en el ingreso**, desde la función `auth-cloudflare`, y cada 15 minutos (decisión 9). La autorización de cada pedido **no cambia**: la sigue haciendo la base con `mi_acceso()` y las políticas de `db/031`, mirando `usuario_crm`. Cuando la central manda, es ella la que escribe `usuario_crm`. | No se toca la RLS, que ya está probada, y la central no queda en el camino de cada consulta del panel: si se cae, quien está trabajando sigue trabajando. | Que `mi_acceso()` le pregunte a la central en cada pedido: un corte de la central dejaría al panel entero sin datos. |
| 2 | **Sin el secreto `EQUIPO_DATABASE_URL` todo sigue exactamente como antes.** No se abre ninguna conexión, no se lee nada nuevo y ni siquiera se carga el cliente de Postgres: se carga recién en la primera consulta a la central. | Lo exige el contrato (1.1) y permite desplegar el código sin prenderlo. El secreto es la llave. La función del login no tenía dependencias de terceros y, apagada, sigue sin cargarlas. | Importar el cliente al arrancar la función: si esa carga fallara, se caería el login de todos aunque el secreto no esté. |
| 3 | **Quién decide en cada caso** es la [tabla de decisión](#tabla-de-decisión): una función pura (`decidirIngreso`) que sigue la sección 4.3 del contrato. | Es la parte que no puede fallar: está aislada para probar todas las combinaciones. | — |
| 4 | **Niveles**: `marketing` → rol Marketing; `general` → rol General; `admin` → rol Marketing **y** administrador. Un nivel que el CRM no conoce **no da acceso**. | En el contrato `admin` es «marketing + ajustes». Ante un nivel desconocido es mejor dejar afuera que adentro con un rol supuesto. | Tratar un nivel desconocido como General. |
| 5 | **Para sembrar**, el nivel de cada usuario es su rol, o `admin` si es administrador con rol Marketing. Un **General administrador** viaja como `general`. | `admin` en la central incluye Marketing: sembrarlo así le daría la plata y los datos personales que hoy no ve. Subirlo es una decisión de quien revisa la lista en Gluon. | Sembrarlo como `admin`. |
| 6 | **Con la central mandando valen los mails de afuera de `taquion.com.ar`.** | Es el caso del proveedor que habilita quien lidera el área. La central ya exige que, si el mail es de alguien del organigrama, esa persona esté vigente. | Seguir exigiendo el dominio (dejaría afuera a los proveedores). |
| 7 | **Los administradores fijos de `db/030` son el acceso de emergencia de Tecnología**: entran con su fila local aunque la central diga que no o no responda, y la sincronización nunca los toca. Se siembran igual que el resto. | Un error en Gluon o un corte de la central no puede dejar al CRM sin nadie que lo abra, y menos a quien tiene que arreglarlo. Son tres cuentas, se cambian solo por SQL. | Que la central mande también sobre ellos. |
| 8 | **Si la central no responde**: antes de haber mandado, decide la lista local como siempre; después, **no entra nadie nuevo** («No pudimos verificar tu acceso. Probá en unos minutos.»). Para saberlo, el CRM anota en su base la primera vez que la central contestó `central = true` (`acceso_central.centralizado_en`). Esa marca no se saca sola. Si no se puede leer, se trata como puesta. | Contrato, 4.3: después del pase la lista local puede tener accesos que ya se quitaron. | Volver a la lista local cuando la central se cae. |
| 9 | **Reconciliación cada 15 minutos**: `pg_cron` llama por `pg_net` a una función Edge nueva, `accesos-equipo`, con la clave de servicio que está en el Vault. Con la central mandando, pregunta por todos los usuarios locales en una sola consulta y da de baja o corrige el rol de quien corresponda. Mientras no manda, siembra. | Es lo que el proyecto ya usa para tareas programadas (`db/075`). Sin esto, a quien le quitan el acceso le seguiría andando la sesión abierta hasta que venza (24 h). | Reconciliar solo en el ingreso. Un cron de GitHub Actions (obligaría a guardar la clave de servicio en GitHub). |
| 10 | **«Desactivar» es borrar la fila de `usuario_crm`**, con auditoría a nombre de «Taquion Gluon». Rige desde el pedido siguiente. La reconciliación **no da de alta** a nadie: quien recibió el acceso en Gluon tiene su fila la primera vez que entra. | Es lo mismo que hace la baja de la pestaña Usuarios, y lo que `mi_acceso()` ya entiende. | Agregar una columna «activo» (habría que tocar `mi_acceso()` y la RLS). |
| 11 | **Ante una respuesta incompleta de la central no se toca ninguna fila.** Si falta la respuesta de un solo usuario, o las respuestas se contradicen, la corrida termina sin cambios. | Nunca se da de baja a nadie por una falla. | Aplicar lo que se pudo averiguar. |
| 12 | **La siembra corre sola** en cada corrida programada y, además, en un ingreso si la última fue hace más de una hora. Si falla no rompe el ingreso. | Para que la lista de Gluon esté completa antes del pase sin que nadie tenga que acordarse. | Un botón o un script para sembrar a mano. |
| 13 | **Pestaña Usuarios**: cuando la central manda queda en solo lectura con «Los accesos al CRM se administran desde Taquion Gluon», y `guardar_usuario_crm` y `quitar_usuario_crm` rechazan el cambio en la base. Depende de lo último que contestó la central (`acceso_central.central_manda`): si en Gluon se vuelve atrás el pase, vuelve a ser editable. | Un cambio hecho en el CRM no valdría: la reconciliación lo pisaría a los 15 minutos. Y el control tiene que estar en la base, no solo en la pantalla. | Ocultar la pestaña (se pierde la vista de quién entra y la auditoría). |
| 14 | **Si la central manda y no se puede escribir la fila local, la persona no entra.** | La base autorizaría con el rol viejo, o con ninguno. | Dejarla entrar con lo que tenía. |
| 15 | **Cliente de Postgres**: `npm:postgres` con la versión fija `3.4.11` (la misma que usa Ideas Growing contra esta base), sin sentencias preparadas, una conexión y 3 segundos de espera en el ingreso. Después de cualquier falla la conexión se descarta. Si el cliente no se puede cargar, vale como una central que no responde. | Contrato, 1.2. La espera corta es porque es un paso de cada ingreso. | La Data API de la central (el esquema `equipo` no está publicado). |
| 16 | **Dos migraciones**: `077` solo agrega y se aplica primero; `078` programa la reconciliación y es el último paso. | Cada paso del despliegue deja el CRM funcionando igual. | Una sola migración. |

## Tabla de decisión

| Situación | Quién decide | Qué pasa |
|---|---|---|
| Falta `EQUIPO_DATABASE_URL` | La lista local (`usuario_crm`) | Como siempre: cuenta de un dominio permitido y dada de alta. No se consulta nada |
| La central responde `central = false` | La lista local | Como siempre. De paso se le copia la lista local a la central (siembra) |
| La central responde `central = true` y permite | La central | Entra, sea del dominio que sea. Su fila local se crea o se actualiza con el nivel de la central |
| La central responde `central = true` y no permite, o da un nivel que el CRM no conoce | La central | No entra aunque tenga fila local; esa fila se da de baja |
| La central no responde y nunca mandó | La lista local | Como siempre |
| La central no responde y ya mandó alguna vez | Nadie | No entra: «No pudimos verificar tu acceso. Probá en unos minutos.» |
| Administrador fijo, con la central mandando (diga lo que diga) o caída | Su fila local | Entra: es el acceso de emergencia. La central no le cambia la fila |

## Cómo quedó implementado

| Pieza | Qué hace |
|---|---|
| [`supabase/functions/_shared/equipo.mjs`](../supabase/functions/_shared/equipo.mjs) | Las reglas, sin red: traducción de niveles, `decidirIngreso`, el JSON de la siembra y el plan de la reconciliación. Y las tres operaciones que las usan: resolver un ingreso, sembrar y reconciliar. |
| [`supabase/functions/_shared/equipo-central.mjs`](../supabase/functions/_shared/equipo-central.mjs) | La conexión a la central. Recibe por parámetro el cliente de Postgres, o cómo cargarlo (las funciones Edge lo cargan recién en la primera consulta), así se prueba con Node. Sin `EQUIPO_DATABASE_URL` devuelve `null`. |
| [`supabase/functions/auth-cloudflare/`](../supabase/functions/auth-cloudflare/) | El login. Con la central configurada, después de validar a Cloudflare le pide la decisión a `resolverIngreso`. Sin ella, el camino de siempre. |
| [`supabase/functions/accesos-equipo/`](../supabase/functions/accesos-equipo/) | La reconciliación. Solo acepta la clave de servicio y contesta cantidades, nunca mails. |
| [`db/077_accesos_desde_gluon.sql`](../db/077_accesos_desde_gluon.sql) | `acceso_central` (una fila: qué contestó la central y cuándo), `sincronizar_usuario_crm` y `anotar_central` (solo la clave de servicio), y las tres funciones de la pestaña Usuarios con el rechazo cuando la central manda. **Solo agrega.** |
| [`db/078_accesos_reconciliacion_programada.sql`](../db/078_accesos_reconciliacion_programada.sql) | El trabajo `accesos-equipo-reconciliar` de `pg_cron`, cada 15 minutos. |
| [`public/app/pestanas/usuarios.js`](../public/app/pestanas/usuarios.js) y [`public/app/main.js`](../public/app/main.js) | La pestaña Usuarios en solo lectura y los dos mensajes nuevos del login. |

## Límites conocidos

- **Quien ya tiene la sesión abierta cuando la central se cae** sigue con el acceso que tenía hasta que la central vuelva o venza su sesión (24 h). El contrato dice «por unos minutos»; cortar antes obligaría a que `mi_acceso()` dependa de la central (decisión 1).
- **Una baja tarda hasta 15 minutos** en regir para quien tiene el CRM abierto (la corrida siguiente). Para un ingreso nuevo rige al instante.
- **La siembra solo agrega.** Una baja o un cambio de rol hechos en la pestaña Usuarios después de la primera copia no viajan a Gluon: hay que revisarlos antes del pase.
- **Un General administrador deja de ser administrador con el pase** (decisión 5), salvo que en Gluon lo suban a `admin`.
- **Cloudflare sigue admitiendo solo `@taquion.com.ar`**: para que entre un proveedor de afuera hay que sumar su mail a la política de Access. Eso no se resuelve desde el código.
- **Si se pasa el control con la lista de Gluon incompleta**, quien falte pierde el acceso en la corrida siguiente. Se arregla dándole el acceso en Gluon: entra en su próximo ingreso. La auditoría del CRM guarda qué rol tenía cada uno.

## Cómo se probó

- `npm test`: `decidirIngreso` caso por caso y además en las 320 combinaciones de sus entradas; la traducción de niveles en los dos sentidos; el JSON de la siembra; el plan de la reconciliación; la conexión a la central con un cliente de Postgres simulado (que no se carga sin el secreto, opciones, consultas, transacción con `equipo.autor`, tope de tiempo, reintento); el login de punta a punta con la central simulada en cada situación; la pestaña Usuarios en solo lectura.
- `npm run test:db`: `077` y `078` sobre un Postgres local (PGlite): quién ejecuta cada función, altas, cambios y bajas con su auditoría, que la RLS le muestra a un proveedor de afuera lo que corresponde a su rol y deja de mostrárselo en el pedido siguiente a la baja, el rechazo de la pestaña Usuarios cuando la central manda, y el pedido que arma el trabajo programado.
- **Fuera del repo**, el código de `_shared/` con el cliente real (`postgres` 3.4.11) contra un Postgres local y descartable con las migraciones de `base-equipo` y el rol `equipo_plataformas`: siembra, consulta de uno y de todos, el pase, una persona no vigente, la plataforma inactiva, la conexión cortada y la central que no contesta.
- **Lo que no se pudo probar:** las funciones corriendo en Supabase (Deno), incluida la carga de `npm:postgres` ahí; la conexión real por el pooler con TLS; el Cloudflare real y el trabajo de `pg_cron` en el proyecto. La primera corrida de cada paso se verifica como dice la [guía](../docs/how-to/pasar-los-accesos-a-gluon.md).

## Para validar

- [ ] **Niveles** (decisiones 4 y 5): `admin` es Marketing + administrador, y un General administrador se siembra como `general`.
- [ ] **Administradores fijos** (decisión 7): siguen siendo el acceso de emergencia, por fuera de Gluon.
- [ ] **Central caída después del pase** (decisión 8 y el primer límite): nadie nuevo entra; las sesiones abiertas siguen hasta 24 h.
- [ ] **Quince minutos** para que rija una baja con el CRM abierto.
- [ ] **Orden del despliegue** de la guía: `077`, funciones, secreto, `078`; y recién después el pase en Gluon.
