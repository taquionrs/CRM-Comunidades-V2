-- ============================================================================
-- PR — Resumen del CRM: crecimiento de la base de personas (Fase 2 del roadmap)
-- ============================================================================
-- resumen_crm(cliente, desde, hasta) devuelve en un JSON, calculado sobre Contactos (contactos_unificados, db/059):
--   contactos          → personas con su primera actividad hasta el último día del período
--   altas / altas_anterior → personas cuya PRIMERA actividad cae en el período / en el período anterior de igual largo
--                        (null si no se eligió "desde": no hay período anterior que comparar)
--   activos_30         → personas con alguna actividad en los 30 días que terminan en el último día del período
--   por_origen         → altas del período según su PRIMER origen (la misma regla del primer contacto que usa la atribución)
--   semanal            → altas por semana (lunes a domingo, hora de Argentina) y origen, dentro del período
--   acumulado          → total de personas al final de cada semana
--   calidad            → cuántas personas tienen teléfono, email, barrio donde viven y nombre
-- «Alta» = la primera vez que apareció en cualquier fuente (bot, Instagram, listas de miembros o formularios). Sin "desde" se toma desde la
-- primera alta; sin "hasta", hoy. SOLO LEE: no cambia la atribución ni ninguna métrica existente.
-- Marketing (o la clave de servicio). Aplicar después de 060. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.resumen_crm(p_cliente uuid, p_desde date default null, p_hasta date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_hoy   date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_hasta date;
  v_desde date;
  v_dias  int;
  v_min   date;
  v_ant_desde date;
  v_ant_hasta date;
  v_res   jsonb;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'El resumen del CRM es solo para el rol Marketing' using errcode = '42501';
  end if;

  v_hasta := coalesce(p_hasta, v_hoy);
  select min((c.primera_fecha at time zone 'America/Argentina/Buenos_Aires')::date) into v_min
    from crm_comunidades_v2.contactos_unificados(p_cliente, null, null, 20000) c;

  v_desde := coalesce(p_desde, v_min, v_hasta);
  if v_desde > v_hasta then v_desde := v_hasta; end if;
  v_dias := v_hasta - v_desde + 1;
  if p_desde is not null then
    v_ant_hasta := v_desde - 1;
    v_ant_desde := v_desde - v_dias;
  end if;

  with p as materialized (
    select (c.primera_fecha at time zone 'America/Argentina/Buenos_Aires')::date as alta,
           (c.ultima_fecha at time zone 'America/Argentina/Buenos_Aires')::date as ultima,
           c.primer_origen as origen,
           c.telefono ~ '^[0-9]+$' as telefono, c.email is not null as email, c.barrio_vive is not null as barrio, c.nombre is not null as nombre
      from crm_comunidades_v2.contactos_unificados(p_cliente, null, null, 20000) c
  )
  select jsonb_build_object(
    'desde', v_desde, 'hasta', v_hasta, 'dias', v_dias,
    'contactos', (select count(*) from p where alta <= v_hasta),
    'altas', (select count(*) from p where alta between v_desde and v_hasta),
    'altas_anterior', case when p_desde is null then null
                           else (select count(*) from p where alta between v_ant_desde and v_ant_hasta) end,
    'activos_30', (select count(*) from p where ultima between v_hasta - 29 and v_hasta and alta <= v_hasta),
    'por_origen', coalesce((select jsonb_agg(jsonb_build_object('origen', o, 'n', n) order by n desc, o)
                              from (select origen o, count(*) n from p where alta between v_desde and v_hasta group by origen) x), '[]'::jsonb),
    'semanal', coalesce((select jsonb_agg(jsonb_build_object('semana', s, 'origen', o, 'n', n) order by s, o)
                           from (select date_trunc('week', alta)::date s, origen o, count(*) n
                                   from p where alta between v_desde and v_hasta group by 1, 2) x), '[]'::jsonb),
    'acumulado', coalesce((select jsonb_agg(jsonb_build_object('semana', w, 'total', (select count(*) from p where alta <= least(w + 6, v_hasta))) order by w)
                             from (select g::date as w from generate_series(date_trunc('week', v_desde)::date, date_trunc('week', v_hasta)::date, interval '7 days') g) q), '[]'::jsonb),
    'calidad', (select jsonb_build_object('personas', count(*), 'con_telefono', count(*) filter (where telefono), 'con_email', count(*) filter (where email),
                                          'con_barrio', count(*) filter (where barrio), 'con_nombre', count(*) filter (where nombre))
                  from p where alta <= v_hasta)
  ) into v_res;
  return v_res;
end;
$f$;

revoke all on function crm_comunidades_v2.resumen_crm(uuid, date, date) from public, anon;
grant execute on function crm_comunidades_v2.resumen_crm(uuid, date, date) to authenticated, service_role;
comment on function crm_comunidades_v2.resumen_crm(uuid, date, date) is
  'Resumen del crecimiento de la base de personas (sobre Contactos): contactos, altas contra el período anterior, activos en 30 días, altas por primer origen y por semana, acumulado y calidad de datos (teléfono, email, barrio, nombre). Alta = primera actividad en cualquier fuente. Solo Marketing. Solo lee.';
