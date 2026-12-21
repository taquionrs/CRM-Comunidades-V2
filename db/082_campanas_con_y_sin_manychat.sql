-- 082 — Campañas "con ManyChat" y "sin ManyChat" (paso previo de Control_Comunidades)
--
-- Pedido (2026-12-21): las campañas que mandan a la gente a un flow de ManyChat tienen que estar separadas de las que no tienen ese canal de fondo
-- (interacción, alcance, visitas al perfil). Antes todo lo que "cuenta" se mezclaba en los mismos costos por mensaje, por miembro y de cobertura.
--
--   comunidad_meta_origen.canal   'manychat' | 'sin_manychat' | NULL (sin clasificar). Es una marca más de la regla; no cambia a qué comunidad apunta.
--   _canal_regla(...)             canal de la regla que gana para una campaña y conjunto (la de conjunto gana sobre la de toda la campaña).
--   campanas_windsor              devuelve además el canal de cada campaña.
--   guardar_regla_campana         recibe p_canal. "Sin ManyChat" es siempre una campaña GLOBAL del cliente (no se reparte entre comunidades).
--   metricas_globales_cliente     lo "sin ManyChat" ya no entra en la fila "Campañas globales" ni en los totales del cliente.
--   desglose_campanas             solo lo que no es "sin ManyChat" (esto va en su propio bloque).
--   campanas_sin_manychat         el bloque aparte: una fila por campaña, con inversión, clics en el enlace, CTR y costo por clic.
--
-- NO SE DESCONFIGURA NADA:
--   * La sincronización con Windsor (_windsor_aplicar) no se toca: el gasto se sigue guardando igual que hoy.
--   * Las reglas que hoy cuentan en una comunidad visible (o son globales) pasan a "manychat" y se comportan igual que antes.
--   * Las que apuntan a una comunidad oculta (la campaña INTE, que hoy cae en "Cortado en Jarrito (general)") y las que no cuentan quedan "sin clasificar":
--     siguen como están hasta que alguien las clasifique desde el panel.
--   * Mientras ninguna regla sea "sin_manychat", todas las funciones devuelven exactamente lo mismo que antes.
-- Aplicar después de 081. Idempotente.

alter table crm_comunidades_v2.comunidad_meta_origen add column if not exists canal text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'comunidad_meta_origen_canal_check') then
    alter table crm_comunidades_v2.comunidad_meta_origen
      add constraint comunidad_meta_origen_canal_check check (canal is null or canal in ('manychat', 'sin_manychat'));
  end if;
end $$;
comment on column crm_comunidades_v2.comunidad_meta_origen.canal is
  'manychat = el anuncio lleva a un flow de ManyChat (suma a comunidades, costo por mensaje, por miembro y cobertura). sin_manychat = no hay flow detrás: va a un bloque aparte, siempre global del cliente. NULL = sin clasificar (se comporta como antes).';

-- Lo que ya estaba configurado y funcionando como campaña de comunidad o global queda "con ManyChat". Lo que cae en una comunidad oculta, o no cuenta, queda sin clasificar.
update crm_comunidades_v2.comunidad_meta_origen o
   set canal = 'manychat'
 where o.canal is null
   and o.cuenta
   and (o.comunidad_id is null
        or exists (select 1 from crm_comunidades_v2.comunidad co where co.id = o.comunidad_id and not co.oculta));

-- Canal de la regla que gana para una campaña y conjunto. Mismo criterio que la sincronización: la regla del conjunto gana sobre la de toda la campaña.
-- Si la regla ganadora no cuenta, devuelve NULL (esa campaña no suma en ningún lado).
create or replace function crm_comunidades_v2._canal_regla(p_cliente uuid, p_campana text, p_adset text)
returns text
language sql
stable
set search_path = crm_comunidades_v2, public
as $f$
  select case when r.cuenta then r.canal end
    from (
      select o.cuenta, o.canal
        from crm_comunidades_v2.comunidad_meta_origen o
       where o.cliente_id = p_cliente
         and crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(p_campana)
         and (o.adset_nombre is null or crm_comunidades_v2.normalizar_nombre(o.adset_nombre) = crm_comunidades_v2.normalizar_nombre(p_adset))
       order by (o.adset_nombre is null)
       limit 1) r;
$f$;
revoke all on function crm_comunidades_v2._canal_regla(uuid, text, text) from public, anon;
grant execute on function crm_comunidades_v2._canal_regla(uuid, text, text) to authenticated, service_role;

