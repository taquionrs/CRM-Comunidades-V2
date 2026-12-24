-- 092 — Las visitas que parecen robots no cuentan en el embudo ni en la tabla de eventos de las landings.
-- Cambia eventos_landing_cliente y embudo_cliente (db/080) para leer de _eventos_sin_robots. No borra ni modifica ningún evento.
-- Aplicar después de 091. Idempotente.
set search_path = crm_comunidades_v2, public;

-- Los eventos de las landings de un cliente en el período, sin los visitantes que parecen robots: TODOS sus eventos desde EE. UU.,
-- en computadora, sin etiquetas utm_ ni página de origen (la misma regla que Pulso → Web, lib/web/robots.ts). Los eventos sin persona
-- identificada no se tocan. Es plpgsql para que exista aunque el esquema landings todavía no esté.
create or replace function crm_comunidades_v2._eventos_sin_robots(p_cliente uuid, p_desde date, p_hasta date)
returns table (client text, event text, target text, visitor_id text)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  return query execute $q$
    with ev as (
      select e.client, e.event, e.target, e.visitor_id,
             coalesce(nullif(e.visitor_id, ''), nullif(e.session_id, '')) as persona,
             coalesce(e.country = 'US' and e.device = 'desktop' and coalesce(e.utm_source, '') = '' and coalesce(e.utm_medium, '') = ''
                      and coalesce(e.utm_campaign, '') = '' and coalesce(e.referrer, '') = '', false) as sospechoso
        from landings.events e
        join crm_comunidades_v2.landing_cliente lc on lc.landing = e.client
       where lc.cliente_id = $1
         and ($2 is null or (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= $2)
         and ($3 is null or (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date <= $3)
    ),
    robots as (select ev.persona from ev where ev.persona is not null group by ev.persona having bool_and(ev.sospechoso))
    select ev.client::text, ev.event::text, ev.target::text, ev.visitor_id::text
      from ev where ev.persona is null or ev.persona not in (select robots.persona from robots)$q$
    using p_cliente, p_desde, p_hasta;
end;
$f$;
revoke all on function crm_comunidades_v2._eventos_sin_robots(uuid, date, date) from public, anon, authenticated;

drop function if exists crm_comunidades_v2.eventos_landing_cliente(uuid, date, date);
create function crm_comunidades_v2.eventos_landing_cliente(p_cliente uuid, p_desde date default null, p_hasta date default null)
returns table (landing text, evento text, destino text, eventos bigint, visitantes bigint)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Los eventos de las landings son solo para el rol Marketing' using errcode = '42501';
  end if;
  if to_regclass('landings.events') is null then return; end if;
  -- Consulta dinámica: la función existe aunque el esquema landings todavía no esté.
  return query execute $q$
    select e.client, e.event, e.target, count(*)::bigint, count(distinct e.visitor_id)::bigint
      from crm_comunidades_v2._eventos_sin_robots($1, $2, $3) e
     group by e.client, e.event, e.target
     order by e.client, e.event, e.target$q$
    using p_cliente, p_desde, p_hasta;
end;
$f$;
revoke all on function crm_comunidades_v2.eventos_landing_cliente(uuid, date, date) from public, anon;
grant execute on function crm_comunidades_v2.eventos_landing_cliente(uuid, date, date) to authenticated, service_role;
comment on function crm_comunidades_v2.eventos_landing_cliente(uuid, date, date) is
  'Conteo de eventos de las landings de un cliente (landings.events, emparejado con landing_cliente): eventos y visitantes distintos por landing, evento y destino. Solo Marketing.';

drop function if exists crm_comunidades_v2.embudo_cliente(uuid, date, date);
create function crm_comunidades_v2.embudo_cliente(p_cliente uuid, p_desde date default null, p_hasta date default null)
returns table (orden integer, etiqueta text, fuente text, valor bigint, nota text, origen text)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_vis bigint; v_form bigint; v_wa bigint;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'El embudo es solo para el rol Marketing' using errcode = '42501';
  end if;
  -- Eventos de las landings: consulta dinámica para que la función exista aunque el esquema landings todavía no esté (null = sin dato).
  if to_regclass('landings.events') is not null then
    execute $q$
      select count(distinct e.visitor_id) filter (where e.event = 'pageview'),
             count(*) filter (where e.event = 'form_submit'),
             count(*) filter (where e.event = 'whatsapp_click')
        from crm_comunidades_v2._eventos_sin_robots($1, $2, $3) e$q$
      into v_vis, v_form, v_wa using p_cliente, p_desde, p_hasta;
  end if;
  return query
  with primeros as (
    select distinct on (x.telefono_id) x.telefono_id, x.recibido_en
      from crm_comunidades_v2.evento_crudo x where x.cliente_id = p_cliente order by x.telefono_id, x.recibido_en asc
  )
  select p.orden, p.etiqueta, p.fuente,
         (case p.fuente
            when 'landing_visitas'     then v_vis
            when 'landing_formularios' then v_form
            when 'landing_whatsapp'    then v_wa
            when 'manychat_entradas'   then (select count(*) from primeros pr
                                              where (p_desde is null or (pr.recibido_en at time zone 'America/Argentina/Buenos_Aires')::date >= p_desde)
                                                and (p_hasta is null or (pr.recibido_en at time zone 'America/Argentina/Buenos_Aires')::date <= p_hasta))
            when 'meta_seguidores'     then (select sum(m.seguidores_ig) from crm_comunidades_v2.meta_ads_anuncio_metrica m
                                              where m.cliente_id = p_cliente
                                                and (p_desde is null or m.fecha >= p_desde) and (p_hasta is null or m.fecha <= p_hasta))
            when 'miembros_finales'    then (select sum(co.miembros_finales) from crm_comunidades_v2.comunidad co where co.cliente_id = p_cliente and not co.oculta)
          end)::bigint,
         p.nota,
         case p.fuente
           when 'landing_visitas' then 'Landing (landings.events)' when 'landing_formularios' then 'Landing (landings.events)'
           when 'landing_whatsapp' then 'Landing (landings.events)' when 'manychat_entradas' then 'ManyChat (Data_Cruda)'
           when 'meta_seguidores' then 'Meta, por Windsor' when 'miembros_finales' then 'Cargas de listas de miembros'
         end
    from crm_comunidades_v2.cliente_embudo p
   where p.cliente_id = p_cliente
   order by p.orden;
end;
$f$;
revoke all on function crm_comunidades_v2.embudo_cliente(uuid, date, date) from public, anon;
grant execute on function crm_comunidades_v2.embudo_cliente(uuid, date, date) to authenticated, service_role;
comment on function crm_comunidades_v2.embudo_cliente(uuid, date, date) is
  'Embudo del cliente: cada paso de cliente_embudo con su valor en el período y la fuente del dato (landing, ManyChat, Meta o cargas de miembros). null = la fuente no tiene dato. Solo Marketing.';
