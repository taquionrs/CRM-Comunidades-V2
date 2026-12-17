-- ============================================================================
-- db/080 — Eventos de las landings en el CRM y embudo por cliente
-- ============================================================================
-- Las landings guardan sus eventos en landings.events (pageview, scroll, click, whatsapp_click, form_submit…), con el nombre interno de la
-- landing en la columna client. Hasta hoy el CRM solo leía de ahí los envíos rechazados (db/053), emparejando client = cliente.slug.
-- Esta migración:
--  1) landing_cliente: a qué cliente pertenece cada landing o home (por ejemplo «cortado-home» es del cliente Cortado en Jarrito).
--  2) cliente_embudo: los pasos del embudo de cada cliente, en orden, cada uno con su FUENTE. Cada cliente maneja su propia lógica.
--  3) eventos_landing_cliente: conteos de eventos de las landings del cliente (eventos y visitantes distintos).
--  4) embudo_cliente: el valor de cada paso en el período, con la fuente.
-- Lo que la landing NO ve: el ingreso real al grupo de WhatsApp. La landing solo ve el clic en «unirme» (whatsapp_click); el ingreso lo
-- cuentan ManyChat (clic en el grupo / entradas) y las cargas de listas de miembros.
-- Solo lectura sobre landings.events. Solo Marketing. Idempotente.

create table if not exists crm_comunidades_v2.landing_cliente (
  landing    text primary key,
  cliente_id uuid not null references crm_comunidades_v2.cliente (id) on delete cascade
);
alter table crm_comunidades_v2.landing_cliente enable row level security;
revoke all on crm_comunidades_v2.landing_cliente from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.landing_cliente to service_role;
comment on table crm_comunidades_v2.landing_cliente is 'Nombre interno de cada landing o home (landings.events.client) y el cliente del CRM al que pertenece.';

insert into crm_comunidades_v2.landing_cliente (landing, cliente_id)
select v.landing, c.id
  from (values ('cortado-en-jarrito', 'cortado-en-jarrito'), ('cortado-home', 'cortado-en-jarrito'), ('el-enjambre', 'el-enjambre'),
               ('la-comunidad', 'la-comunidad'), ('la-escapada', 'la-escapada'), ('todo-un-pais', 'todo-un-pais')) as v(landing, slug)
  join crm_comunidades_v2.cliente c on c.slug = v.slug
on conflict (landing) do nothing;

create table if not exists crm_comunidades_v2.cliente_embudo (
  cliente_id uuid not null references crm_comunidades_v2.cliente (id) on delete cascade,
  orden      integer not null check (orden > 0),
  etiqueta   text not null,
  fuente     text not null check (fuente in ('landing_visitas', 'landing_formularios', 'landing_whatsapp', 'manychat_entradas', 'meta_seguidores', 'miembros_finales')),
  nota       text,
  primary key (cliente_id, orden)
);
alter table crm_comunidades_v2.cliente_embudo enable row level security;
revoke all on crm_comunidades_v2.cliente_embudo from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.cliente_embudo to service_role;
comment on table crm_comunidades_v2.cliente_embudo is 'Pasos del embudo de cada cliente, en orden, con la fuente de cada número. Cada cliente tiene su propia lógica.';

insert into crm_comunidades_v2.cliente_embudo (cliente_id, orden, etiqueta, fuente, nota)
select c.id, p.orden, p.etiqueta, p.fuente, p.nota
  from (values
    ('cortado-en-jarrito', 1, 'Visitas a la landing', 'landing_visitas', 'Personas distintas que abrieron la landing (landings.events)'),
    ('cortado-en-jarrito', 2, 'Clics para unirse por WhatsApp', 'landing_whatsapp', 'Clic en «unirme» en la landing. No es el ingreso al grupo'),
    ('cortado-en-jarrito', 3, 'Entradas al flow', 'manychat_entradas', 'Personas que entraron al flow de ManyChat'),
    ('cortado-en-jarrito', 4, 'Miembros en los grupos', 'miembros_finales', 'Ingreso real al grupo: lo cuentan ManyChat y las cargas de listas de miembros'),
    ('todo-un-pais', 1, 'Entradas al flow', 'manychat_entradas', 'Personas que entraron al flow de ManyChat'),
    ('todo-un-pais', 2, 'Miembros en los grupos', 'miembros_finales', 'Ingreso real al grupo: lo cuentan ManyChat y las cargas de listas de miembros'),
    ('el-enjambre', 1, 'Visitas a la landing', 'landing_visitas', 'Personas distintas que abrieron la landing (landings.events)'),
    ('el-enjambre', 2, 'Formularios enviados', 'landing_formularios', 'Formularios guardados desde la landing'),
    ('el-enjambre', 3, 'Seguidores nuevos en Instagram', 'meta_seguidores', 'Seguidores que Meta atribuye a los anuncios'),
    ('la-comunidad', 1, 'Visitas a la landing', 'landing_visitas', 'Personas distintas que abrieron la landing (landings.events)'),
    ('la-comunidad', 2, 'Formularios enviados', 'landing_formularios', 'Formularios guardados desde la landing'),
    ('la-comunidad', 3, 'Seguidores nuevos en Instagram', 'meta_seguidores', 'Seguidores que Meta atribuye a los anuncios'),
    ('la-escapada', 1, 'Visitas a la landing', 'landing_visitas', 'Personas distintas que abrieron la landing (landings.events)'),
    ('la-escapada', 2, 'Formularios enviados', 'landing_formularios', 'Formularios guardados desde la landing (encuesta y nominar)'),
    ('la-escapada', 3, 'Seguidores nuevos en Instagram', 'meta_seguidores', 'Seguidores que Meta atribuye a los anuncios')
  ) as p(slug, orden, etiqueta, fuente, nota)
  join crm_comunidades_v2.cliente c on c.slug = p.slug
on conflict (cliente_id, orden) do nothing;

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
      from landings.events e
      join crm_comunidades_v2.landing_cliente lc on lc.landing = e.client
     where lc.cliente_id = $1
       and ($2 is null or (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= $2)
       and ($3 is null or (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date <= $3)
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
        from landings.events e
        join crm_comunidades_v2.landing_cliente lc on lc.landing = e.client
       where lc.cliente_id = $1
         and ($2 is null or (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= $2)
         and ($3 is null or (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date <= $3)$q$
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
