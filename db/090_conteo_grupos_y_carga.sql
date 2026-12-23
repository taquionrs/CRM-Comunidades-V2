-- 090 — Conteo automático, etapa 2: grupos detectados solos y carga de miembros (decisión de Juan, 23/12/2026).
--
-- El programa envía TODOS los grupos que están dentro de una Comunidad de WhatsApp. Cada grupo se resuelve así:
--   - ya conocido (por su identificador de WhatsApp, aunque cambie de nombre) → su comunidad del CRM;
--   - si no: cliente = el que se llama como la Comunidad de WhatsApp; comunidad = la que coincide con el nombre del grupo
--     sin el nombre del cliente («General» = «<Cliente> (general)»). Lo que no existe, se crea (el primer conteo es su Mi).
--
-- config_conteo_automatico.carga_habilitada (apagado por defecto; lo enciende una persona):
--   apagado   → ensayo: calcula exactamente lo que haría y no cambia nada;
--   encendido → actualiza miembros y Mf todos los días. La foto para el CRR (carga_miembros) se guarda lunes y jueves.
-- Freno: si una comunidad traería más bajas que max(3, 10 %) o más altas que max(15, 50 %), no se toca y se informa.
--
-- Devuelve y registra solo cantidades y nombres, nunca teléfonos. Reemplaza a comparar_conteo_automatico (db/088).

alter table crm_comunidades_v2.config_conteo_automatico add column if not exists carga_habilitada boolean not null default false;
alter table crm_comunidades_v2.conteo_automatico_registro alter column cliente_id drop not null;
alter table crm_comunidades_v2.conteo_automatico_registro add column if not exists modo text not null default 'comparacion';

create table if not exists crm_comunidades_v2.grupo_wsp (
  grupo_id      text primary key,
  nombre        text not null,
  comunidad_wsp text not null,
  comunidad_id  uuid not null references crm_comunidades_v2.comunidad(id) on delete cascade,
  primera_vez   timestamptz not null default clock_timestamp(),
  ultima_vez    timestamptz not null default clock_timestamp()
);
alter table crm_comunidades_v2.grupo_wsp enable row level security;
revoke all on crm_comunidades_v2.grupo_wsp from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.grupo_wsp to service_role;
comment on table crm_comunidades_v2.grupo_wsp is 'Qué comunidad del CRM es cada grupo de WhatsApp. Lo completa el conteo automático; se puede corregir a mano.';

-- Solo letras y números en minúscula y sin tildes (los nombres de WhatsApp traen emojis).
create or replace function crm_comunidades_v2._palabras(t text)
returns text language sql immutable set search_path = crm_comunidades_v2, public as $$
  select btrim(regexp_replace(crm_comunidades_v2.normalizar_nombre(t), '[^a-z0-9]+', ' ', 'g'));
$$;
-- El nombre para mostrar: sin emojis ni signos, conservando mayúsculas y tildes.
create or replace function crm_comunidades_v2._nombre_limpio(t text)
returns text language sql immutable set search_path = crm_comunidades_v2, public as $$
  select btrim(regexp_replace(regexp_replace(coalesce(t, ''), '[^[:alnum:] .&-]', '', 'g'), '\s+', ' ', 'g'));
$$;

create or replace function crm_comunidades_v2._sincronizar_conteo(p_conteo jsonb, p_hoy date, p_cargar boolean)
returns jsonb
language plpgsql
security definer
set search_path = crm_comunidades_v2, public, extensions
as $$
declare
  g jsonb; r record;
  v_jid text; v_grupo text; v_wsp text; v_tels text[];
  v_cliente uuid; v_cli_nombre text; v_com uuid; v_n int; v_resto text; v_visible text; v_slug text; v_base text;
  v_porcom jsonb := '{}'::jsonb; v_nuevas uuid[] := '{}'; v_cli_nuevos uuid[] := '{}';
  v_filas jsonb := '[]'::jsonb; v_problemas jsonb := '[]'::jsonb;
  v_act int; v_altas int; v_bajas int; v_fin int; v_primera boolean; v_estado text;
  v_ant_en timestamptz; v_ant int; v_nue int; v_sal int; v_carga uuid;
