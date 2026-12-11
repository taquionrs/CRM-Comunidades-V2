-- ============================================================================
-- PR — Intereses de las personas (Fase 5, parte 5b)
-- ============================================================================
-- Los INTERESES son lo que le gusta hacer a la persona (música, gastronomía, plazas y paseos…). Los declara ella misma en un formulario con el
-- campo estándar «Intereses» (opcional, hoy NO está en ningún formulario: se agrega a mano desde el editor de formularios de Norte-KPI).
-- Esta migración deja la base lista y la lectura en el CRM; no toca ningún camino de carga existente:
--   usuario_curado.intereses       → columna NUEVA (lista de textos, vacía por defecto). La completa la función de altas de las landings
--                                    (migración aparte en Landing-taquion): suma los intereses nuevos a los que ya había, sin borrar ninguno.
--   intereses_personas(cliente)    → una fila por persona con intereses: persona_clave (misma clave que Contactos) e intereses. Solo lee.
--   resumen_intereses(cliente)     → cuántas personas declararon cada interés. Solo cantidades. Solo lee.
-- Solo Marketing (o la clave de servicio). Aplicar después de 069. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

alter table crm_comunidades_v2.usuario_curado add column if not exists intereses text[] not null default '{}';
comment on column crm_comunidades_v2.usuario_curado.intereses is
  'Intereses que la persona declaró en un formulario (campo estándar «Intereses»). Lista vacía = no los declaró. Las altas de las landings los suman, no los pisan.';

create or replace function crm_comunidades_v2.intereses_personas(p_cliente uuid)
returns table (persona_clave text, intereses text[])
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Los intereses son solo para el rol Marketing' using errcode = '42501';
  end if;
  return query
    select x.k, array_agg(distinct x.i order by x.i)
      from (select case when u.telefono_id ~ '^[0-9]+$' then right(u.telefono_id, 10) else u.telefono_id end as k, i
              from crm_comunidades_v2.usuario_curado u, unnest(u.intereses) as i
             where u.cliente_id = p_cliente and btrim(i) <> '') x
     group by x.k;
end;
$f$;

create or replace function crm_comunidades_v2.resumen_intereses(p_cliente uuid)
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
    raise exception 'Los intereses son solo para el rol Marketing' using errcode = '42501';
  end if;
  with p as (
    select distinct case when u.telefono_id ~ '^[0-9]+$' then right(u.telefono_id, 10) else u.telefono_id end as persona, i as interes
      from crm_comunidades_v2.usuario_curado u, unnest(u.intereses) as i
     where u.cliente_id = p_cliente and btrim(i) <> ''
  )
  select jsonb_build_object(
           'personas', (select count(distinct persona) from p),
           'por_interes', coalesce((select jsonb_agg(jsonb_build_object('interes', interes, 'personas', n) order by n desc, interes)
                                      from (select interes, count(*)::int as n from p group by interes) s), '[]'::jsonb))
    into v_res;
  return v_res;
end;
$f$;

revoke all on function crm_comunidades_v2.intereses_personas(uuid) from public, anon;
revoke all on function crm_comunidades_v2.resumen_intereses(uuid) from public, anon;
grant execute on function crm_comunidades_v2.intereses_personas(uuid) to authenticated, service_role;
grant execute on function crm_comunidades_v2.resumen_intereses(uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.intereses_personas(uuid) is
  'Una fila por persona con los intereses que declaró (misma clave que Contactos). Solo Marketing. Solo lee.';
comment on function crm_comunidades_v2.resumen_intereses(uuid) is
  'Cuántas personas declararon cada interés (solo cantidades) y cuántas declararon alguno. Solo Marketing. Solo lee.';
