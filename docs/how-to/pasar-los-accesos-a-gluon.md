# Cómo: pasar los accesos del CRM a Taquion Gluon

Al terminar, quién entra al CRM y con qué rol ya no se decide en la pestaña **Usuarios** sino en **Taquion Gluon**, donde quien lidera el área da y quita los accesos (también a un proveedor de afuera de `taquion.com.ar`). El CRM le pregunta a la base central «equipo» en cada ingreso y cada 15 minutos. Decisiones y límites: [`specs/2026-12-16-accesos-desde-gluon.md`](../../specs/2026-12-16-accesos-desde-gluon.md).

Son dos momentos distintos:

1. **Publicar** (pasos 1 a 5): deja todo conectado y **no cambia quién entra**. La lista de la pestaña Usuarios sigue mandando y se copia sola a Gluon.
2. **Pasar el control** (pasos 6 y 7): se hace en Gluon, cuando alguien revisó la lista. No hay que desplegar nada.

## Cómo funciona

```
ingreso ──► auth-cloudflare ──► Cloudflare (igual que antes)
              │ ¿está EQUIPO_DATABASE_URL?   no ──► decide usuario_crm, como siempre
              ▼ sí
            base central «equipo»: equipo.acceso_a('crm-comunidades', mail)
              │ central = false ──► decide usuario_crm, como siempre, y se le copia la lista (siembra)
              │ central = true  ──► decide la central; la fila de usuario_crm queda con el rol que dijo
              ▼
            sesión de Supabase ──► RLS por rol (db/031), que sigue mirando usuario_crm

cada 15 min: pg_cron ──► accesos-equipo ──► la central, por cada usuario ──► baja o cambio de rol en usuario_crm
```

