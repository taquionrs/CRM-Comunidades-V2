-- ============================================================================
-- Meta: carga automática cada hora (agregado) y una vez por hora también por anuncio
-- ============================================================================
-- Antes (db/075): el agregado de Meta se pedía cada 4 horas y el detalle POR ANUNCIO (video, Hook y Hold de la Vista general) solo
-- cuando alguien tocaba «Traer anuncios de Meta». Esta migración:
--   1. Pasa meta-en-vivo a cada hora, de 08:00 a 22:00 de Argentina (11–23 y 00–01 UTC). Fuera de ese horario no hay movimiento que ver.
--   2. Suma meta_anuncios_programado(): pide a la función meta-anuncios los últimos 3 días por anuncio, a los 20 minutos de cada hora
--      (así no coincide con meta-en-vivo y no choca con la pausa de 45 s entre consultas). Solo guarda los anuncios con regla en
--      comunidad_meta_origen, igual que el botón.
-- Usa los mismos 2 secretos del Vault de db/075 (crm_service_role_key y crm_project_url). Si faltan, la corrida avisa en cron.job_run_details.
-- Cada corrida queda en windsor_sync_log (se ve en «Consultas» y en Integraciones).
-- Para frenar:    select cron.unschedule('meta-anuncios-programado');  y/o  select cron.unschedule('meta-en-vivo-programado');
-- Para cambiar la frecuencia: volver a correr el cron.schedule de abajo con otro horario.
-- Aplicar después de 080. Idempotente.
-- ============================================================================
create extension if not exists pg_cron;

create or replace function crm_comunidades_v2.meta_anuncios_programado()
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
  execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 150000)'
    into v_id
    using rtrim(v_url, '/') || '/functions/v1/meta-anuncios',
          jsonb_build_object('Authorization', 'Bearer ' || v_clave, 'Content-Type', 'application/json'),
          jsonb_build_object('desde', (v_hoy - 2)::text, 'hasta', v_hoy::text);
  return v_id;
end;
$f$;
revoke all on function crm_comunidades_v2.meta_anuncios_programado() from public, anon, authenticated;
grant execute on function crm_comunidades_v2.meta_anuncios_programado() to service_role;
comment on function crm_comunidades_v2.meta_anuncios_programado() is
  'Pide a la función meta-anuncios (por pg_net) los últimos 3 días de Meta por anuncio. La llama pg_cron una vez por hora, de 08 a 22 h de Argentina. Usa los secretos del Vault crm_service_role_key y crm_project_url. No es llamable desde el panel.';

-- El agregado pasa de cada 4 horas a cada hora, de 08 a 22 h de Argentina (UTC-3).
select cron.unschedule(jobid) from cron.job where jobname = 'meta-en-vivo-programado';
select cron.schedule('meta-en-vivo-programado', '0 0,1,11-23 * * *', $$select crm_comunidades_v2.meta_en_vivo_programado()$$);

select cron.unschedule(jobid) from cron.job where jobname = 'meta-anuncios-programado';
select cron.schedule('meta-anuncios-programado', '20 0,1,11-23 * * *', $$select crm_comunidades_v2.meta_anuncios_programado()$$);
