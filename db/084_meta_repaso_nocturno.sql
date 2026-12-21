-- ============================================================================
-- Meta: repaso nocturno de los últimos 14 días (que los datos lleguen siempre, sin depender de nadie)
-- ============================================================================
-- Problema (21/12): la carga diaria que hace Windsor por su cuenta a windsor_raw.facebook_ads se frenó el 7/12 y nadie se enteró; las
-- corridas por hora (db/081) solo miran los últimos 3 días, así que los días 7 al 16/12 quedaron vacíos hasta que se rellenaron a mano.
-- Esta migración suma un repaso cada noche que vuelve a pedir a Windsor los últimos 14 días, agregado y por anuncio, con las mismas
-- funciones de siempre (meta-en-vivo y meta-anuncios). Así:
--   · un día que no llegó (Windsor caído, límite de consultas, cambio de reglas) se rellena solo a la noche siguiente;
--   · las conversaciones que Meta corrige después (ventana de atribución de 7 días) quedan al día;
--   · ya no depende de la tabla cruda diaria de Windsor, que puede frenarse sin avisar.
-- Corre a las 03:30 (agregado) y 03:50 (por anuncio) de Argentina = 06:30 y 06:50 UTC, fuera del horario de las corridas por hora.
-- Usa los mismos 2 secretos del Vault de db/075. Si faltan, avisa en cron.job_run_details. Cada corrida queda en windsor_sync_log.
-- Para frenar:  select cron.unschedule('meta-repaso-en-vivo');  y/o  select cron.unschedule('meta-repaso-anuncios');
-- Aplicar después de 083. Idempotente.
-- ============================================================================
create extension if not exists pg_cron;

create or replace function crm_comunidades_v2.meta_repaso_programado(p_funcion text)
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
  if p_funcion not in ('meta-en-vivo', 'meta-anuncios') then
    raise exception 'Función no permitida: %', p_funcion;
  end if;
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
    using rtrim(v_url, '/') || '/functions/v1/' || p_funcion,
          jsonb_build_object('Authorization', 'Bearer ' || v_clave, 'Content-Type', 'application/json'),
          jsonb_build_object('desde', (v_hoy - 13)::text, 'hasta', v_hoy::text);
  return v_id;
end;
$f$;
revoke all on function crm_comunidades_v2.meta_repaso_programado(text) from public, anon, authenticated;
grant execute on function crm_comunidades_v2.meta_repaso_programado(text) to service_role;
comment on function crm_comunidades_v2.meta_repaso_programado(text) is
  'Repaso nocturno: pide a meta-en-vivo o a meta-anuncios (por pg_net) los últimos 14 días de Meta. Lo llama pg_cron a las 03:30 y 03:50 de Argentina. Usa los secretos del Vault crm_service_role_key y crm_project_url. No es llamable desde el panel.';

select cron.unschedule(jobid) from cron.job where jobname = 'meta-repaso-en-vivo';
select cron.schedule('meta-repaso-en-vivo', '30 6 * * *', $$select crm_comunidades_v2.meta_repaso_programado('meta-en-vivo')$$);

select cron.unschedule(jobid) from cron.job where jobname = 'meta-repaso-anuncios';
select cron.schedule('meta-repaso-anuncios', '50 6 * * *', $$select crm_comunidades_v2.meta_repaso_programado('meta-anuncios')$$);