-- Todas las campañas y conjuntos de Windsor con su estado y su canal (se agrega `canal` al final).
drop function if exists crm_comunidades_v2.campanas_windsor(int, text);
create function crm_comunidades_v2.campanas_windsor(p_dias int default 90, p_tabla text default 'windsor_raw.facebook_ads')
returns table (
  campana text, adset text, cuenta_id text,
  gasto numeric, conversaciones bigint, clics bigint, impresiones bigint,
  desde date, hasta date, dias int,
  regla_id uuid, alcance text, cliente_id uuid, cliente_nombre text, comunidad_id uuid, comunidad_nombre text,
  cuenta boolean, motivo text, canal text
)
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $$
begin
  perform crm_comunidades_v2._exigir_marketing();
  perform crm_comunidades_v2._windsor_normalizar(p_tabla);
  return query
  select n.campana, n.adset, max(n.cuenta_id),
         round(sum(n.inversion), 2), sum(n.conversaciones)::bigint, sum(n.clics)::bigint, sum(n.impresiones)::bigint,
         min(n.fecha), max(n.fecha), count(distinct n.fecha)::int,
         r.id,
         case when r.id is null then null when r.adset_nombre is null then 'campana' else 'conjunto' end,
         r.cliente_id, cl.nombre, r.comunidad_id, co.nombre, r.cuenta, r.motivo_exclusion, r.canal
    from _windsor_norm n
    left join lateral (
      select o.* from crm_comunidades_v2.comunidad_meta_origen o
       where crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(n.campana)
         and (o.adset_nombre is null or crm_comunidades_v2.normalizar_nombre(o.adset_nombre) = crm_comunidades_v2.normalizar_nombre(n.adset))
       order by (o.adset_nombre is null)
       limit 1) r on true
    left join crm_comunidades_v2.cliente cl on cl.id = r.cliente_id
    left join crm_comunidades_v2.comunidad co on co.id = r.comunidad_id
   where n.fecha >= current_date - greatest(coalesce(p_dias, 90), 1)
   group by n.campana, n.adset, r.id, r.adset_nombre, r.cliente_id, cl.nombre, r.comunidad_id, co.nombre, r.cuenta, r.motivo_exclusion, r.canal
   order by 4 desc, 1, 2;
end;
$$;
revoke all on function crm_comunidades_v2.campanas_windsor(int, text) from public, anon;
grant execute on function crm_comunidades_v2.campanas_windsor(int, text) to authenticated, service_role;
comment on function crm_comunidades_v2.campanas_windsor(int, text) is
  'Campañas y conjuntos de anuncios que llegan de Windsor (últimos N días) con su gasto, estado (cuenta / no cuenta / sin asignar) y canal (manychat / sin_manychat / sin clasificar). Una campaña sin regla NO suma. Solo Marketing.';

-- guardar_regla_campana con canal. La firma cambia (se suma p_canal): se reemplaza la anterior.
--   p_canal 'sin_manychat' solo vale con la acción 'cuenta_global': una campaña sin flow detrás no se reparte entre comunidades.
--   Sin p_canal (panel viejo) queda igual que antes: la regla no se marca (sin clasificar).
drop function if exists crm_comunidades_v2.guardar_regla_campana(text, text, text, uuid, text, text, uuid);
drop function if exists crm_comunidades_v2.guardar_regla_campana(text, text, text, uuid, text, text, uuid, text);
create function crm_comunidades_v2.guardar_regla_campana(
  p_campana text, p_adset text, p_accion text, p_comunidad uuid default null, p_motivo text default null, p_por text default null,
  p_cliente uuid default null, p_canal text default null)
returns void
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $$
declare
  v_camp text := btrim(coalesce(p_campana, ''));
  v_adset text := nullif(btrim(coalesce(p_adset, '')), '');
  v_canal text := nullif(btrim(coalesce(p_canal, '')), '');
  v_cli uuid; v_dest text; v_antes jsonb; v_despues jsonb := '[]'::jsonb; v_amplia record; v_n int;
  v_motivo text := coalesce(nullif(btrim(p_motivo), ''), 'Marcada como "no cuenta" desde el panel');
