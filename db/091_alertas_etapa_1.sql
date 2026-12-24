-- 091 — Alertas del CRM, etapa 1: funcionamiento, configuración y limpieza (plan del 23/12/2026).
--
--   acciones_sistema(cliente)  NUEVA. Mismas columnas que acciones_pendientes; el panel junta las listas. Es aparte para no cambiar
--                              el correo de lunes y jueves (n8n usa acciones_pendientes). SOLO LEE. Solo Marketing.
--       conteo_no_corrio    1  con la carga encendida, hace más de 36 horas que no llega un envío
--       grupo_frenado       1  el último envío frenó una comunidad del cliente
--       grupo_desaparecido  1  un grupo conocido no vino en el último envío de la carga
--       falta_manychat      2  el cliente no tiene ManyChat configurado
--       falta_meta          2  comunidades (no «general») de 7 días o más sin gasto en 7 días, si el cliente tampoco tiene gasto global
--       falta_landing       2  el cliente no tiene ninguna landing vinculada
--   acciones_pendientes        no pide cargar la lista en las comunidades que ya carga el programa (con la carga apagada, igual que antes).
--   acciones_personas          se va «posibles embajadores»; «nuevos sin grupo» solo si el cliente tiene miembros cargados.
-- Aplicar después de 090. Idempotente. No toca datos.
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2._carga_el_programa(p_comunidad uuid)
returns boolean language sql stable security definer set search_path = crm_comunidades_v2, public as $f$
  select exists (select 1 from crm_comunidades_v2.config_conteo_automatico c where c.id and c.carga_habilitada)
     and exists (select 1 from crm_comunidades_v2.grupo_wsp w where w.comunidad_id = p_comunidad);
$f$;
revoke all on function crm_comunidades_v2._carga_el_programa(uuid) from public, anon, authenticated;

create or replace function crm_comunidades_v2.acciones_sistema(p_cliente uuid)
returns table (codigo text, prioridad integer, mensaje text, boton text, destino text,
               comunidad_ids uuid[], comunidades text[], dato numeric)
