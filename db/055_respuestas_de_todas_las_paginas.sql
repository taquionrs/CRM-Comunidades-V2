-- ============================================================================
-- PR — Respuestas de formularios: ver las de TODAS las páginas y borrar una respuesta (migración desde Norte-KPI)
-- ============================================================================
-- Hasta ahora el CRM mostraba solo las respuestas de las páginas asignadas a un cliente (db/052 y db/054). Las de las páginas que no son
-- un cliente del CRM (La Escapada, El Enjambre, La Comunidad) solo se veían en Norte-KPI. Para poder sacar Personas y Respuestas de
-- Norte-KPI sin perder visibilidad, se suman dos funciones. SOLO CAMBIOS ADITIVOS: no se cambia ni se borra nada existente.
--
--   respuestas_formularios_todas(desde, hasta, limite)  → lo mismo que respuestas_formularios, de todas las páginas. SOLO LEE.
--   borrar_respuesta_formulario(id)                      → borra UNA respuesta de landings.form_submissions (lo que hoy hace Norte-KPI
--                                                          con forms_delete). Es irreversible: la pantalla pide confirmar.
-- Ambas: solo Marketing (o la clave de servicio). Sin el esquema landings (otro ambiente) devuelven vacío / 0.
-- Aplicar después de 054. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.respuestas_formularios_todas(
  p_desde   date default null,
  p_hasta   date default null,
  p_limite  int  default 1000
)
returns table (id uuid, creado_en timestamptz, landing text, form_id text, form_name text, answers jsonb,
               utm_source text, utm_medium text, utm_campaign text, utm_content text, referrer text,
               device text, country text, crm text)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Las respuestas de formularios son solo para el rol Marketing' using errcode = '42501';
  end if;

  if to_regclass('landings.form_submissions') is null then
    return;
  end if;

  return query
    select f.id, f.created_at, f.landing, f.form_id, f.form_name, f.answers,
           f.utm_source, f.utm_medium, f.utm_campaign, f.utm_content, f.referrer, f.device, f.country, f.crm
      from landings.form_submissions f
     where (p_desde is null or (f.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= p_desde)
       and (p_hasta is null or (f.created_at at time zone 'America/Argentina/Buenos_Aires')::date <= p_hasta)
     order by f.created_at desc, f.id desc
     limit least(greatest(coalesce(p_limite, 1000), 1), 20000);
end;
$f$;

revoke all on function crm_comunidades_v2.respuestas_formularios_todas(date, date, int) from public, anon;
grant execute on function crm_comunidades_v2.respuestas_formularios_todas(date, date, int) to authenticated, service_role;
comment on function crm_comunidades_v2.respuestas_formularios_todas(date, date, int) is
  'Respuestas de los formularios de TODAS las páginas (landings.form_submissions), de la más nueva a la más vieja, con el período en fechas de Argentina. Solo Marketing. Solo lee.';

create or replace function crm_comunidades_v2.borrar_respuesta_formulario(p_id uuid)
returns int
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_n int := 0;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Borrar respuestas de formularios es solo para el rol Marketing' using errcode = '42501';
  end if;

  if p_id is null or to_regclass('landings.form_submissions') is null then
    return 0;
  end if;

  delete from landings.form_submissions where id = p_id;
  get diagnostics v_n = row_count;
  return v_n;
end;
$f$;

revoke all on function crm_comunidades_v2.borrar_respuesta_formulario(uuid) from public, anon;
grant execute on function crm_comunidades_v2.borrar_respuesta_formulario(uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.borrar_respuesta_formulario(uuid) is
  'Borra UNA respuesta de formulario (landings.form_submissions) por su id. Irreversible. Solo Marketing. Devuelve cuántas filas borró (0 o 1).';