begin
  perform crm_comunidades_v2._exigir_marketing();
  if v_camp = '' then raise exception 'Falta el nombre de la campaña'; end if;
  if p_accion not in ('cuenta', 'cuenta_global', 'no_cuenta', 'sin_asignar') then raise exception 'Acción inválida (cuenta, cuenta_global, no_cuenta o sin_asignar)'; end if;
  if v_canal is not null and v_canal not in ('manychat', 'sin_manychat') then raise exception 'Canal inválido (manychat o sin_manychat)'; end if;
  if v_canal = 'sin_manychat' and p_accion <> 'cuenta_global' then
    raise exception 'Una campaña sin ManyChat va siempre a un bloque aparte del cliente (campaña global), no a una comunidad';
  end if;

  -- Solo se puede clasificar algo que realmente llega de Windsor.
  perform crm_comunidades_v2._windsor_normalizar('windsor_raw.facebook_ads');
  if not exists (select 1 from _windsor_norm n
                  where crm_comunidades_v2.normalizar_nombre(n.campana) = crm_comunidades_v2.normalizar_nombre(v_camp)
                    and (v_adset is null or crm_comunidades_v2.normalizar_nombre(n.adset) = crm_comunidades_v2.normalizar_nombre(v_adset))) then
    raise exception 'Esa campaña o conjunto no existe en los datos de Windsor';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('comunidad_id', o.comunidad_id, 'cuenta', o.cuenta, 'canal', o.canal)), '[]'::jsonb) into v_antes
    from crm_comunidades_v2.comunidad_meta_origen o
   where crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(v_camp)
     and coalesce(crm_comunidades_v2.normalizar_nombre(o.adset_nombre), '') = coalesce(crm_comunidades_v2.normalizar_nombre(v_adset), '');

  if p_accion = 'cuenta' then
    if p_comunidad is null then raise exception 'Elegí la comunidad en la que cuenta'; end if;
    select co.cliente_id, cl.nombre || ' / ' || co.nombre into v_cli, v_dest
      from crm_comunidades_v2.comunidad co join crm_comunidades_v2.cliente cl on cl.id = co.cliente_id where co.id = p_comunidad;
    if v_cli is null then raise exception 'La comunidad no existe'; end if;
    delete from crm_comunidades_v2.comunidad_meta_origen o
     where crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(v_camp)
       and coalesce(crm_comunidades_v2.normalizar_nombre(o.adset_nombre), '') = coalesce(crm_comunidades_v2.normalizar_nombre(v_adset), '');
    insert into crm_comunidades_v2.comunidad_meta_origen (cliente_id, comunidad_id, campana_nombre, adset_nombre, cuenta, motivo_exclusion, canal)
    values (v_cli, p_comunidad, v_camp, v_adset, true, null, v_canal);
    v_despues := jsonb_build_array(jsonb_build_object('comunidad_id', p_comunidad, 'cuenta', true, 'canal', v_canal));

  elsif p_accion = 'cuenta_global' then
    if p_cliente is null then raise exception 'Elegí el cliente al que pertenece la campaña global'; end if;
    select cl.id, cl.nombre || case when v_canal = 'sin_manychat' then ' / campañas sin ManyChat' else ' / campañas globales (sin comunidad)' end
      into v_cli, v_dest from crm_comunidades_v2.cliente cl where cl.id = p_cliente;
    if v_cli is null then raise exception 'El cliente no existe'; end if;
    delete from crm_comunidades_v2.comunidad_meta_origen o
     where crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(v_camp)
       and coalesce(crm_comunidades_v2.normalizar_nombre(o.adset_nombre), '') = coalesce(crm_comunidades_v2.normalizar_nombre(v_adset), '');
    insert into crm_comunidades_v2.comunidad_meta_origen (cliente_id, comunidad_id, campana_nombre, adset_nombre, cuenta, motivo_exclusion, canal)
    values (v_cli, null, v_camp, v_adset, true, null, v_canal);
    v_despues := jsonb_build_array(jsonb_build_object('cliente_id', v_cli, 'global', true, 'cuenta', true, 'canal', v_canal));

  elsif p_accion = 'no_cuenta' then
    update crm_comunidades_v2.comunidad_meta_origen o
       set cuenta = false, motivo_exclusion = v_motivo
     where crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(v_camp)
       and coalesce(crm_comunidades_v2.normalizar_nombre(o.adset_nombre), '') = coalesce(crm_comunidades_v2.normalizar_nombre(v_adset), '');
    get diagnostics v_n = row_count;
    if v_n = 0 and v_adset is not null then
      select o.* into v_amplia from crm_comunidades_v2.comunidad_meta_origen o
       where crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(v_camp) and o.adset_nombre is null limit 1;
      if found and v_amplia.cuenta then
        insert into crm_comunidades_v2.comunidad_meta_origen (cliente_id, comunidad_id, campana_nombre, adset_nombre, cuenta, motivo_exclusion, canal)
        values (v_amplia.cliente_id, v_amplia.comunidad_id, v_camp, v_adset, false, v_motivo, v_amplia.canal);
        v_n := 1;
      end if;
    end if;
    if v_n > 0 then v_despues := jsonb_build_array(jsonb_build_object('cuenta', false)); end if;

  else
    delete from crm_comunidades_v2.comunidad_meta_origen o
     where crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(v_camp)
       and coalesce(crm_comunidades_v2.normalizar_nombre(o.adset_nombre), '') = coalesce(crm_comunidades_v2.normalizar_nombre(v_adset), '');
  end if;

  insert into crm_comunidades_v2.campania_regla_historial (cambiado_por, campana, adset, accion, destino, antes, despues)
  values (left(nullif(btrim(p_por), ''), 80), v_camp, v_adset, p_accion, v_dest, v_antes, v_despues);