begin
  -- 1) A qué comunidad del CRM corresponde cada grupo.
  for g in select e from jsonb_array_elements(p_conteo) e loop
    v_jid := btrim(coalesce(g->>'grupo_id', '')); v_grupo := btrim(coalesce(g->>'grupo', '')); v_wsp := btrim(coalesce(g->>'comunidad_wsp', ''));
    if v_jid = '' or crm_comunidades_v2._palabras(v_grupo) = '' or crm_comunidades_v2._palabras(v_wsp) = ''
       or jsonb_typeof(g->'telefonos') is distinct from 'array' or jsonb_array_length(g->'telefonos') > 20000 then
      v_problemas := v_problemas || to_jsonb(format('Grupo mal formado: «%s»', v_grupo)); continue;
    end if;
    select coalesce(array_agg(distinct t), '{}') into v_tels from jsonb_array_elements_text(g->'telefonos') t where t ~ '^[0-9]{8,15}$';
    if cardinality(v_tels) = 0 then v_problemas := v_problemas || to_jsonb(format('«%s» llegó sin números: no se toca', v_grupo)); continue; end if;

    v_com := null;
    select w.comunidad_id into v_com from crm_comunidades_v2.grupo_wsp w where w.grupo_id = v_jid;
    if v_com is null then
      select count(*), min(c.id::text)::uuid into v_n, v_cliente from crm_comunidades_v2.cliente c
       where crm_comunidades_v2._palabras(c.nombre) = crm_comunidades_v2._palabras(v_wsp);
      if v_n > 1 then v_problemas := v_problemas || to_jsonb(format('Hay más de un cliente llamado «%s»', v_wsp)); continue; end if;
      if v_n = 0 then
        v_base := replace(crm_comunidades_v2._palabras(v_wsp), ' ', '-'); v_slug := v_base; v_n := 1;
        while exists (select 1 from crm_comunidades_v2.cliente c where c.slug = v_slug) loop v_n := v_n + 1; v_slug := v_base || '-' || v_n; end loop;
        insert into crm_comunidades_v2.cliente (nombre, slug) values (crm_comunidades_v2._nombre_limpio(v_wsp), v_slug) returning id into v_cliente;
        v_cli_nuevos := v_cli_nuevos || v_cliente;
      end if;
      select c.nombre into v_cli_nombre from crm_comunidades_v2.cliente c where c.id = v_cliente;

      -- El nombre del grupo sin el nombre del cliente.
      v_resto := btrim(replace(' ' || crm_comunidades_v2._palabras(v_grupo) || ' ', ' ' || crm_comunidades_v2._palabras(v_cli_nombre) || ' ', ' '));
      if v_resto in ('', 'general') then
        v_resto := crm_comunidades_v2._palabras(v_cli_nombre) || ' general';
        v_visible := v_cli_nombre || ' (general)';
      else
        v_visible := initcap(btrim(regexp_replace(crm_comunidades_v2._nombre_limpio(v_grupo), crm_comunidades_v2._nombre_limpio(v_cli_nombre), '', 'i')));
      end if;
      -- Primero el nombre exacto; si no, la única comunidad que contiene esas palabras («Devoto» = «Villa Devoto»).
      select count(*), min(co.id::text)::uuid into v_n, v_com from crm_comunidades_v2.comunidad co
       where co.cliente_id = v_cliente and crm_comunidades_v2._palabras(co.nombre) in (v_resto, crm_comunidades_v2._palabras(v_grupo));
      if v_n = 0 then
        select count(*), min(co.id::text)::uuid into v_n, v_com from crm_comunidades_v2.comunidad co
         where co.cliente_id = v_cliente and crm_comunidades_v2._palabras(co.nombre) not like '% general'
           and string_to_array(crm_comunidades_v2._palabras(co.nombre), ' ') @> string_to_array(v_resto, ' ');
      end if;
      if v_n > 1 then v_problemas := v_problemas || to_jsonb(format('«%s» puede ser más de una comunidad: asignalo a mano', v_grupo)); continue; end if;
      if v_n = 0 then
        insert into crm_comunidades_v2.comunidad (cliente_id, nombre) values (v_cliente, coalesce(nullif(v_visible, ''), v_grupo)) returning id into v_com;
        v_nuevas := v_nuevas || v_com;
      end if;
      insert into crm_comunidades_v2.grupo_wsp (grupo_id, nombre, comunidad_wsp, comunidad_id) values (v_jid, v_grupo, v_wsp, v_com);
    else
      update crm_comunidades_v2.grupo_wsp w set nombre = v_grupo, comunidad_wsp = v_wsp, ultima_vez = clock_timestamp() where w.grupo_id = v_jid;
    end if;

    if exists (select 1 from crm_comunidades_v2.comunidad co where co.id = v_com and co.oculta) then
      v_problemas := v_problemas || to_jsonb(format('«%s» corresponde a una comunidad oculta: no se cuenta', v_grupo)); continue;
    end if;
    -- Dos grupos de la misma comunidad se suman antes de comparar (si no, cada uno daría de baja al otro).
    v_porcom := jsonb_set(v_porcom, array[v_com::text], coalesce(v_porcom->(v_com::text), '[]'::jsonb) || to_jsonb(v_tels));
  end loop;

  -- 2) Comparar y, si no hay freno, aplicar.
  for r in
    select co.id, co.cliente_id, co.nombre, cl.nombre as cliente, co.miembros_iniciales as mi,
           array(select distinct t from jsonb_array_elements_text(v_porcom->(co.id::text)) t) as tels
      from crm_comunidades_v2.comunidad co join crm_comunidades_v2.cliente cl on cl.id = co.cliente_id
     where v_porcom ? co.id::text
     order by cl.nombre, co.nombre
  loop
    select count(*), count(*) filter (where mc.telefono_id <> all (r.tels)) into v_act, v_bajas
      from crm_comunidades_v2.miembro_comunidad mc where mc.comunidad_id = r.id and mc.salio_en is null;
    v_altas := cardinality(r.tels) - (v_act - v_bajas);
    v_primera := r.mi = 0
      and not exists (select 1 from crm_comunidades_v2.miembro_comunidad mc where mc.comunidad_id = r.id)
      and not exists (select 1 from crm_comunidades_v2.carga_miembros m where m.comunidad_id = r.id);
    v_estado := case
      when v_primera then 'primera'
      when v_bajas > greatest(3, ceil(v_act * 0.10)) or v_altas > greatest(15, ceil(v_act * 0.50)) then 'frenada'
      else 'ok' end;

    if v_estado <> 'frenada' then
      update crm_comunidades_v2.miembro_comunidad mc set salio_en = p_hoy, actualizado_en = clock_timestamp()
       where mc.comunidad_id = r.id and mc.salio_en is null and mc.telefono_id <> all (r.tels);
      update crm_comunidades_v2.miembro_comunidad mc set salio_en = null, fecha = p_hoy, actualizado_en = clock_timestamp()
       where mc.comunidad_id = r.id and mc.salio_en is not null and mc.telefono_id = any (r.tels);
      insert into crm_comunidades_v2.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha)
      select r.id, r.cliente_id, t, p_hoy from unnest(r.tels) t
       where not exists (select 1 from crm_comunidades_v2.miembro_comunidad mc where mc.comunidad_id = r.id and mc.telefono_id = t);
      select count(*) into v_fin from crm_comunidades_v2.miembro_comunidad mc where mc.comunidad_id = r.id and mc.salio_en is null;
      update crm_comunidades_v2.comunidad co set miembros_finales = v_fin,
             miembros_iniciales = case when v_primera then v_fin else co.miembros_iniciales end
       where co.id = r.id;

      -- Foto para el CRR: la primera, y después lunes y jueves, una por día. Siempre cuadra: anterior + nuevos − salidas = actual.
      if (v_primera or extract(isodow from p_hoy) in (1, 4))
         and not exists (select 1 from crm_comunidades_v2.carga_miembros m where m.comunidad_id = r.id and m.lista_completa
                           and (m.cargada_en at time zone 'America/Argentina/Buenos_Aires')::date = p_hoy) then
        v_ant_en := null; v_ant := 0;
        select m.cargada_en, m.numeros_validos into v_ant_en, v_ant from crm_comunidades_v2.carga_miembros m
         where m.comunidad_id = r.id and m.lista_completa order by m.cargada_en desc limit 1;
        select count(*) into v_nue from crm_comunidades_v2.miembro_comunidad mc
         where mc.comunidad_id = r.id and mc.salio_en is null and (v_ant_en is null or mc.actualizado_en > v_ant_en);
        v_sal := case when v_ant_en is null then 0 else greatest(v_ant + v_nue - v_fin, 0) end;
        v_nue := case when v_ant_en is null then v_fin else greatest(v_fin - v_ant + v_sal, 0) end;
        insert into crm_comunidades_v2.carga_miembros
          (cliente_id, comunidad_id, archivo, cargada_por, filas_leidas, numeros_validos, nuevos, salieron, uso_como_mi, lista_completa)
        values (r.cliente_id, r.id, 'conteo automático', 'conteo automático', v_fin, v_fin, v_nue, v_sal, v_primera, true)
        returning id into v_carga;
      end if;
    end if;

    v_filas := v_filas || jsonb_build_array(jsonb_build_object(
      'cliente', r.cliente, 'comunidad', r.nombre, 'crm', v_act, 'conteo', cardinality(r.tels), 'altas', v_altas, 'bajas', v_bajas,
      'estado', v_estado, 'comunidad_nueva', r.id = any (v_nuevas), 'cliente_nuevo', r.cliente_id = any (v_cli_nuevos)));
  end loop;

  if not p_cargar then
    -- Ensayo: se deshace todo lo hecho dentro del bloque que llamó, devolviendo igual el resultado.
    raise exception using errcode = 'CN001', message = 'ensayo', detail = jsonb_build_object('grupos', v_filas, 'problemas', v_problemas)::text;
  end if;
  return jsonb_build_object('grupos', v_filas, 'problemas', v_problemas);
