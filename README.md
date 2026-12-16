# CRM de Comunidades V2

Implementación del documento de Jaz ("DOCUMENTO COMPLETO DE ESPECIFICACIONES TÉCNICAS Y DISEÑO", 2026-09-24) — un CRM de atribución y tracking de comunidades, con 5 tabs: **Overview**, **Control_Comunidades**, **Base_Limpia**, **Data_Deduplicada** y **Data_Cruda**.

Hermano de [`crm-comunidades`](https://github.com/MarketingTaquion/CRM-Comunidades) (V1), pero con un modelo de datos distinto a propósito — ver [`specs/2026-09-25-v2-desde-cero.md`](specs/2026-09-25-v2-desde-cero.md) para el porqué de cada decisión y los 4 conflictos de arquitectura frente a V1. El estado vigente y el backlog están en la sección 3 terdecies de [`specs/2026-09-29-estado-hacia-spec-final.md`](specs/2026-09-29-estado-hacia-spec-final.md).

> **Migración en curso (diciembre de 2026):** el CRM recibe lo de personas y comunidad que antes estaba en Norte-KPI: Respuestas de todas las páginas, vista Personas y borrado (db/055) y la pestaña Encuentros (db/056). Mapa completo: `Landing-taquion/docs/explanation/donde-vive-cada-cosa.md`.

## Qué es (y qué no es)

- **Multi-cliente**: un solo CRM con selector de cliente. Cada cliente es una cuenta de ManyChat con sus propias comunidades; los datos se separan por cliente.
- **Atribución "First-Contact"**: la persona se identifica por su **teléfono** (WhatsApp) o por su **ID de Instagram** (`ig:<id>`). Si pasa por varias comunidades **del mismo cliente**, el 100% del origen publicitario se le asigna a la primera. La misma persona en WhatsApp e Instagram cuenta como dos.
- **3 niveles de persistencia**: Crudo (`evento_crudo`, todo insert, incluye duplicados) → Deduplicado (vista `evento_deduplicado`, primer evento por cliente y persona) → Curado (`usuario_curado` + `base_limpia`, enriquecido con el nombre de ManyChat).
- **Sin roles ni gobernanza de identidad progresiva** — eso es de V1, no de este documento. Un solo tipo de usuario autenticado, con acceso a los clientes que tenga asignados.

## Estado actual (2026-10-05)

- **Producción**: el panel está en `crm-comunidades-v2.vercel.app` (Vercel, se despliega solo al fusionar en `master`).
- **Clientes**: **Cortado en Jarrito**, probado de punta a punta por WhatsApp e Instagram, y **Todo un País**, configurado pero sin tráfico (su WhatsApp no está activo).
- **Frontend**: `public/index.html` — HTML/CSS/JS estático, sin build ni framework. Selector de cliente, filtro por fechas en Control_Comunidades, Data_Cruda como registro de eventos con filtro Aceptados / Rechazados y exportación a CSV de toda la historia del cliente, etiqueta de canal (WhatsApp / Instagram) y todo el HTML dinámico escapado.
- **Login**: con SSO de Cloudflare (cuentas @taquion.com.ar) y dos roles: **Marketing** (todo) y **General** (conteos, sin plata ni datos personales). Los usuarios se administran en la pestaña **Usuarios**, hasta que se pasen a Taquion Gluon (ver [Accesos desde Taquion Gluon](#accesos-desde-taquion-gluon)). Decisiones en [`specs/2026-10-21-sso-cloudflare-y-roles.md`](specs/2026-10-21-sso-cloudflare-y-roles.md); despliegue en [configurar el login](docs/how-to/configurar-sso-cloudflare.md). **Hasta aplicar `db/031`** sigue la lectura abierta de `db/003`: quien tenga la URL ve teléfonos y nombres.
- **Base de datos**: schema `crm_comunidades_v2`, en el **mismo proyecto Supabase que V1**. Migraciones `001` a `004` y `006` a `016` aplicadas; `030` y `031` (login y roles) se aplican en el orden de [configurar el login](docs/how-to/configurar-sso-cloudflare.md#orden-de-despliegue). Ver [`docs/reference/esquema-de-base-de-datos.md`](docs/reference/esquema-de-base-de-datos.md).
- **Edge Functions**:
  - `manychat-webhook` — deployada. Recibe el contacto completo de ManyChat (WhatsApp o Instagram), valida el secreto del cliente, guarda el evento y registra los rechazos.
  - `windsor-sync` — deployada, **sin `WINDSOR_API_KEY` cargada**: todavía no trae gasto, clics ni conversaciones de Meta Ads.
  - `nominacion-sync` — deployada, opcional. Necesita `MANYCHAT_API_KEY`.
  - `panel-data` — endpoint JSON de solo lectura con el contrato de la Sección 4.C del documento de Jaz. **No deployada**. Exige un usuario Marketing o la clave de servicio.
  - `auth-cloudflare` — el login con SSO: valida el login de Cloudflare y crea la sesión de Supabase. Con el secreto `EQUIPO_DATABASE_URL`, antes le pregunta a la base central «equipo» si esa cuenta entra.
  - `accesos-equipo` — **sin desplegar**. Cada 15 minutos pone los usuarios del CRM al día con la base central «equipo» (`db/078`). Solo acepta la clave de servicio.

## Accesos desde Taquion Gluon

Implementado y **apagado**: se prende cargando el secreto `EQUIPO_DATABASE_URL` en las Edge Functions, y recién cambia quién entra cuando en Gluon se marca la plataforma como integrada. Los pasos, en orden, están en [pasar los accesos a Gluon](docs/how-to/pasar-los-accesos-a-gluon.md); las decisiones, en [`specs/2026-12-16-accesos-desde-gluon.md`](specs/2026-12-16-accesos-desde-gluon.md).

Taquion Gluon administra una base central, «equipo», donde quien lidera cada área define qué personas entran a cada plataforma y con qué nivel. El CRM le pregunta en cada ingreso (función `auth-cloudflare`) y cada 15 minutos (función `accesos-equipo`). La autorización de cada pedido no cambió: la sigue haciendo la base, mirando `usuario_crm`; lo que cambia es quién escribe esa tabla.

- **Variable**: `EQUIPO_DATABASE_URL`, secreto de las Edge Functions. Es la conexión a la base «equipo» con el rol `equipo_plataformas`. **Sin ella todo sigue como siempre.**
- **Niveles**: `marketing` es el rol Marketing, `general` es el rol General y `admin` es Marketing + administrador.

Quién decide si una cuenta entra:

| Situación | Quién decide | Qué pasa |
|---|---|---|
| Falta `EQUIPO_DATABASE_URL` | La lista local (`usuario_crm`) | Como siempre: cuenta de un dominio permitido y dada de alta. No se consulta nada |
| La central responde `central = false` | La lista local | Como siempre. De paso se le copia la lista local a la central (siembra) |
| La central responde `central = true` y permite | La central | Entra, sea del dominio que sea. Su fila local se crea o se actualiza con el nivel de la central |
| La central responde `central = true` y no permite, o da un nivel que el CRM no conoce | La central | No entra aunque tenga fila local; esa fila se da de baja |
| La central no responde y nunca mandó | La lista local | Como siempre |
| La central no responde y ya mandó alguna vez | Nadie | No entra: «No pudimos verificar tu acceso. Probá en unos minutos.» |
| Administrador fijo, con la central mandando (diga lo que diga) o caída | Su fila local | Entra: es el acceso de emergencia de Tecnología. La central no le cambia la fila |

Cuando la central manda, la pestaña **Usuarios** queda en solo lectura («Los accesos al CRM se administran desde Taquion Gluon») y la base rechaza cualquier alta, cambio o baja hecho desde el CRM.

## Qué falta (backlog resumido)

El detalle y las prioridades están en el [spec](specs/2026-09-29-estado-hacia-spec-final.md), sección 3 terdecies.

1. **Antes de abrir los flows al público**: rotar los secretos del webhook. (Las condiciones de los flows usan la frase completa del formulario de anuncios a propósito: no se cambian.)
2. **Puesta en marcha de clientes**: activar Todo un País, dar de alta Growing Ideas, recargar el monedero de WhatsApp de Cortado.
3. **Datos de Meta Ads**: ya se importan por comunidad desde la computadora del equipo (`scripts/windsor-importar.mjs`, ver [cómo configurar Windsor](docs/how-to/configurar-windsor-ai.md)); falta automatizarlo cuando Tecnología cierre la seguridad.
4. **Miembros iniciales y finales** (carga manual) y mejoras de sus cuadros en el panel.
5. **Decisiones con Jaz**: estadios posteriores a `clic_en_grupo`, fechas para MI / MF, eventos intermedios del bot, nominación por API o por POST.
6. **Login con SSO**: implementado (`030`, `031`, `auth-cloudflare`); falta desplegarlo en el orden de [configurar el login](docs/how-to/configurar-sso-cloudflare.md#orden-de-despliegue).
7. **Accesos desde Taquion Gluon**: implementado (`077`, `078`, `accesos-equipo`); falta desplegarlo y hacer el pase, en el orden de [pasar los accesos a Gluon](docs/how-to/pasar-los-accesos-a-gluon.md).

## Cómo trabajamos

- **Un cambio, una PR numerada**: se trabaja y se prueba en una rama, y recién después se fusiona en `master`.
- **Dar de alta un cliente**: seguir el [SOP-001](docs/sop/SOP-001-alta-de-cliente.pdf) (fuente editable en [HTML](docs/sop/SOP-001-alta-de-cliente.html)). La prueba final se verifica en la pestaña Data_Cruda.

## Documentación

Organizada con [Diátaxis](https://diataxis.fr/) en [`docs/`](docs/index.md).

## Local

```bash
npm run build   # genera public/config.js desde SUPABASE_URL / SUPABASE_ANON_KEY
```

Después, servir la carpeta `public/` con un servidor estático cualquiera (o abrir `public/index.html` directo desde el filesystem).
