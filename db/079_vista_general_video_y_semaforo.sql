-- ============================================================================
-- db/079 — Vista general: video y perfil por anuncio, y semáforo de todos los clientes
-- ============================================================================
-- 1) video_por_anuncio: suma por anuncio lo que db/077 empezó a guardar (reproducciones de 3 s, ThruPlays, visitas al perfil, seguidores de
--    Instagram). Hook rate = reproducciones_3s / imp_con_video; Hold rate = thruplays / reproducciones_3s (los calcula el panel).
--    «imp_con_video» son solo las impresiones de los días en que Meta informó el video: así un dato que no llegó (null) no baja el Hook.
--    El alcance NO se suma entre días (no es aditivo), por eso esta función no lo devuelve.
-- 2) semaforo_clientes: una fila por cliente activo con las acciones pendientes de db/045 contadas por prioridad.
--    Rojo = alguna de prioridad 1, amarillo = alguna de prioridad 2, verde = el resto. Solo Marketing.
-- Idempotente. No cambia datos.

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
  select m.comunidad_id, co.nombre, m.ad_id, max(m.ad_nombre), max(m.campana_nombre), max(m.adset_nombre), count(distinct m.fecha)::int,
         round(sum(m.inversion), 2), sum(m.impresiones)::bigint, sum(m.conversaciones_meta)::bigint,
         coalesce(sum(m.impresiones) filter (where m.reproducciones_3s is not null), 0)::bigint,
         sum(m.reproducciones_3s)::bigint, sum(m.thruplays)::bigint, sum(m.visitas_perfil)::bigint, sum(m.seguidores_ig)::bigint
    from acceso ac
    join crm_comunidades_v2.meta_ads_anuncio_metrica m on ac.ok
    join crm_comunidades_v2.comunidad co on co.id = m.comunidad_id and co.cliente_id = m.cliente_id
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

drop function if exists crm_comunidades_v2.semaforo_clientes();
create function crm_comunidades_v2.semaforo_clientes()
returns table (cliente_id uuid, nombre text, slug text, rojas integer, amarillas integer, otras integer, principal text, ultimo_dia_meta date)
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
  select c.id, c.nombre, c.slug,
         coalesce(a.rojas, 0)::int, coalesce(a.amarillas, 0)::int, coalesce(a.otras, 0)::int, a.principal,
         (select max(m.fecha) from crm_comunidades_v2.meta_ads_anuncio_metrica m where m.cliente_id = c.id)
    from acceso ac
    join crm_comunidades_v2.cliente c on ac.ok and c.activo
    left join lateral (
      select count(*) filter (where x.prioridad <= 1) as rojas,
             count(*) filter (where x.prioridad = 2) as amarillas,
             count(*) filter (where x.prioridad >= 3) as otras,
             (array_agg(x.mensaje order by x.prioridad, x.codigo))[1] as principal
        from crm_comunidades_v2.acciones_pendientes(c.id) x
    ) a on true
   order by c.nombre;
$f$;
revoke all on function crm_comunidades_v2.semaforo_clientes() from public, anon;
grant execute on function crm_comunidades_v2.semaforo_clientes() to authenticated, service_role;
comment on function crm_comunidades_v2.semaforo_clientes() is
  'Semáforo por cliente activo: acciones pendientes (db/045) contadas por prioridad. Rojo = prioridad 1, amarillo = 2. Solo Marketing.';