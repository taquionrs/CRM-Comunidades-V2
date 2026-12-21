-- ============================================================================
-- db/085 — El detalle por anuncio también guarda las campañas globales (sin comunidad), p. ej. la campaña de interacción de Cortado
-- ============================================================================
-- Contexto (21/12/2026): la campaña TQN_AON_META_CON_INTE_MANUAL_CORTADO_EN_JARRITO pasó a ser una regla global ("sin ManyChat", sin comunidad)
-- y db/083 hizo que meta_anuncios_aplicar la salteara, porque meta_ads_anuncio_metrica.comunidad_id era obligatorio. Resultado: Cortado dejaba de
-- tener Hook y Hold por anuncio de esa campaña. Esta migración:
--   1. permite comunidad_id vacío en meta_ads_anuncio_metrica (la clave foránea compuesta solo se exige cuando hay comunidad);
--   2. meta_anuncios_aplicar vuelve a guardar los anuncios de campañas globales (IDÉNTICA a db/083 salvo ese filtro);
--   3. video_por_anuncio los devuelve con la zona «Campaña global (sin comunidad)» en vez de descartarlos (join izquierdo).
-- Sin efecto en el gasto por comunidad: la suma por comunidad (meta_anuncios_cuadre) sigue contando solo anuncios con comunidad, y el catálogo
-- de códigos (ZONA-NN) sigue registrando solo anuncios con comunidad. Aplicar después de 084. Idempotente.
-- ============================================================================
alter table crm_comunidades_v2.meta_ads_anuncio_metrica alter column comunidad_id drop not null;

create or replace function crm_comunidades_v2.meta_anuncios_aplicar(p_filas jsonb, p_desde date, p_hasta date)
returns table (filas_origen int, filas_asignadas int, registros_escritos int, filas_sin_comunidad int,
               gasto_sin_comunidad numeric, filas_sin_anuncio int)
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $$
declare
  v_origen int; v_asig int; v_escritos int := 0; v_sin int; v_gasto numeric; v_sin_ad int; v_excl int; v_gasto_excl numeric;
