-- ============================================================================
-- PR — Overview: "Miembros nuevos por semana, por comunidad"
-- ============================================================================
-- Cuenta, por comunidad y por semana (lunes a domingo, hora de Buenos Aires), cuántas personas entraron al grupo, según la fecha de
-- ingreso que tiene cada miembro en miembro_comunidad (la de ingreso al grupo si se conoce; si no, la del día de la carga).
-- Devuelve SOLO CONTEOS: no sale ningún teléfono (los números siguen protegidos, ver db/020). Las semanas sin ingresos devuelven 0,
-- así la tabla no tiene huecos. No cuenta las comunidades ocultas (db/047).
-- Cuenta los ingresos con fecha de esa semana, también de quienes salieron después (es "nuevos", no "saldo").
-- SOLO CAMBIOS ADITIVOS. Cualquier usuario del CRM (mismo criterio que entradas_flow_cliente, db/035). Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.miembros_nuevos_por_semana(p_cliente uuid, p_semanas int default 6)
returns table (comunidad_id uuid, nombre text, semana_inicio date, nuevos int)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_n int := greatest(1, least(coalesce(p_semanas, 6), 26));
  v_lunes date := date_trunc('week', (now() at time zone 'America/Argentina/Buenos_Aires'))::date;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_usuario_crm()) then
    raise exception 'Sin acceso al CRM' using errcode = '42501';
  end if;

  return query
  select c.id, c.nombre, s.semana::date,
         count(m.telefono_id)::int
    from crm_comunidades_v2.comunidad c
   cross join generate_series((v_lunes - (v_n - 1) * 7)::timestamp, v_lunes::timestamp, interval '7 days') as s(semana)
    left join crm_comunidades_v2.miembro_comunidad m
      on m.comunidad_id = c.id
     and m.fecha >= s.semana::date and m.fecha < s.semana::date + 7
   where c.cliente_id = p_cliente and not c.oculta
   group by c.id, c.nombre, s.semana
   order by c.nombre, s.semana;
end;
$f$;

revoke all on function crm_comunidades_v2.miembros_nuevos_por_semana(uuid, int) from public, anon;
grant execute on function crm_comunidades_v2.miembros_nuevos_por_semana(uuid, int) to authenticated, service_role;
comment on function crm_comunidades_v2.miembros_nuevos_por_semana(uuid, int) is
  'Miembros nuevos por comunidad y por semana (lunes a domingo, hora de Buenos Aires), desde la fecha de ingreso de miembro_comunidad. Solo conteos, sin teléfonos.';
