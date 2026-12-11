-- ============================================================================
-- PR — Mapa de grupos por barrio (Fase 5, parte 5c)
-- ============================================================================
-- mapa_grupos(cliente, hoy) devuelve un JSON con SOLO CANTIDADES para dibujar el mapa de CABA con un grupo por zona:
--   grupos[] → una entrada por comunidad visible: id, nombre, miembros (integrantes actuales, sin quienes salieron),
--              en_otros (cuántos de ellos están también en otro grupo del mismo cliente) y por_etapa (cuántos hay en cada etapa, según db/064).
-- La zona del mapa sale del NOMBRE del grupo (cada grupo es un barrio), eso lo resuelve la pantalla. Nunca devuelve nombres ni teléfonos.
-- Solo cruza grupos DEL MISMO cliente; las comunidades ocultas quedan afuera. SOLO LEE. Solo Marketing (o la clave de servicio).
-- Aplicar después de 068 (usa personas_etapa de 064). Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.mapa_grupos(p_cliente uuid, p_hoy date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_res jsonb;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'El mapa de grupos es solo para el rol Marketing' using errcode = '42501';
  end if;

  with m as (
    select distinct co.id as comunidad_id, co.nombre, right(mc.telefono_id, 10) as persona
      from crm_comunidades_v2.miembro_comunidad mc
      join crm_comunidades_v2.comunidad co on co.id = mc.comunidad_id and co.cliente_id = mc.cliente_id
     where mc.cliente_id = p_cliente and mc.salio_en is null and not co.oculta
  ),
  et as (select pe.persona_clave, pe.etapa from crm_comunidades_v2.personas_etapa(p_cliente, p_hoy) pe),
  mm as (
    select m.comunidad_id, m.nombre, m.persona,
           coalesce(et.etapa, 'contacto') as etapa,
           (select count(*) from m x where x.persona = m.persona) > 1 as en_varios
      from m left join et on et.persona_clave = m.persona
  ),
  por_etapa as (
    select comunidad_id, jsonb_object_agg(etapa, n) as e
      from (select comunidad_id, etapa, count(*)::int as n from mm group by 1, 2) s group by 1
  )
  select jsonb_build_object('grupos', coalesce(jsonb_agg(jsonb_build_object(
           'id', g.comunidad_id, 'nombre', g.nombre, 'miembros', g.miembros, 'en_otros', g.en_otros,
           'por_etapa', coalesce(pe.e, '{}'::jsonb)) order by g.nombre), '[]'::jsonb))
    into v_res
    from (select comunidad_id, nombre, count(*)::int as miembros, count(*) filter (where en_varios)::int as en_otros from mm group by 1, 2) g
    left join por_etapa pe on pe.comunidad_id = g.comunidad_id;
  return v_res;
end;
$f$;

revoke all on function crm_comunidades_v2.mapa_grupos(uuid, date) from public, anon;
grant execute on function crm_comunidades_v2.mapa_grupos(uuid, date) to authenticated, service_role;
comment on function crm_comunidades_v2.mapa_grupos(uuid, date) is
  'Para el mapa de CABA: por cada grupo del cliente, integrantes actuales, cuántos están también en otro grupo y su reparto por etapa. Solo cantidades. Solo Marketing. Solo lee.';
