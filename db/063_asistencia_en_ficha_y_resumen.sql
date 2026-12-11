-- ============================================================================
-- PR — Ficha de la persona: se suma la asistencia a encuentros (Fase 4, parte 2)
-- ============================================================================
-- ficha_persona(cliente, clave) devuelve un JSON con:
--   persona        → la fila de Contactos (contactos_unificados, db/059): nombre, email, barrio donde vive, orígenes, primero, comunidad, grupos…
--   linea_de_tiempo → todos sus registros de cualquier fuente (registro_unificado, db/058), del más nuevo al más viejo (hasta 500)
--   encuentros     → (nuevo, db/063) los encuentros donde se marcó asistencia: título, fecha, barrio, asistió sí/no
--   estado         → estado actual y etiquetas (usuario_curado) y el historial de cambios de estado (usuario_estado_historial)
-- La clave es la de Contactos: últimos 10 dígitos del teléfono, o ig:<id> para Instagram. Si no hay nadie con esa clave devuelve null.
-- NO incluye consentimientos (todavía no se guardan; cuando existan se agregan aparte). SOLO LEE: no cambia atribución ni métricas.
-- Dato personal: solo Marketing (o la clave de servicio). Aplicar después de 062. Idempotente. Reemplaza la función de db/060 (mismo resultado más la clave «encuentros»).
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.ficha_persona(p_cliente uuid, p_clave text)
returns jsonb
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_persona jsonb;
  v_linea   jsonb;
  v_estado  jsonb;
  v_enc     jsonb := '[]'::jsonb;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'La ficha de una persona es solo para el rol Marketing' using errcode = '42501';
  end if;
  if p_clave is null or btrim(p_clave) = '' then
    return null;
  end if;

  select to_jsonb(c) into v_persona
    from crm_comunidades_v2.contactos_unificados(p_cliente, null, null, 20000) c
   where c.persona_clave = p_clave;
  if v_persona is null then
    return null;
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.fecha desc, t.referencia desc), '[]'::jsonb) into v_linea
    from (select r.fecha, r.origen, r.telefono, r.comunidad, r.detalle, r.referencia
            from crm_comunidades_v2.registro_unificado(p_cliente, null, null, null, 20000) r
           where r.persona_clave = p_clave
           order by r.fecha desc, r.referencia desc
           limit 500) t;

  select jsonb_build_object(
           'actual', (select max(u.estado) from crm_comunidades_v2.usuario_curado u
                       where u.cliente_id = p_cliente
                         and (case when u.telefono_id ~ '^[0-9]+$' then right(u.telefono_id, 10) else u.telefono_id end) = p_clave),
           'etiquetas', coalesce((select jsonb_agg(distinct e) from crm_comunidades_v2.usuario_curado u, unnest(u.etiquetas) e
                       where u.cliente_id = p_cliente
                         and (case when u.telefono_id ~ '^[0-9]+$' then right(u.telefono_id, 10) else u.telefono_id end) = p_clave), '[]'::jsonb),
           'historial', coalesce((select jsonb_agg(jsonb_build_object('de', h.estado_anterior, 'a', h.estado_nuevo, 'origen', h.origen, 'cuando', h.creado_en) order by h.creado_en desc)
                       from crm_comunidades_v2.usuario_estado_historial h
                       where h.cliente_id = p_cliente
                         and (case when h.telefono_id ~ '^[0-9]+$' then right(h.telefono_id, 10) else h.telefono_id end) = p_clave), '[]'::jsonb))
    into v_estado;

  -- Asistencia marcada a mano (db/062) con el título y la fecha del encuentro publicado. Sin esa tabla o sin landings queda vacío.
  if to_regclass('crm_comunidades_v2.encuentro_asistencia') is not null and to_regclass('landings.content_versions') is not null then
    select coalesce(jsonb_agg(jsonb_build_object('titulo', e->>'titulo', 'fecha', e->>'fecha', 'barrio', e->>'barrio', 'asistio', a.asistio, 'marcado_en', a.marcado_en)
                              order by e->>'fecha' desc), '[]'::jsonb)
      into v_enc
      from crm_comunidades_v2.encuentro_asistencia a
      join crm_comunidades_v2.encuentros_publicados() ep on ep.landing = a.landing
      cross join lateral jsonb_array_elements(ep.encuentros) e
     where a.persona_clave = p_clave and e->>'id' = a.encuentro_id;
  end if;

  return jsonb_build_object('persona', v_persona, 'linea_de_tiempo', v_linea, 'estado', v_estado, 'encuentros', v_enc);
end;
$f$;

revoke all on function crm_comunidades_v2.ficha_persona(uuid, text) from public, anon;
grant execute on function crm_comunidades_v2.ficha_persona(uuid, text) to authenticated, service_role;
comment on function crm_comunidades_v2.ficha_persona(uuid, text) is
  'Ficha de una persona (clave de Contactos): sus datos, la línea de tiempo de todos sus registros de cualquier fuente y su estado con el historial de cambios. Más la asistencia a encuentros. Sin consentimientos todavía. Solo Marketing. Solo lee.';

-- ---- resumen_crm: suma «asistencia» (marcas, asistieron, personas distintas que asistieron, encuentros con marcas), sobre las personas de este cliente ----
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
    select c.persona_clave as clave, (c.primera_fecha at time zone 'America/Argentina/Buenos_Aires')::date as alta,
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
    'asistencia', case when to_regclass('crm_comunidades_v2.encuentro_asistencia') is null then null else (
        select jsonb_build_object('marcas', count(*), 'asistieron', count(*) filter (where a.asistio),
                                  'personas', count(distinct a.persona_clave) filter (where a.asistio),
                                  'encuentros', count(distinct a.landing || '|' || a.encuentro_id))
          from crm_comunidades_v2.encuentro_asistencia a where a.persona_clave in (select clave from p)) end,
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
