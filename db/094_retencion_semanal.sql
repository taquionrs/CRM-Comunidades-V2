-- 094 — Retención semanal por comunidad, persona por persona (usa el registro de db/093 y el conteo automático).
--
-- De las personas que estaban en el grupo un lunes, cuántas siguen el lunes siguiente.
--   Quien entra durante la semana no cuenta en esa semana. Quien sale y vuelve dentro de la misma semana cuenta como retenido.
--   cerrada     hubo conteo válido los dos lunes
--   parcial     la semana no terminó (o todavía no llegó el conteo del lunes de cierre, que es hoy)
--   incompleta  faltó el conteo (o frenó el grupo) alguno de los dos lunes: no se muestra un porcentaje
-- La primera semana de cada comunidad arranca en su primer lunes con conteo cargado. Devuelve solo cantidades, sin teléfonos.
-- Solo agrega una función. Aplicar después de 093. Idempotente.
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.retencion_semanal(p_cliente uuid, p_semanas int default 8, p_hoy date default null)
returns table (comunidad_id uuid, nombre text, semana_inicio date, base int, siguen int, estado text)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_hoy date := coalesce(p_hoy, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
  v_n int := greatest(1, least(coalesce(p_semanas, 8), 26));
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_usuario_crm()) then
    raise exception 'Sin acceso al CRM' using errcode = '42501';
  end if;

  return query
  with conteos as (   -- días con conteo válido y cargado, por comunidad
    select c.id as com, (r.recibido_en at time zone 'America/Argentina/Buenos_Aires')::date as dia
      from crm_comunidades_v2.conteo_automatico_registro r
     cross join lateral jsonb_array_elements(coalesce(r.detalle->'grupos', '[]'::jsonb)) g
      join crm_comunidades_v2.cliente cl on cl.nombre = g->>'cliente'
      join crm_comunidades_v2.comunidad c on c.cliente_id = cl.id and c.nombre = g->>'comunidad'
     where r.modo = 'carga' and g->>'estado' <> 'frenada' and c.cliente_id = p_cliente and not c.oculta
     group by 1, 2
  ),
  inicio as (select k.com, min(k.dia) as desde from conteos k where extract(isodow from k.dia) = 1 group by k.com),
  semanas as (
    select i.com, s::date as lunes
      from inicio i
     cross join lateral generate_series(i.desde::timestamp, (v_hoy - 1)::timestamp, interval '7 days') s
  ),
  recortadas as (
    select s.com, s.lunes from (
      select sm.com, sm.lunes, row_number() over (partition by sm.com order by sm.lunes desc) as k from semanas sm
    ) s where s.k <= v_n
  )
  select c.id, c.nombre, s.lunes, x.base, x.siguen,
         case
           when not exists (select 1 from conteos k where k.com = c.id and k.dia = s.lunes) then 'incompleta'
           when exists (select 1 from conteos k where k.com = c.id and k.dia = s.lunes + 7) then 'cerrada'
           when v_hoy <= s.lunes + 7 then 'parcial'
           else 'incompleta'
         end
    from recortadas s
    join crm_comunidades_v2.comunidad c on c.id = s.com
   cross join lateral (
      select count(*)::int as base,
             count(*) filter (where (
               select m.tipo from crm_comunidades_v2.miembro_movimiento m
                where m.comunidad_id = c.id and m.telefono_id = e.telefono_id and m.fecha <= least(s.lunes + 7, v_hoy)
                order by m.id desc limit 1) = 'entrada')::int as siguen
        from (
          select distinct on (m.telefono_id) m.telefono_id, m.tipo
            from crm_comunidades_v2.miembro_movimiento m
           where m.comunidad_id = c.id and m.fecha <= s.lunes
           order by m.telefono_id, m.id desc
        ) e
       where e.tipo = 'entrada'
   ) x
   order by c.nombre, s.lunes;
end;
$f$;

revoke all on function crm_comunidades_v2.retencion_semanal(uuid, int, date) from public, anon;
grant execute on function crm_comunidades_v2.retencion_semanal(uuid, int, date) to authenticated, service_role;
comment on function crm_comunidades_v2.retencion_semanal(uuid, int, date) is
  'Retención semanal por comunidad: de quienes estaban un lunes, cuántos siguen el lunes siguiente. Solo cantidades.';