end;
$$;
revoke all on function crm_comunidades_v2.guardar_regla_campana(text, text, text, uuid, text, text, uuid, text) from public, anon;
grant execute on function crm_comunidades_v2.guardar_regla_campana(text, text, text, uuid, text, text, uuid, text) to authenticated, service_role;

-- Lo global de un cliente en un período, SIN lo que es "sin ManyChat" (esas campañas tienen su propio bloque). Sin reglas "sin_manychat" devuelve lo mismo que antes.
drop function if exists crm_comunidades_v2.metricas_globales_cliente(uuid, date, date);
create function crm_comunidades_v2.metricas_globales_cliente(p_cliente uuid, p_desde date default null, p_hasta date default null)
returns table (inversion numeric, conversaciones_meta bigint, impresiones bigint, clics bigint, leads_meta bigint,
               clics_enlace bigint, impresiones_enlace bigint, inversion_enlace numeric)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  return query
  with a as (select crm_comunidades_v2.es_usuario_crm() as ok, crm_comunidades_v2.es_marketing() as mk),
  gg as (
    select coalesce(sum(g.inversion), 0) as inv, coalesce(sum(g.conversaciones_meta), 0) as conv, coalesce(sum(g.impresiones), 0) as imp,
           coalesce(sum(g.clics), 0) as clk, coalesce(sum(g.leads_meta), 0) as leads,
           sum(g.clics_enlace) as lc,
           sum(g.impresiones) filter (where g.clics_enlace is not null) as imp_lc,
           sum(g.inversion) filter (where g.clics_enlace is not null) as inv_lc
      from crm_comunidades_v2.meta_ads_metrica_global g
     where g.cliente_id = p_cliente and (p_desde is null or g.fecha >= p_desde) and (p_hasta is null or g.fecha <= p_hasta)
  ),
  s as (
    select coalesce(sum(d.inversion), 0) as inv, coalesce(sum(d.conversaciones), 0) as conv, coalesce(sum(d.impresiones), 0) as imp,
           coalesce(sum(d.clics), 0) as clk, coalesce(sum(d.leads), 0) as leads,
           coalesce(sum(d.clics_enlace), 0) as lc,
           coalesce(sum(d.impresiones) filter (where d.clics_enlace is not null), 0) as imp_lc,
           coalesce(sum(d.inversion) filter (where d.clics_enlace is not null), 0) as inv_lc
      from crm_comunidades_v2.ads_campana_dia d
     where d.cliente_id = p_cliente and d.comunidad_id is null
       and (p_desde is null or d.fecha >= p_desde) and (p_hasta is null or d.fecha <= p_hasta)
       and crm_comunidades_v2._canal_regla(d.cliente_id, d.campana, d.adset) = 'sin_manychat'
  )
  select case when a.mk then greatest(gg.inv - s.inv, 0) end,
         greatest(gg.conv - s.conv, 0)::bigint, greatest(gg.imp - s.imp, 0)::bigint, greatest(gg.clk - s.clk, 0)::bigint, greatest(gg.leads - s.leads, 0)::bigint,
         case when gg.lc is null then null else greatest(gg.lc - s.lc, 0)::bigint end,
         case when gg.imp_lc is null then null else greatest(gg.imp_lc - s.imp_lc, 0)::bigint end,
         case when a.mk then (case when gg.inv_lc is null then null else greatest(gg.inv_lc - s.inv_lc, 0) end) end
    from a, gg, s
   where a.ok;
end;
$f$;
revoke all on function crm_comunidades_v2.metricas_globales_cliente(uuid, date, date) from public, anon;
grant execute on function crm_comunidades_v2.metricas_globales_cliente(uuid, date, date) to authenticated, service_role;
comment on function crm_comunidades_v2.metricas_globales_cliente(uuid, date, date) is
  'Gasto y resultados de las campañas globales CON ManyChat de un cliente en un período (las "sin ManyChat" van aparte, ver campanas_sin_manychat). Solo conteos para el rol General; la inversión solo para Marketing.';

