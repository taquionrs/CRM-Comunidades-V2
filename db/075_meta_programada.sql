-- ============================================================================
-- Meta Ads: consulta a Windsor programada cada 4 horas
-- ============================================================================
-- Hasta ahora Meta se actualizaba una vez por día (06:30, db/017) o cuando alguien tocaba «Traer de Meta ahora». Esta migración suma una consulta
-- automática cada 4 horas a la función meta-en-vivo, para los últimos 3 días (hoy y los 2 anteriores, que es lo que todavía cambia).
-- Cada corrida es UNA consulta a Windsor y queda en windsor_sync_log (se ve en «Consultas» y en Integraciones).
--
-- Antes de que funcione, una persona (Juan) guarda 2 datos en el Vault de Supabase, desde el SQL Editor (la clave NUNCA va en el código ni en el chat):
--   select vault.create_secret('<clave service_role del proyecto>', 'crm_service_role_key');
--   select vault.create_secret('https://<ref>.supabase.co', 'crm_project_url');
-- y tener desplegada la función: supabase functions deploy meta-en-vivo --use-api --no-verify-jwt
-- Si falta algo, la corrida avisa en cron.job_run_details y no hace nada más. Para frenarla: select cron.unschedule('meta-en-vivo-programado');
-- Aplicar después de 074. Idempotente. Para cambiar la frecuencia: volver a correr el cron.schedule de abajo con otro horario.
-- ============================================================================
create extension if not exists pg_cron;

create or replace function crm_comunidades_v2.meta_en_vivo_programado()
returns bigint
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_clave text;
  v_url   text;
  v_hoy   date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_id    bigint;
begin
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'Falta el Vault de Supabase: no se puede leer la clave de servicio';
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v_clave using 'crm_service_role_key';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v_url using 'crm_project_url';
  if coalesce(v_clave, '') = '' or coalesce(v_url, '') = '' then
    raise exception 'Faltan los secretos crm_service_role_key y crm_project_url en el Vault (ver db/075)';
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 120000)'
    into v_id
    using rtrim(v_url, '/') || '/functions/v1/meta-en-vivo',
          jsonb_build_object('Authorization', 'Bearer ' || v_clave, 'Content-Type', 'application/json'),
          jsonb_build_object('desde', (v_hoy - 2)::text, 'hasta', v_hoy::text);
  return v_id;
end;
$f$;
revoke all on function crm_comunidades_v2.meta_en_vivo_programado() from public, anon, authenticated;
grant execute on function crm_comunidades_v2.meta_en_vivo_programado() to service_role;
comment on function crm_comunidades_v2.meta_en_vivo_programado() is
  'Pide a la función meta-en-vivo (por pg_net) los últimos 3 días de Meta. La llama pg_cron cada 4 horas. Usa dos secretos del Vault (crm_service_role_key y crm_project_url). No es llamable desde el panel.';

select cron.unschedule(jobid) from cron.job where jobname = 'meta-en-vivo-programado';
select cron.schedule('meta-en-vivo-programado', '0 */4 * * *', $$select crm_comunidades_v2.meta_en_vivo_programado()$$);