begin
  if p_desde is null or p_hasta is null or p_desde > p_hasta then raise exception 'El rango de fechas no es válido'; end if;
  if p_hasta - p_desde > 30 then raise exception 'El rango máximo es de 31 días'; end if;
  if p_hasta > current_date then raise exception 'No se pueden pedir fechas futuras'; end if;
  if jsonb_typeof(p_filas) is distinct from 'array' then raise exception 'Las filas de Windsor tienen que ser una lista'; end if;
  if jsonb_array_length(p_filas) > 100000 then raise exception 'Demasiadas filas (máximo 100.000)'; end if;
  if exists (select 1 from crm_comunidades_v2.windsor_sync_log l
              where l.tabla like 'windsor_raw.anuncios%' and l.corrida_en > clock_timestamp() - interval '45 seconds') then
    raise exception 'Esperá un momento: ya se consultó Windsor hace instantes';
  end if;

  drop table if exists _anu_norm;
  create temp table _anu_norm on commit drop as
  select row_number() over () as rn,
         left(x.d, 10)::date as fecha,
         nullif(btrim(x.account_id), '') as cuenta_id,
         btrim(coalesce(x.campaign, '')) as campana,
         btrim(coalesce(x.adset_name, '')) as adset,
         nullif(btrim(coalesce(x.ad_id, '')), '') as ad_id,
         btrim(coalesce(x.ad_name, '')) as ad_nombre,
         coalesce(nullif(x.spend, ''), '0')::numeric as inversion,
         round(coalesce(nullif(x.impressions, ''), '0')::numeric)::int as impresiones,
         round(coalesce(nullif(x.clicks, ''), '0')::numeric)::int as clics,
         case when nullif(x.lc, '') is null then null else round(x.lc::numeric)::int end as clics_enlace,
         round(coalesce(nullif(x.conv, ''), '0')::numeric)::int as conversaciones,
         case when nullif(x.reach, '') is null then null else round(x.reach::numeric)::int end as alcance,
         case when nullif(x.v3, '') is null then null else round(x.v3::numeric)::int end as reproducciones_3s,
         case when nullif(x.tp, '') is null then null else round(x.tp::numeric)::int end as thruplays,
         case when nullif(x.pv, '') is null then null else round(x.pv::numeric)::int end as visitas_perfil,
         case when nullif(x.fol, '') is null then null else round(x.fol::numeric)::int end as seguidores_ig
    from jsonb_to_recordset(p_filas)
         as x(d text, account_id text, campaign text, adset_name text, ad_id text, ad_name text,
              spend text, impressions text, clicks text, lc text, conv text,
              reach text, v3 text, tp text, pv text, fol text)
   where x.d ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}';
  delete from _anu_norm n where n.fecha < p_desde or n.fecha > p_hasta;   -- nada fuera del rango pedido

  -- Asignación con TODAS las reglas (la de conjunto gana sobre la de "toda la campaña"), igual que _windsor_aplicar (db/027).
  drop table if exists _anu_asig_todas;
  create temp table _anu_asig_todas on commit drop as
  select distinct on (n.rn)
         n.*, o.cliente_id, o.comunidad_id, o.cuenta
    from _anu_norm n
    join crm_comunidades_v2.comunidad_meta_origen o
      on crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(n.campana)
     and (o.adset_nombre is null
          or crm_comunidades_v2.normalizar_nombre(o.adset_nombre) = crm_comunidades_v2.normalizar_nombre(n.adset))
    join crm_comunidades_v2.cliente c on c.id = o.cliente_id and c.activo
   where c.meta_cuenta_id is null or n.cuenta_id is null or c.meta_cuenta_id = n.cuenta_id
   order by n.rn, (o.adset_nombre is null);

  select count(*), coalesce(sum(inversion), 0) into v_excl, v_gasto_excl from _anu_asig_todas where not cuenta;
  select count(*) into v_sin_ad from _anu_asig_todas where cuenta and ad_id is null;

  drop table if exists _anu_asig;
  create temp table _anu_asig on commit drop as
  select * from _anu_asig_todas where cuenta and ad_id is not null;   -- db/085: las campañas globales (comunidad null) también se guardan por anuncio

  select count(*) into v_origen from _anu_norm;
  select count(*) into v_asig from _anu_asig;

  -- Solo si se asignó algo: un mapeo vacío o una respuesta vacía de Windsor no borra nada.
  if v_asig > 0 then
    delete from crm_comunidades_v2.meta_ads_anuncio_metrica m
     where m.fecha between p_desde and p_hasta
       and m.cliente_id in (select distinct cliente_id from _anu_asig);

    insert into crm_comunidades_v2.meta_ads_anuncio_metrica
           (cliente_id, comunidad_id, fecha, ad_id, ad_nombre, campana_nombre, adset_nombre,
            inversion, impresiones, clics, clics_enlace, conversaciones_meta,
            alcance, reproducciones_3s, thruplays, visitas_perfil, seguidores_ig)
    select cliente_id, comunidad_id, fecha, ad_id,
           max(ad_nombre), max(campana), max(adset),
           round(sum(inversion), 2), sum(impresiones), sum(clics),
           case when count(clics_enlace) = 0 then null else sum(clics_enlace)::int end,
           sum(conversaciones),
           case when count(alcance) = 0 then null else sum(alcance)::int end,
           case when count(reproducciones_3s) = 0 then null else sum(reproducciones_3s)::int end,
           case when count(thruplays) = 0 then null else sum(thruplays)::int end,
           case when count(visitas_perfil) = 0 then null else sum(visitas_perfil)::int end,
           case when count(seguidores_ig) = 0 then null else sum(seguidores_ig)::int end
      from _anu_asig
     group by cliente_id, comunidad_id, fecha, ad_id;
    get diagnostics v_escritos = row_count;

    -- Catálogo al día: cada anuncio nuevo recibe su código (PAL-01...) y los nombres se actualizan.
    perform crm_comunidades_v2.registrar_anuncios_en_catalogo(null);
  end if;

  select count(*), coalesce(sum(n.inversion), 0) into v_sin, v_gasto
    from _anu_norm n
   where exists (select 1 from crm_comunidades_v2.comunidad_meta_origen o
                  where crm_comunidades_v2.normalizar_nombre(o.campana_nombre) = crm_comunidades_v2.normalizar_nombre(n.campana))
     and not exists (select 1 from _anu_asig_todas a where a.rn = n.rn);

  insert into crm_comunidades_v2.windsor_sync_log
         (tabla, filas_origen, filas_asignadas, registros_escritos, filas_sin_comunidad, gasto_sin_comunidad, filas_excluidas, gasto_excluido, registros_borrados)
  values ('windsor_raw.anuncios ' || p_desde || ' a ' || p_hasta, v_origen, v_asig, v_escritos, v_sin, v_gasto, v_excl, round(v_gasto_excl, 2), 0);

  return query select v_origen, v_asig, v_escritos, v_sin, round(v_gasto, 2), v_sin_ad;
