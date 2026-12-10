-- ============================================================================
-- PR — Encuentros anotados en el CRM: lista de encuentros publicados (migración desde Norte-KPI, fase 3)
-- ============================================================================
-- Los encuentros se CARGAN y publican en Norte-KPI (decisión de Juan, 9/12): quedan en landings.content_versions, dentro del contenido de
-- cada página, bajo la clave reservada '__encuentros'. Las anotaciones llegan como respuestas del formulario oculto 'enc-<id>' y ya se
-- leen con respuestas_formularios_todas (db/055). Esta función SOLO LEE: devuelve, por página, los encuentros de su última publicación.
-- SOLO CAMBIOS ADITIVOS. Solo Marketing (o clave de servicio). Sin el esquema landings devuelve vacío. Idempotente. Aplicar después de 055.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.encuentros_publicados()
returns table (landing text, encuentros jsonb)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Los encuentros son solo para el rol Marketing' using errcode = '42501';
  end if;

  if to_regclass('landings.content_versions') is null then
    return;
  end if;

  return query
    select c.landing, c.state->'__encuentros'
      from (select distinct on (v.landing) v.landing, v.state
              from landings.content_versions v
             order by v.landing, v.created_at desc) c
     where jsonb_typeof(c.state->'__encuentros') = 'array'
       and jsonb_array_length(c.state->'__encuentros') > 0
     order by c.landing;
end;
$f$;

revoke all on function crm_comunidades_v2.encuentros_publicados() from public, anon;
grant execute on function crm_comunidades_v2.encuentros_publicados() to authenticated, service_role;
comment on function crm_comunidades_v2.encuentros_publicados() is
  'Encuentros publicados por página (clave __encuentros de la última versión de landings.content_versions). Solo lee. Solo Marketing.';
