-- ============================================================================
-- Accesos del CRM desde Taquion Gluon, parte 2 de 2: la reconciliación programada (cada 15 minutos)
-- Ref: specs/2026-12-16-accesos-desde-gluon.md · paso a paso: docs/how-to/pasar-los-accesos-a-gluon.md
-- ============================================================================
-- La autorización de cada pedido mira la tabla local usuario_crm (mi_acceso(), db/030). Cuando los accesos se administran en Gluon,
-- esa tabla se pone al día en cada ingreso; pero a quien le quitan el acceso y tiene el CRM abierto le seguiría andando hasta que venza
-- la sesión (24 h). Esta migración programa una revisión cada 15 minutos: llama a la función accesos-equipo, que le pregunta a la base
-- central por cada usuario local y da de baja (o le cambia el rol) a quien corresponda. Mientras la central todavía no manda, la misma
-- corrida le copia la lista local (la siembra).
--
-- Usa lo mismo que la consulta programada de Meta (db/075): pg_cron + pg_net y dos secretos del Vault que ya existen si db/075 funciona
-- (crm_service_role_key y crm_project_url). Si faltan, una persona los guarda desde el SQL Editor (la clave NUNCA va en el código ni
-- en el chat):
--   select vault.create_secret('<clave service_role del proyecto>', 'crm_service_role_key');
--   select vault.create_secret('https://<ref>.supabase.co', 'crm_project_url');
--
-- ES EL ÚLTIMO PASO: aplicar después de db/077 y con la función desplegada (supabase functions deploy accesos-equipo --use-api
-- --no-verify-jwt). Antes no rompe nada, pero cada corrida queda con error en net._http_response.
-- Sin el secreto EQUIPO_DATABASE_URL la función contesta «apagado» y no hace nada.
-- Cómo le fue a cada corrida: select * from cron.job_run_details order by start_time desc limit 5;  (el pedido)
--                             select status_code, content from net._http_response order by created desc limit 5;  (la respuesta)
--                             select * from crm_comunidades_v2.acceso_central;  (lo último que quedó anotado)
-- Para frenarla: select cron.unschedule('accesos-equipo-reconciliar');
-- Aplicar después de 077. Idempotente. Para cambiar la frecuencia: volver a correr el cron.schedule de abajo con otro horario.
-- ============================================================================
create extension if not exists pg_cron;

create or replace function crm_comunidades_v2.reconciliar_accesos_programado()
returns bigint
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_clave text;
  v_url   text;
  v_id    bigint;
begin
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'Falta el Vault de Supabase: no se puede leer la clave de servicio';
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v_clave using 'crm_service_role_key';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v_url using 'crm_project_url';
  if coalesce(v_clave, '') = '' or coalesce(v_url, '') = '' then
    raise exception 'Faltan los secretos crm_service_role_key y crm_project_url en el Vault (ver db/078)';
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 60000)'
    into v_id
    using rtrim(v_url, '/') || '/functions/v1/accesos-equipo',
          jsonb_build_object('Authorization', 'Bearer ' || v_clave, 'Content-Type', 'application/json'),
          '{}'::jsonb;
  return v_id;
end;
$f$;
revoke all on function crm_comunidades_v2.reconciliar_accesos_programado() from public, anon, authenticated;
grant execute on function crm_comunidades_v2.reconciliar_accesos_programado() to service_role;
comment on function crm_comunidades_v2.reconciliar_accesos_programado() is
  'Pide a la función accesos-equipo (por pg_net) que reconcilie los usuarios del CRM con la base central «equipo» (Taquion Gluon): baja o cambio de rol de quien corresponda, o la siembra si la central todavía no manda. La llama pg_cron cada 15 minutos. Usa dos secretos del Vault (crm_service_role_key y crm_project_url). No es llamable desde el panel.';

select cron.unschedule(jobid) from cron.job where jobname = 'accesos-equipo-reconciliar';
select cron.schedule('accesos-equipo-reconciliar', '*/15 * * * *', $$select crm_comunidades_v2.reconciliar_accesos_programado()$$);
