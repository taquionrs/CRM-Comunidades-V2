-- ============================================================================
-- PR — Cruces entre los grupos de un mismo cliente (Fase 5, parte 5a)
-- ============================================================================
-- cruces_grupos(cliente) devuelve un JSON con SOLO CANTIDADES (nunca datos de personas), calculado con las listas de miembros actuales:
--   grupos      → cada comunidad visible del cliente con sus integrantes actuales (los que no salieron)
--   cruces      → para cada par de grupos, cuántas personas están en LOS DOS a la vez
--   unicas      → personas distintas que están en algún grupo
--   en_varios   → personas que están en 2 o más grupos
-- Una persona es el teléfono de la lista (se une por los últimos 10 dígitos, igual que Contactos). Solo cruza grupos DEL MISMO cliente: no hay
-- cruces entre clientes (decisión de Juan). Las comunidades ocultas (canal oficial) quedan afuera. SOLO LEE.
-- Solo Marketing (o la clave de servicio). Aplicar después de 067. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.cruces_grupos(p_cliente uuid)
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
    raise exception 'Los cruces entre grupos son solo para el rol Marketing' using errcode = '42501';
  end if;

  with m as (
    select distinct co.id as comunidad_id, co.nombre, right(mc.telefono_id, 10) as persona
      from crm_comunidades_v2.miembro_comunidad mc
      join crm_comunidades_v2.comunidad co on co.id = mc.comunidad_id and co.cliente_id = mc.cliente_id
     where mc.cliente_id = p_cliente and mc.salio_en is null and not co.oculta
  ),
  g as (select comunidad_id, nombre, count(*)::int as miembros from m group by 1, 2),
  par as (
    select a.comunidad_id as a_id, b.comunidad_id as b_id, count(*)::int as personas
      from m a join m b on a.persona = b.persona and a.comunidad_id < b.comunidad_id
     group by 1, 2
  ),
  varios as (select persona from m group by persona having count(*) > 1)
  select jsonb_build_object(
           'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.comunidad_id, 'nombre', g.nombre, 'miembros', g.miembros) order by g.nombre) from g), '[]'::jsonb),
           'cruces', coalesce((select jsonb_agg(jsonb_build_object('a', par.a_id, 'b', par.b_id, 'personas', par.personas)) from par), '[]'::jsonb),
           'unicas', (select count(distinct persona) from m),
           'en_varios', (select count(*) from varios))
    into v_res;
  return v_res;
end;
$f$;

revoke all on function crm_comunidades_v2.cruces_grupos(uuid) from public, anon;
grant execute on function crm_comunidades_v2.cruces_grupos(uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.cruces_grupos(uuid) is
  'Cruces entre los grupos de un cliente, solo cantidades: integrantes actuales de cada grupo, personas que están en cada par de grupos, personas distintas y personas en 2 o más grupos. Solo Marketing. Solo lee.';