end;
$$;
revoke all on function crm_comunidades_v2.meta_anuncios_aplicar(jsonb, date, date) from public, anon, authenticated;
grant execute on function crm_comunidades_v2.meta_anuncios_aplicar(jsonb, date, date) to service_role;
comment on function crm_comunidades_v2.meta_anuncios_aplicar(jsonb, date, date) is
  'Guarda en meta_ads_anuncio_metrica las filas por anuncio que la función meta-anuncios trajo de Windsor (gasto, clics, conversaciones, alcance, video y perfil de Instagram), con las reglas de comunidad_meta_origen. Reemplaza los días del rango. Solo service_role.';

drop function if exists crm_comunidades_v2.video_por_anuncio(uuid, date, date, uuid);
create function crm_comunidades_v2.video_por_anuncio(p_cliente uuid, p_desde date default null, p_hasta date default null, p_comunidad uuid default null)
returns table (comunidad_id uuid, comunidad text, ad_id text, ad_nombre text, campana_nombre text, adset_nombre text, dias integer,
               inversion numeric, impresiones bigint, conversaciones bigint, imp_con_video bigint, reproducciones_3s bigint, thruplays bigint,
               visitas_perfil bigint, seguidores_ig bigint)
language sql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
  with acceso as (
    select (nullif(current_setting('request.jwt.claims', true), '') is null
            or auth.role() = 'service_role'
            or crm_comunidades_v2.es_marketing()) as ok
  )
  select m.comunidad_id, coalesce(co.nombre, 'Campaña global (sin comunidad)'), m.ad_id, max(m.ad_nombre), max(m.campana_nombre), max(m.adset_nombre), count(distinct m.fecha)::int,
         round(sum(m.inversion), 2), sum(m.impresiones)::bigint, sum(m.conversaciones_meta)::bigint,
         coalesce(sum(m.impresiones) filter (where m.reproducciones_3s is not null), 0)::bigint,
         sum(m.reproducciones_3s)::bigint, sum(m.thruplays)::bigint, sum(m.visitas_perfil)::bigint, sum(m.seguidores_ig)::bigint
    from acceso ac
    join crm_comunidades_v2.meta_ads_anuncio_metrica m on ac.ok
    left join crm_comunidades_v2.comunidad co on co.id = m.comunidad_id and co.cliente_id = m.cliente_id
   where m.cliente_id = p_cliente
     and (p_desde is null or m.fecha >= p_desde)
     and (p_hasta is null or m.fecha <= p_hasta)
     and (p_comunidad is null or m.comunidad_id = p_comunidad)
   group by m.comunidad_id, co.nombre, m.ad_id
   order by sum(m.inversion) desc, m.ad_id;
$f$;
revoke all on function crm_comunidades_v2.video_por_anuncio(uuid, date, date, uuid) from public, anon;
grant execute on function crm_comunidades_v2.video_por_anuncio(uuid, date, date, uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.video_por_anuncio(uuid, date, date, uuid) is
  'Video y perfil por anuncio (db/077): sumas por anuncio para calcular Hook y Hold. null = Meta no lo informó. El alcance no se suma. Solo Marketing.';