language sql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
  with acceso as (
    select (nullif(current_setting('request.jwt.claims', true), '') is null
            or auth.role() = 'service_role'
            or crm_comunidades_v2.es_marketing()) as ok
  ),
  hoy as (select (now() at time zone 'America/Argentina/Buenos_Aires')::date as d),
  cli as (select * from crm_comunidades_v2.cliente where id = p_cliente and activo),
  cargando as (select exists (select 1 from crm_comunidades_v2.config_conteo_automatico c where c.id and c.carga_habilitada) as si),
  ultimo_envio as (
    select r.recibido_en, r.detalle from crm_comunidades_v2.conteo_automatico_registro r order by r.recibido_en desc, r.id desc limit 1
  ),
  ultima_carga as (select max(r.recibido_en) as en from crm_comunidades_v2.conteo_automatico_registro r where r.modo = 'carga'),
  frenadas as (
    select g->>'comunidad' as nombre
      from ultimo_envio u, cargando k, cli, jsonb_array_elements(coalesce(u.detalle->'grupos', '[]'::jsonb)) g
     where k.si and g->>'estado' = 'frenada' and g->>'cliente' = cli.nombre
  ),
  perdidos as (
    select w.nombre
      from crm_comunidades_v2.grupo_wsp w
      join crm_comunidades_v2.comunidad co on co.id = w.comunidad_id and co.cliente_id = p_cliente and not co.oculta,
           cargando k, ultima_carga u
     where k.si and w.ultima_vez < u.en - interval '1 hour'
  ),
  sin_gasto as (
    select co.id, co.nombre
      from cli join crm_comunidades_v2.comunidad co on co.cliente_id = cli.id
     where not co.oculta
       and crm_comunidades_v2.normalizar_nombre(co.nombre) !~ 'general\)?\s*$'
       and co.created_at < now() - interval '7 days'
       and not exists (select 1 from crm_comunidades_v2.meta_ads_metrica m
                        where m.comunidad_id = co.id and m.inversion > 0 and m.fecha >= (select h.d from hoy h) - 7)
       and not exists (select 1 from crm_comunidades_v2.meta_ads_metrica_global gm
                        where gm.cliente_id = cli.id and gm.inversion > 0 and gm.fecha >= (select h.d from hoy h) - 7)
  ),
  acciones as (
    select 'conteo_no_corrio'::text as codigo, 1 as prioridad,
           'El conteo automático de WhatsApp no llega hace ' || floor(extract(epoch from now() - u.recibido_en) / 3600)::int
             || ' horas: los miembros están quedando viejos. Avisale a quien administra el servidor.' as mensaje,
           null::text as boton, null::text as destino, null::uuid[] as comunidad_ids, null::text[] as comunidades,
           floor(extract(epoch from now() - u.recibido_en) / 3600)::numeric as dato
      from ultimo_envio u, cargando k, cli where k.si and u.recibido_en < now() - interval '36 hours'
    union all
    select 'grupo_frenado', 1,
           'El último conteo frenó ' || crm_comunidades_v2.lista_en_texto(array_agg(f.nombre order by f.nombre))
             || ': cambió demasiado gente de golpe y no se actualizó. Revisá el grupo antes de cargar.',
           null, null, null::uuid[], array_agg(f.nombre order by f.nombre), count(*)::numeric
      from frenadas f having count(*) > 0
    union all
    select 'grupo_desaparecido', 1,
           'El número del conteo ya no ve ' || crm_comunidades_v2.lista_en_texto(array_agg(p.nombre order by p.nombre))
             || ': revisá que siga dentro del grupo.',
           null, null, null::uuid[], array_agg(p.nombre order by p.nombre), count(*)::numeric
      from perdidos p having count(*) > 0
    union all
    select 'falta_manychat', 2,
           'Falta configurar ManyChat: sin eso no entran las conversaciones de este cliente.',
           null, null, null::uuid[], null::text[], null::numeric
      from cli where cli.manychat_account_id is null or cli.webhook_secret_hash is null
    union all
    select 'falta_meta', 2,
           crm_comunidades_v2.lista_en_texto(array_agg(s.nombre order by s.nombre))
             || (case when count(*) = 1 then ' lleva' else ' llevan' end)
             || ' 7 días o más sin inversión de Meta asignada. Revisá las campañas.',
           'Campañas', 'campanas', array_agg(s.id order by s.nombre), array_agg(s.nombre order by s.nombre), count(*)::numeric
      from sin_gasto s having count(*) > 0
    union all
    select 'falta_landing', 2,
           'Este cliente no tiene ninguna landing vinculada: no se ven sus visitas ni sus formularios.',
           null, null, null::uuid[], null::text[], null::numeric
      from cli where not exists (select 1 from crm_comunidades_v2.landing_cliente l where l.cliente_id = cli.id)
  )
  select a.codigo, a.prioridad, a.mensaje, a.boton, a.destino, a.comunidad_ids, a.comunidades, a.dato
    from acceso ac
    join acciones a on ac.ok
   where not exists (select 1 from crm_comunidades_v2.accion_pospuesta p
                      where p.cliente_id = p_cliente and p.codigo = a.codigo and p.hasta >= (select h.d from hoy h))
   order by a.prioridad, a.codigo;
