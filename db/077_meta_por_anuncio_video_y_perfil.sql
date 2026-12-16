-- ============================================================================
-- CRM de Comunidades V2 — Meta por ANUNCIO: alcance, video y perfil de Instagram (PR #188)
--
-- Los reportes de pauta del equipo (Hook rate, Hold rate, visita al perfil, costo por seguidor) necesitan, por anuncio y día,
-- cinco datos que hasta hoy no se guardaban. Esta migración agrega a meta_ads_anuncio_metrica:
--
--   alcance            personas alcanzadas ese día (Windsor: reach). OJO: el alcance de varios días NO se puede sumar
--                      sin repetir personas; sumado por días es un tope superior. Los reportes lo rotulan "suma por anuncio".
--   reproducciones_3s  reproducciones de video de 3 segundos (Windsor: actions_video_view)      → Hook rate = esto ÷ impresiones
--   thruplays          ThruPlays (15 s o el video completo si dura menos)                          → Hold rate = esto ÷ reproducciones_3s
--   visitas_perfil     visitas al perfil de Instagram (Windsor: instagram_profile_visits)
--   seguidores_ig      seguidores nuevos de Instagram (Windsor: instagram_profile_follow; Meta lo informa desde 2025-07-07)
--
-- Todas aceptan NULL: NULL = el dato no llegó de Windsor (no es 0), igual que clics_enlace. Una fila vieja queda NULL hasta
-- que se vuelva a traer su rango. No se toca ninguna fila existente ni el cuadre contra meta_ads_metrica.
--
-- La función meta_anuncios_aplicar es IDÉNTICA a la de db/042 (incluido el catálogo automático) salvo que lee y guarda estas
-- cinco columnas. Misma firma, mismos permisos (solo service_role).
--
-- Aplicar después de 076. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

alter table crm_comunidades_v2.meta_ads_anuncio_metrica
  add column if not exists alcance           integer check (alcance is null or alcance >= 0),
  add column if not exists reproducciones_3s integer check (reproducciones_3s is null or reproducciones_3s >= 0),
  add column if not exists thruplays         integer check (thruplays is null or thruplays >= 0),
  add column if not exists visitas_perfil    integer check (visitas_perfil is null or visitas_perfil >= 0),
  add column if not exists seguidores_ig     integer check (seguidores_ig is null or seguidores_ig >= 0);

comment on column crm_comunidades_v2.meta_ads_anuncio_metrica.alcance is
  'Personas alcanzadas ese día. No es aditivo entre días (repite personas): sumado es un tope superior. NULL = no llegó.';
comment on column crm_comunidades_v2.meta_ads_anuncio_metrica.reproducciones_3s is
  'Reproducciones de video de 3 segundos. Hook rate = reproducciones_3s / impresiones. NULL = no llegó.';
comment on column crm_comunidades_v2.meta_ads_anuncio_metrica.thruplays is
  'ThruPlays (15 s o el video completo). Hold rate = thruplays / reproducciones_3s. NULL = no llegó.';
comment on column crm_comunidades_v2.meta_ads_anuncio_metrica.visitas_perfil is
  'Visitas al perfil de Instagram atribuidas al anuncio. NULL = no llegó.';
comment on column crm_comunidades_v2.meta_ads_anuncio_metrica.seguidores_ig is
  'Seguidores nuevos de Instagram atribuidos al anuncio (Meta lo informa desde 2025-07-07). NULL = no llegó.';

-- Filas de Windsor (JSON) → métricas por anuncio. Las filas tienen: d, account_id, campaign, adset_name, ad_id, ad_name,
-- spend, impressions, clicks, lc, conv y, nuevas, reach, v3, tp, pv, fol ("" si el dato no llegó).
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
  select * from _anu_asig_todas where cuenta and ad_id is not null;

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