- **La autorización de cada pedido no cambió**: la sigue haciendo la base con `mi_acceso()` y las políticas de `db/031`, mirando `usuario_crm`. Lo que cambia es quién escribe esa tabla.
- **Sin el secreto `EQUIPO_DATABASE_URL` todo esto está apagado**: no se abre ninguna conexión y nada se comporta distinto.
- La tabla completa de quién decide en cada caso está en el [README](../../README.md#accesos-desde-taquion-gluon).

## Qué nivel de Gluon es qué rol del CRM

| Nivel en Gluon | En el CRM | Qué puede hacer |
|---|---|---|
| `marketing` | Rol **Marketing** | Ve y edita todo, con plata y datos personales |
| `general` | Rol **General** | Ve Overview, Control_Comunidades y Atribución: solo conteos, sin plata ni datos personales, y no edita |
| `admin` | Rol **Marketing** + **administrador** | Lo de Marketing, más la pestaña Usuarios y guardar el menú predeterminado del equipo |

Cada persona tiene un solo nivel. Un nivel que el CRM no conoce no deja entrar.

## Antes de empezar

- La CLI de Supabase con sesión iniciada y el proyecto vinculado ([cómo](desplegar.md#usar-la-cli-de-supabase-windows)).
- La cadena de conexión del rol `equipo_plataformas` de la base «equipo» (por el pooler, en modo transacción). Es el rol que usan todas las plataformas y la tiene Tecnología en el gestor de contraseñas: **no está en ningún repo y no se pega en un chat**.
- La plataforma `crm-comunidades` tiene que figurar **activa** en Gluon (viene así). En una plataforma inactiva la siembra no agrega nada.

## Publicar

> Seguir el orden. Cada paso deja el CRM funcionando igual que antes; el que lo prende es el 4.

### 1. Fusionar la PR

Vercel publica el panel solo. No cambia nada a la vista: la pestaña Usuarios sigue igual hasta el paso 7.

### 2. Base: `077` (solo agrega)

Primero el ensayo con rollback, como con `030` y `031`. Desde la raíz del repo, en Git Bash:

```bash
( echo "begin;"; cat db/077_accesos_desde_gluon.sql
  echo "select (select count(*) from crm_comunidades_v2.acceso_central)::int as filas_de_estado,
    (select central_manda from crm_comunidades_v2.acceso_central) as central_manda,
    (select count(*) from pg_proc where pronamespace = 'crm_comunidades_v2'::regnamespace and proname in ('anotar_central', 'sincronizar_usuario_crm'))::int as funciones_nuevas,
    has_function_privilege('authenticated', 'crm_comunidades_v2.sincronizar_usuario_crm(text, text, boolean)', 'execute') as el_panel_sincroniza,
    has_table_privilege('authenticated', 'crm_comunidades_v2.acceso_central', 'select') as el_panel_lee_el_estado,
    has_table_privilege('service_role', 'crm_comunidades_v2.acceso_central', 'update') as la_clave_de_servicio_escribe_a_mano;"
  echo "rollback;" ) > ensayo_077.sql
supabase db query --linked -f ensayo_077.sql
```

Esperado: `filas_de_estado = 1`, `central_manda = false`, `funciones_nuevas = 2` y los tres últimos en `false`. Los valores salen de correr lo mismo sobre el Postgres local de `npm run test:db`. Borrar `ensayo_077.sql` después.

Aplicarla: `supabase db query --linked -f db/077_accesos_desde_gluon.sql`.

Crea la tabla `acceso_central` (una fila: qué contestó la central y cuándo) y las funciones `sincronizar_usuario_crm` y `anotar_central`, que solo puede ejecutar la clave de servicio. La pestaña Usuarios y el login siguen igual.

> **No cargues el secreto (paso 4) antes de este paso.** Sin `077` la función no puede leer si la central ya mandó y, ante la duda, no deja entrar a nadie nuevo cuando la central no responde.

### 3. Edge Functions

```bash
supabase functions deploy auth-cloudflare --use-api --no-verify-jwt
supabase functions deploy accesos-equipo --use-api --no-verify-jwt
```

`accesos-equipo` va sin verificar JWT porque el control lo hace la función: solo acepta la clave de servicio.

**Verificar:** entrar al CRM con una cuenta cualquiera. Tiene que andar como siempre: todavía no hay secreto, así que la función no le pregunta nada a nadie ni carga el cliente de Postgres. Si el login falla, volver a desplegar `auth-cloudflare` desde el commit anterior de `master` y avisar a Tecnología.

### 4. El secreto `EQUIPO_DATABASE_URL`

Supabase → *Edge Functions → Secrets* → nuevo secreto `EQUIPO_DATABASE_URL`, con la cadena de conexión de «Antes de empezar». Conviene cargarlo desde el panel de Supabase y no con `supabase secrets set`, para que el valor no quede en el historial de la terminal.

Desde acá cada ingreso le pregunta a la central. Como la plataforma todavía no está integrada en Gluon, la central contesta `central = false`: **sigue decidiendo la lista local**, y esa lista se le copia a Gluon. La función puede tardar unos minutos en tomar el secreto (hasta que vuelve a arrancar); si pasado ese rato la verificación de abajo no cambia, volver a desplegarla (paso 3).

**Verificar:** entrar al CRM y después, en el SQL Editor:

```sql
select central_manda, centralizado_en, ultima_respuesta_en, ultima_siembra_en, ultima_siembra_agregados, ultimo_error, ultimo_error_en
  from crm_comunidades_v2.acceso_central;
```

Esperado: `central_manda = false`, `ultima_siembra_en` de recién, `ultima_siembra_agregados` con la cantidad de usuarios del CRM (o menos, si alguno ya estaba en Gluon) y `ultimo_error` vacío. Si `ultimo_error` trae algo y `ultima_siembra_en` sigue vacía, la conexión no anda (contraseña, host o puerto): corregir el secreto. Mientras tanto nadie queda afuera, pero cada ingreso espera hasta 3 segundos a la central.

`ultimo_error` no se borra cuando la central vuelve a responder: es un error viejo si `ultimo_error_en` es anterior a `ultima_respuesta_en`.

### 5. La revisión cada 15 minutos: `078`

Usa `pg_cron`, `pg_net` y los dos secretos del Vault que ya usa la consulta programada de Meta (`db/075`). Comprobar que están:

```sql
select name from vault.decrypted_secrets where name in ('crm_service_role_key', 'crm_project_url');
```

Tienen que salir las dos filas. Si falta alguna, se crea como dice el encabezado de [`db/078`](../../db/078_accesos_reconciliacion_programada.sql) (la clave se pega directo en el SQL Editor, nunca en el código ni en un chat).

Aplicarla: `supabase db query --linked -f db/078_accesos_reconciliacion_programada.sql`. No necesita ensayo: crea una función y programa el trabajo.

**Verificar** (para no esperar 15 minutos, se puede disparar a mano):

```sql
select jobname, schedule, active from cron.job where jobname = 'accesos-equipo-reconciliar';   -- */15 * * * *
select crm_comunidades_v2.reconciliar_accesos_programado();                                     -- dispara una corrida ya
select status_code, content, error_msg from net._http_response order by created desc limit 3;   -- unos segundos después
```

Esperado: `200` y `{"ok":true,"estado":"sembrando","en_la_lista":…,"agregados":…}`. Las respuestas traen solo cantidades, nunca mails.

## Pasar el control

### 6. Revisar la lista en Gluon

Quien administra Gluon revisa ahí los accesos de la plataforma **CRM de Comunidades** (`crm-comunidades`) y los compara con la pestaña Usuarios del CRM. Mirar en especial:

- **Que no falte nadie que tenga que entrar.** Al pasar el control, quien no esté en Gluon pierde el acceso en menos de 15 minutos.
- **La siembra solo agrega.** Si después de la primera copia alguien cambió un rol o quitó a una persona en la pestaña Usuarios, ese cambio no viajó: hay que repetirlo en Gluon. Las altas nuevas sí viajan, en la corrida siguiente.
- **General + administrador.** En Gluon no existe ese nivel: esas personas se copian como `general` y dejan de ser administradoras. Si tienen que seguir administrando, subirlas a `admin` (que además les da el rol Marketing).
- **Personas que ya no trabajan en Taquion.** Aunque figuren en la lista, la central no deja entrar a quien no está vigente en el organigrama. Es lo esperado.
- Los tres administradores fijos también se copian (como `admin`), pero no dependen de Gluon: ver [más abajo](#los-administradores-fijos-acceso-de-emergencia).

### 7. Marcar la plataforma como integrada, en Gluon

Lo hace quien administra Gluon (en la base «equipo» es el campo `integrada` de la plataforma). No se toca nada del CRM. Desde ese momento:

- cada ingreso lo decide la central: entra quien tiene el acceso en Gluon, con ese nivel, sea del dominio que sea;
- en la corrida siguiente (15 minutos como mucho) el CRM da de baja a quien la central no permite y corrige los roles;
- la pestaña **Usuarios** pasa a solo lectura, con el aviso «Los accesos al CRM se administran desde Taquion Gluon», y la base rechaza cualquier alta, cambio o baja hecho desde el CRM.

**Verificar:**

```sql
select central_manda, centralizado_en, ultima_respuesta_en, ultima_reconciliacion_en, ultima_reconciliacion, ultimo_error, ultimo_error_en
  from crm_comunidades_v2.acceso_central;
```

Esperado: `central_manda = true`, `centralizado_en` con la hora en que el CRM lo vio por primera vez (el primer ingreso o la primera corrida después del pase) y en `ultima_reconciliacion` las cantidades (`revisados`, `bajas`, `cambios`, `sin_cambios`, `fijos`, `errores`). Las bajas y los cambios se ven con nombre en **Últimos cambios** de la pestaña Usuarios, hechos por «Taquion Gluon».

Si quedó afuera alguien que tenía que entrar: darle el acceso en Gluon. Entra en su próximo ingreso, sin tocar nada en el CRM.

Conviene avisarle al equipo con una [novedad](agregar-una-novedad.md): desde ese día los accesos se le piden a quien lidera el área.

## Los administradores fijos: acceso de emergencia

Los tres administradores fijos de `db/030` (`fijo = true` en `usuario_crm`) son el acceso de emergencia de Tecnología:

- entran con su fila local **aunque la central diga que no o no responda**;
- ni el ingreso ni la revisión de cada 15 minutos les cambian el rol ni los dan de baja;
- solo se cambian por SQL.

Existen para que un error en Gluon o un corte de la base central no deje al CRM sin nadie que pueda abrirlo. Cada ingreso de emergencia queda en el registro de la función `auth-cloudflare`.

## Proveedores de afuera de taquion.com.ar

Con la central mandando, el CRM deja entrar a cualquier mail que tenga el acceso en Gluon. Pero antes esa persona tiene que poder iniciar sesión en Cloudflare, y la política **CRM Comunidades - Acceso** solo admite cuentas `@taquion.com.ar`: hay que agregarle su mail (*Zero Trust → Controles de Access → Políticas → Incluir → Correos electrónicos*). Entra con el código por mail (One-time PIN), que la aplicación ya tiene habilitado.

## Si la central no responde

**Antes de pasar el control** no pasa nada: decide la lista local, como siempre. Cada ingreso espera hasta 3 segundos a la central.

**Después de pasar el control:**

- **No entra nadie nuevo**: ve «No pudimos verificar tu acceso. Probá en unos minutos.» Nunca se usa la lista local para dar un acceso que la central no confirmó.
- Quien ya está adentro sigue con el acceso que tenía, hasta que la central vuelva o venza su sesión (24 h).
- La revisión de cada 15 minutos no toca nada: nunca se da de baja a nadie por una falla.
- Los administradores fijos entran igual.

## Volver atrás

| Para… | Hacer |
|---|---|
| Devolverle el control al CRM y seguir conectados | En Gluon, sacarle la marca de integrada a la plataforma. En el ingreso o la corrida siguiente la pestaña Usuarios vuelve a ser editable y decide la lista local, tal como la dejó la última revisión |
| Frenar la revisión de cada 15 minutos | `select cron.unschedule('accesos-equipo-reconciliar');` |
| Apagar todo | Borrar el secreto `EQUIPO_DATABASE_URL`. Vuelve a decidir solo la lista local |
| Olvidar que la central mandó alguna vez | `update crm_comunidades_v2.acceso_central set central_manda = false, centralizado_en = null where id;` desde el SQL Editor |

La última fila hace falta en dos casos: si se borró el secreto con la central mandando (sin ella la pestaña Usuarios queda en solo lectura, porque nadie le avisa a la base que la central ya no manda), o si se devolvió el control al CRM y se quiere que, con la central caída, la lista local vuelva a decidir.

## Si algo falla

| Síntoma | Causa probable |
|---|---|
| «La cuenta … no tiene acceso al CRM. Los accesos se administran desde Taquion Gluon» | La central manda y ese mail no tiene acceso a `crm-comunidades` en Gluon, o la persona no está vigente en el organigrama |
| «No pudimos verificar tu acceso. Probá en unos minutos.» | La central no respondió y ya había mandado alguna vez. Ver `ultimo_error` en `acceso_central` y el registro de `auth-cloudflare` |
| Ese mismo mensaje apenas cargado el secreto | Se cargó el secreto sin aplicar `077` (paso 2) y la central no respondió |
| «No se pudo crear la sesión» con la central mandando | No se pudo escribir la fila local con lo que dijo la central (falta `077` o falló la base del CRM): esa persona no entra hasta que se pueda |
| `ultimo_error` dice «no se pudo cargar el cliente de Postgres» | La función no pudo cargar `npm:postgres`: avisar a Tecnología. Mientras tanto vale como una central que no responde |
| La corrida contesta `{"estado":"apagado"}` | Falta el secreto `EQUIPO_DATABASE_URL`, o la función todavía no lo tomó |
| La corrida contesta `503` y `{"estado":"sin_respuesta"}` | La central no respondió o la cadena de conexión está mal. No se tocó ningún usuario |
| La corrida contesta `500` y `{"estado":"error_local"}` | Falta aplicar `077` |
| La corrida contesta `401` | El secreto `crm_service_role_key` del Vault no es la clave de servicio del proyecto |
| `agregados` siempre en 0 y en Gluon no aparece nadie | La plataforma `crm-comunidades` está inactiva en Gluon, o ya está integrada |
| La pestaña Usuarios quedó en solo lectura y no debería | Ver «Volver atrás» |

Dónde mirar: `cron.job_run_details` (si el trabajo corrió), `net._http_response` (qué contestó la función), `crm_comunidades_v2.acceso_central` (lo último que quedó anotado) y el registro de cada función en Supabase → *Edge Functions*.

## Probar en local

- `npm test`: la tabla de decisión completa, el JSON de la siembra, la reconciliación, la conexión a la central (con un cliente de Postgres simulado) y el login de punta a punta con la central simulada.
- `npm run test:db`: `077` y `078` sobre un Postgres local (PGlite): quién puede ejecutar cada función, que la base rechaza los cambios cuando la central manda y que la RLS sigue lo que la central sincronizó.