-- Desglose por campaña: sin lo "sin ManyChat". Mismas columnas que db/037.
drop function if exists crm_comunidades_v2.desglose_campanas(uuid, date, date, uuid);
create function crm_comunidades_v2.desglose_campanas(p_cliente uuid, p_desde date default null, p_hasta date default null, p_comunidad uuid default null)
returns table (medio text, campana text, adset text, comunidad_id uuid, comunidad_nombre text,
               inversion numeric, conversaciones bigint, impresiones bigint, clics bigint, leads bigint, dias int, clics_enlace bigint,
               impresiones_enlace bigint)
language sql
stable
set search_path = crm_comunidades_v2, public
as $f$
  select crm_comunidades_v2._exigir_marketing();
  select d.medio, d.campana, d.adset, d.comunidad_id, coalesce(co.nombre, 'Campañas globales (sin comunidad)'),
         round(sum(d.inversion), 2), sum(d.conversaciones)::bigint, sum(d.impresiones)::bigint, sum(d.clics)::bigint, sum(d.leads)::bigint,
         count(distinct d.fecha)::int, sum(d.clics_enlace)::bigint,
         coalesce(sum(d.impresiones) filter (where d.clics_enlace is not null), 0)::bigint
    from crm_comunidades_v2.ads_campana_dia d
    left join crm_comunidades_v2.comunidad co on co.id = d.comunidad_id
   where d.cliente_id = p_cliente
     and (p_desde is null or d.fecha >= p_desde)
     and (p_hasta is null or d.fecha <= p_hasta)
     and (p_comunidad is null or d.comunidad_id = p_comunidad)
     and coalesce(crm_comunidades_v2._canal_regla(d.cliente_id, d.campana, d.adset), '') <> 'sin_manychat'
   group by d.medio, d.campana, d.adset, d.comunidad_id, co.nombre
   order by 6 desc, 1, 2, 3;
$f$;
revoke all on function crm_comunidades_v2.desglose_campanas(uuid, date, date, uuid) from public, anon;
grant execute on function crm_comunidades_v2.desglose_campanas(uuid, date, date, uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.desglose_campanas(uuid, date, date, uuid) is
  'Desglose por medio, campaña y conjunto de las campañas que cuentan CON ManyChat (o sin clasificar). Las "sin ManyChat" van en campanas_sin_manychat. Solo Marketing.';

-- El bloque aparte de Control_Comunidades: una fila por campaña "sin ManyChat" del cliente en el período. Sin costo por mensaje ni por miembro: no hay flow que cuente entradas.
create or replace function crm_comunidades_v2.campanas_sin_manychat(p_cliente uuid, p_desde date default null, p_hasta date default null)
returns table (campana text, conjuntos int, inversion numeric, conversaciones bigint, impresiones bigint, clics bigint,
               clics_enlace bigint, impresiones_enlace bigint, inversion_enlace numeric, primer_dia date, ultimo_dia date, dias int)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  return query
  with a as (select crm_comunidades_v2.es_usuario_crm() as ok, crm_comunidades_v2.es_marketing() as mk)
  select d.campana, count(distinct d.adset)::int,
         case when a.mk then round(sum(d.inversion), 2) end,
         sum(d.conversaciones)::bigint, sum(d.impresiones)::bigint, sum(d.clics)::bigint,
         sum(d.clics_enlace)::bigint,
         (sum(d.impresiones) filter (where d.clics_enlace is not null))::bigint,
         case when a.mk then sum(d.inversion) filter (where d.clics_enlace is not null) end,
         min(d.fecha), max(d.fecha), count(distinct d.fecha)::int
    from a
    join crm_comunidades_v2.ads_campana_dia d on a.ok and d.cliente_id = p_cliente
     and (p_desde is null or d.fecha >= p_desde) and (p_hasta is null or d.fecha <= p_hasta)
     and crm_comunidades_v2._canal_regla(d.cliente_id, d.campana, d.adset) = 'sin_manychat'
   group by d.campana, a.mk
   order by 3 desc nulls last, 1;
end;
$f$;
revoke all on function crm_comunidades_v2.campanas_sin_manychat(uuid, date, date) from public, anon;
grant execute on function crm_comunidades_v2.campanas_sin_manychat(uuid, date, date) to authenticated, service_role;
comment on function crm_comunidades_v2.campanas_sin_manychat(uuid, date, date) is
  'Campañas "sin ManyChat" de un cliente en un período (bloque aparte de Control_Comunidades): inversión, clics en el enlace e impresiones. La inversión solo para Marketing.';