$f$;
revoke all on function crm_comunidades_v2.acciones_sistema(uuid) from public, anon;
grant execute on function crm_comunidades_v2.acciones_sistema(uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.acciones_sistema(uuid) is
  'Alertas de funcionamiento y configuración (conteo, grupos, ManyChat, Meta, landing). Mismas columnas que acciones_pendientes. Solo Marketing. Solo lee.';

create or replace function crm_comunidades_v2.acciones_pendientes(p_cliente uuid)
returns table (codigo text, prioridad integer, mensaje text, boton text, destino text,
               comunidad_ids uuid[], comunidades text[], dato numeric)
language sql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
  with acceso as (
    select (nullif(current_setting('request.jwt.claims', true), '') is null
            or auth.role() = 'service_role'
            or crm_comunidades_v2.es_marketing()) as ok
  ),
  hoy as (select (now() at time zone 'America/Argentina/Buenos_Aires')::date as d),
  plazo as (
    -- Plazo de carga: lunes y jueves. Es el último de esos dos días hasta hoy (hoy incluido).
    select ((select h.d from hoy h) - (case extract(isodow from (select h.d from hoy h))::int
             when 1 then 0 when 2 then 1 when 3 then 2 when 4 then 0 when 5 then 1 when 6 then 2 else 3 end))::date as d
  ),
  cargas as (
    select c.comunidad_id, count(*) as n,
           max((c.cargada_en at time zone 'America/Argentina/Buenos_Aires')::date) as ultima
      from crm_comunidades_v2.carga_miembros c
     where c.cliente_id = p_cliente and c.lista_completa
     group by c.comunidad_id
  ),
  estado as (
    select co.id, co.nombre, coalesce(ca.n, 0) as n, ca.ultima, (select h.d from hoy h) - ca.ultima as dias
      from crm_comunidades_v2.comunidad co
      left join cargas ca on ca.comunidad_id = co.id
     where co.cliente_id = p_cliente and not co.oculta
       -- db/091: a las comunidades que ya carga el programa no se les pide la lista a mano.
       and not crm_comunidades_v2._carga_el_programa(co.id)
  ),
  ultimo_intervalo as (
    select distinct on (r.comunidad_id) r.comunidad_id, r.cuadra
      from crm_comunidades_v2.crr_por_carga(p_cliente) r
     order by r.comunidad_id, r.hasta desc
  ),
  sync_meta as (
    select max(l.corrida_en) as ultima
      from crm_comunidades_v2.windsor_sync_log l
     where l.tabla like 'windsor_raw.facebook_ads%' or l.tabla like 'windsor_raw.en_vivo%'
  ),
  ultima_corrida as (
    select l.gasto_sin_comunidad as gasto
      from crm_comunidades_v2.windsor_sync_log l
     where l.tabla like 'windsor_raw.facebook_ads%' or l.tabla like 'windsor_raw.en_vivo%'
     order by l.corrida_en desc limit 1
  ),
  sin_clasificar as (
    select count(distinct s.telefono_id) as n
      from crm_comunidades_v2.ingreso_sin_clasificar s
     where s.cliente_id = p_cliente and s.recibido_en > now() - interval '7 days'
       and not exists (select 1 from crm_comunidades_v2.evento_crudo e where e.cliente_id = s.cliente_id and e.telefono_id = s.telefono_id)
  ),
  acciones as (
    -- 1) Más de 8 días sin carga de lista completa.
    select 'miembros_sin_carga'::text as codigo, 1 as prioridad,
           (case when count(*) = 1
                 then 'Cargá la lista de ' || min(e.nombre) || ': hace ' || min(e.dias) || ' días que no se actualiza. Sin eso el CRR queda viejo.'
                 else 'Cargá la lista de miembros de ' || crm_comunidades_v2.lista_en_texto(array_agg(e.nombre order by e.nombre))
                      || (case when min(e.dias) = max(e.dias) then ': llevan ' || min(e.dias) || ' días sin actualizarse.' else ': llevan entre ' || min(e.dias) || ' y ' || max(e.dias) || ' días sin actualizarse.' end)
                      || ' Sin eso el CRR queda viejo.' end) as mensaje,
           'Cargar miembros'::text as boton, 'cargar_miembros'::text as destino,
           array_agg(e.id order by e.nombre) as comunidad_ids, array_agg(e.nombre order by e.nombre) as comunidades, max(e.dias)::numeric as dato
      from estado e where e.n >= 1 and e.dias > 8
    having count(*) > 0
    union all
    -- 1b) Toca cargar: llegó el plazo (lunes o jueves) y la lista completa es anterior. Las de más de 8 días ya las cubre la regla 1,
    --     y las de una sola carga la regla 5.
    select 'miembros_toca_carga'::text, 1,
           (case when count(*) = 1
                 then 'Hoy toca cargar la lista de ' || min(e.nombre) || ': la última carga fue ' || (case when min(e.dias) = 1 then 'ayer' else 'hace ' || min(e.dias) || ' días' end) || '.'
                 else 'Toca cargar la lista de miembros de ' || crm_comunidades_v2.lista_en_texto(array_agg(e.nombre order by e.nombre)) || ': la última carga fue ' || (case when min(e.dias) = max(e.dias) then 'hace ' || min(e.dias) || ' días' else 'hace entre ' || min(e.dias) || ' y ' || max(e.dias) || ' días' end) || '.' end),
           'Cargar miembros'::text, 'cargar_miembros'::text,
           array_agg(e.id order by e.nombre), array_agg(e.nombre order by e.nombre), max(e.dias)::numeric
      from estado e
     where e.n >= 2 and e.dias <= 8 and e.ultima < (select p.d from plazo p)
    having count(*) > 0
    union all
    -- 2) La última carga no cuadra.
    select 'carga_no_cuadra', 1,
           (case when count(*) = 1
                 then min(co.nombre) || ': la última carga no cuadra (miembros al inicio + nuevos − bajas no da los miembros al final). Revisala antes de confiar en su CRR.'
                 else 'Las últimas cargas de ' || crm_comunidades_v2.lista_en_texto(array_agg(co.nombre order by co.nombre))
                      || ' no cuadran (inicio + nuevos − bajas no da el final). Revisalas antes de confiar en su CRR.' end),
           'Ver las cargas', 'consultas', array_agg(co.id order by co.nombre), array_agg(co.nombre order by co.nombre), count(*)::numeric
      from ultimo_intervalo u join crm_comunidades_v2.comunidad co on co.id = u.comunidad_id
     where u.cuadra is false
    having count(*) > 0
    union all
    -- 3) La sincronización con Meta no corre hace más de 48 h.
    select 'meta_sin_sincronizar', 1,
           'La sincronización con Meta no corre desde el ' || to_char(m.ultima at time zone 'America/Argentina/Buenos_Aires', 'DD/MM') || '. Traé los datos a mano.',
           'Traer de Meta ahora', 'traer_meta', null::uuid[], null::text[],
           extract(day from now() - m.ultima)::numeric
      from sync_meta m where m.ultima is not null and m.ultima < now() - interval '48 hours'
    union all
    -- 4) Comunidades sin ninguna carga de lista completa.
    select 'miembros_sin_cargas', 2,
           (case when count(*) = 1
                 then min(e.nombre) || ' no tiene ninguna carga de lista completa de miembros: cargala para empezar a medir su CRR.'
                 else crm_comunidades_v2.lista_en_texto(array_agg(e.nombre order by e.nombre))
                      || ' no tienen ninguna carga de lista completa de miembros: cargalas para empezar a medir su CRR.' end),
           'Cargar miembros', 'cargar_miembros', array_agg(e.id order by e.nombre), array_agg(e.nombre order by e.nombre), count(*)::numeric
      from estado e where e.n = 0
    having count(*) > 0
    union all
    -- 5) Una sola carga (reciente): falta otra para calcular el CRR.
    select 'miembros_una_carga', 2,
           (case when count(*) = 1
                 then min(e.nombre) || ' tiene una sola carga de lista completa: cargá otra para calcular su CRR.'
                 else crm_comunidades_v2.lista_en_texto(array_agg(e.nombre order by e.nombre))
                      || ' tienen una sola carga de lista completa: cargá otra para calcular su CRR.' end),
           'Cargar miembros', 'cargar_miembros', array_agg(e.id order by e.nombre), array_agg(e.nombre order by e.nombre), count(*)::numeric
      from estado e where e.n = 1 and e.dias <= 8
    having count(*) > 0
    union all
    -- 6) Gasto sin comunidad en la última sincronización.
    select 'gasto_sin_comunidad', 2,
           'Hay $' || replace(to_char(round(u.gasto), 'FM999,999,999,999'), ',', '.') || ' de gasto sin comunidad: un conjunto de anuncios nuevo no está asignado.',
           'Campañas', 'campanas', null::uuid[], null::text[], u.gasto::numeric
      from ultima_corrida u where coalesce(u.gasto, 0) > 0
    union all
    -- 7) Personas que escribieron y no eligieron comunidad.
    select 'sin_clasificar', 3,
           s.n || ' personas escribieron en los últimos 7 días y no eligieron comunidad.',
           'Ver en Data_Cruda', 'data_cruda', null::uuid[], null::text[], s.n::numeric
      from sin_clasificar s where s.n >= 3
  )
  select a.codigo, a.prioridad, a.mensaje, a.boton, a.destino, a.comunidad_ids, a.comunidades, a.dato
    from acceso ac
    join acciones a on ac.ok
   where not exists (select 1 from crm_comunidades_v2.accion_pospuesta p
                      where p.cliente_id = p_cliente and p.codigo = a.codigo and p.hasta >= (select h.d from hoy h))
   order by a.prioridad, a.dato desc nulls last, a.codigo;