end;
$$;

-- La entrada del programa. p_conteo: [{"grupo_id", "grupo", "comunidad_wsp", "telefonos": [...]}]
create or replace function crm_comunidades_v2.sincronizar_conteo(p_clave text, p_conteo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = crm_comunidades_v2, public, extensions
as $$
declare v_hash text; v_cargar boolean; v_res jsonb; v_detalle text; v_modo text;
begin
  select clave_hash, carga_habilitada into v_hash, v_cargar from crm_comunidades_v2.config_conteo_automatico where id;
  if v_hash is null or p_clave is null or encode(digest(p_clave, 'sha256'), 'hex') <> v_hash then
    raise exception 'Clave de conteo incorrecta' using errcode = '42501';
  end if;
  if jsonb_typeof(p_conteo) is distinct from 'array' or jsonb_array_length(p_conteo) not between 1 and 200 then
    raise exception 'El conteo tiene que traer entre 1 y 200 grupos';
  end if;

  v_modo := case when v_cargar then 'carga' else 'comparacion' end;
  begin
    v_res := crm_comunidades_v2._sincronizar_conteo(p_conteo, (now() at time zone 'America/Argentina/Buenos_Aires')::date, v_cargar);
  exception when sqlstate 'CN001' then
    get stacked diagnostics v_detalle = pg_exception_detail;
    v_res := v_detalle::jsonb;
  end;
  insert into crm_comunidades_v2.conteo_automatico_registro (modo, detalle) values (v_modo, v_res);
  return v_res || jsonb_build_object('modo', v_modo);
end;
$$;

revoke all on function crm_comunidades_v2._palabras(text), crm_comunidades_v2._nombre_limpio(text),
  crm_comunidades_v2._sincronizar_conteo(jsonb, date, boolean) from public, anon, authenticated;
revoke all on function crm_comunidades_v2.sincronizar_conteo(text, jsonb) from public, authenticated;
grant execute on function crm_comunidades_v2.sincronizar_conteo(text, jsonb) to anon, service_role;

drop function if exists crm_comunidades_v2.comparar_conteo_automatico(text, text, jsonb);