$f$;

create or replace function crm_comunidades_v2.acciones_personas(p_cliente uuid, p_hoy date default null)
returns table (codigo text, prioridad integer, mensaje text, boton text, destino text,
               comunidad_ids uuid[], comunidades text[], dato numeric)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_hoy date := coalesce(p_hoy, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    return;   -- como acciones_pendientes: a quien no es Marketing no le devuelve nada
  end if;

  return query
  with p as materialized (select * from crm_comunidades_v2.personas_etapa(p_cliente, v_hoy)),
  acc as (
    select 'personas_en_riesgo'::text as codigo, 2 as prioridad,
           case when n = 1 then '1 persona sigue en un grupo pero hace 60 días o más que no tiene actividad.'
                else n || ' personas siguen en un grupo pero hace 60 días o más que no tienen actividad.' end as mensaje,
           'Ver en Contactos'::text as boton, 'contactos_en_riesgo'::text as destino, n::numeric as dato
      from (select count(*) n from p where p.etapa = 'en_riesgo') x where n > 0
    union all
    select 'nuevos_sin_grupo', 3,
           case when n = 1 then '1 persona nueva (menos de 14 días) todavía no figura en ningún grupo.'
                else n || ' personas nuevas (menos de 14 días) todavía no figuran en ningún grupo.' end,
           'Ver en Contactos', 'contactos_nuevo', n::numeric
      from (select count(*) n from p where p.etapa = 'nuevo' and not p.en_grupo) x
     where n > 0
       -- db/091: sin ningún miembro cargado, «no figura en ningún grupo» no dice nada de la persona.
       and exists (select 1 from crm_comunidades_v2.miembro_comunidad mc where mc.cliente_id = p_cliente)
  )
  select a.codigo, a.prioridad, a.mensaje, a.boton, a.destino, null::uuid[], null::text[], a.dato
    from acc a
   where not exists (select 1 from crm_comunidades_v2.accion_pospuesta q
                      where q.cliente_id = p_cliente and q.codigo = a.codigo and q.hasta >= v_hoy)
   order by a.prioridad, a.dato desc, a.codigo;
end;
$f$;

create or replace function crm_comunidades_v2.posponer_accion(p_cliente uuid, p_codigo text, p_dias integer default 7, p_motivo text default null)
returns date
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_hasta date;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Solo el rol Marketing puede posponer acciones';
  end if;
  if p_codigo is null or p_codigo <> all (array['miembros_sin_carga', 'carga_no_cuadra', 'meta_sin_sincronizar', 'miembros_sin_cargas',
                                               'miembros_una_carga', 'gasto_sin_comunidad', 'sin_clasificar', 'miembros_toca_carga',
                                               'personas_en_riesgo', 'posibles_embajadores', 'nuevos_sin_grupo',
                                               'conteo_no_corrio', 'grupo_frenado', 'grupo_desaparecido', 'falta_manychat', 'falta_meta', 'falta_landing']) then
    raise exception 'La acción % no existe', coalesce(p_codigo, '(vacía)');
  end if;
  if p_dias is null or p_dias < 1 or p_dias > 30 then raise exception 'Se puede posponer entre 1 y 30 días'; end if;
  v_hasta := (now() at time zone 'America/Argentina/Buenos_Aires')::date + p_dias;
  insert into crm_comunidades_v2.accion_pospuesta (cliente_id, codigo, hasta, motivo, por)
  values (p_cliente, p_codigo, v_hasta, left(nullif(btrim(coalesce(p_motivo, '')), ''), 200), coalesce(auth.jwt() ->> 'email', 'sin usuario'));
  return v_hasta;
end;
$f$;
