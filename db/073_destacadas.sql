-- ============================================================================
-- PR — Destacadas (1 de 4): la base
-- ============================================================================
-- «Destacadas de la semana» (hasta 3 publicaciones de Instagram o YouTube que se muestran en la home de una comunidad) pasa de Norte-KPI al CRM.
-- Esta migración es solo la base: la configuración por cliente y la función que aprueba y publica. No lee ninguna red social (eso lo hace,
-- en las próximas PR, una función del servidor) ni cambia tablas existentes.
--   destacadas_config            → por cliente: la página (landing) donde se publica, la lista de barrios y, si hay, el canal de YouTube.
--   destacadas_de_cliente(cli)   → config + las destacadas vigentes (la clave reservada «__destacadas» del último contenido publicado). Solo Marketing.
--   aprobar_destacadas(cli, semana, items) → valida y publica: agrega una versión de contenido de la página (landings.content_versions) con
--                                  «__destacadas», conservando todo lo demás que ya estaba publicado. Mismas reglas que tenía Norte-KPI. Solo Marketing.
-- Aplicar después de 072. Idempotente. Necesita el esquema «landings» (el mismo proyecto de Supabase) solo al aprobar.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.destacadas_config (
  cliente_id     uuid primary key references crm_comunidades_v2.cliente (id) on delete cascade,
  landing        text not null check (landing ~ '^[a-z0-9-]+$'),
  barrios        text[] not null default '{}',
  youtube_canal  text check (youtube_canal is null or youtube_canal ~ '^[A-Za-z0-9_-]{10,40}$'),
  actualizado_en timestamptz not null default now()
);
alter table crm_comunidades_v2.destacadas_config enable row level security;
revoke all on crm_comunidades_v2.destacadas_config from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.destacadas_config to service_role;
comment on table crm_comunidades_v2.destacadas_config is
  'Configuración de Destacadas por cliente: página donde se publica, barrios posibles y canal de YouTube. Solo se lee con destacadas_de_cliente().';

-- Cortado en Jarrito: la lista de barrios de la maqueta de la home (11), la misma que usaba Norte-KPI (a confirmar con Vane). Sin canal de YouTube todavía.
insert into crm_comunidades_v2.destacadas_config (cliente_id, landing, barrios)
select c.id, 'cortado-en-jarrito',
       array['San Telmo', 'Caballito', 'Palermo', 'Saavedra', 'Monserrat', 'Parque Patricios', 'Villa Devoto', 'Boedo', 'Belgrano', 'Núñez', 'Agronomía']
  from crm_comunidades_v2.cliente c
 where c.slug = 'cortado-en-jarrito'
on conflict (cliente_id) do nothing;

create or replace function crm_comunidades_v2.destacadas_de_cliente(p_cliente uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_cfg      crm_comunidades_v2.destacadas_config;
  v_vigentes jsonb := null;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Destacadas es solo para el rol Marketing' using errcode = '42501';
  end if;
  select * into v_cfg from crm_comunidades_v2.destacadas_config where cliente_id = p_cliente;
  if not found then return null; end if;
  if to_regclass('landings.content_versions') is not null then
    execute 'select state -> ''__destacadas'' from landings.content_versions where landing = $1 order by created_at desc limit 1'
      into v_vigentes using v_cfg.landing;
  end if;
  return jsonb_build_object('landing', v_cfg.landing, 'barrios', to_jsonb(v_cfg.barrios), 'youtube_canal', v_cfg.youtube_canal,
                            'vigentes', v_vigentes);
end;
$f$;

create or replace function crm_comunidades_v2.aprobar_destacadas(p_cliente uuid, p_semana date, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_cfg     crm_comunidades_v2.destacadas_config;
  v_autor   text := coalesce(auth.jwt() ->> 'email', 'servicio');
  v_items   jsonb := '[]'::jsonb;
  v_vistos  text[] := '{}';
  v_it      jsonb;
  v_id      text; v_titulo text; v_url text; v_imagen text; v_barrio text; v_tipo text; v_red text; v_vistas numeric;
  v_previo  jsonb;
  v_mes     text[] := array['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  v_nota    text;
  v_ahora   timestamptz := now();
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Aprobar Destacadas es solo para el rol Marketing' using errcode = '42501';
  end if;
  select * into v_cfg from crm_comunidades_v2.destacadas_config where cliente_id = p_cliente;
  if not found then raise exception 'Este cliente no usa Destacadas' using errcode = '22023'; end if;
  if p_semana is null or extract(isodow from p_semana) <> 1 then
    raise exception 'La semana tiene que empezar un lunes' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Elegí al menos una publicación para destacar.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 3 then
    raise exception 'Se pueden destacar hasta 3 publicaciones.' using errcode = '22023';
  end if;
  if to_regclass('landings.content_versions') is null then
    raise exception 'No está conectado el esquema de las landings: no se puede publicar' using errcode = '22023';
  end if;

  for v_it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_it) <> 'object' then raise exception 'Una publicación no es válida.' using errcode = '22023'; end if;
    v_id     := left(btrim(coalesce(v_it ->> 'id', '')), 60);
    v_titulo := left(btrim(replace(coalesce(v_it ->> 'titulo', ''), E'\r', '')), 120);
    v_url    := left(btrim(coalesce(v_it ->> 'url', '')), 300);
    v_imagen := left(btrim(coalesce(v_it ->> 'imagen', '')), 1500);
    v_barrio := left(btrim(coalesce(v_it ->> 'barrio', '')), 60);
    v_red    := coalesce(v_it ->> 'red', 'instagram');
    if v_id = '' or v_id = any (v_vistos) then raise exception 'Hay una publicación repetida o sin identificador.' using errcode = '22023'; end if;
    v_vistos := v_vistos || v_id;
    if v_titulo = '' then raise exception 'Una de las publicaciones no tiene título.' using errcode = '22023'; end if;
    if v_red not in ('instagram', 'youtube') then raise exception '«%»: la red no es válida.', v_titulo using errcode = '22023'; end if;
    if v_red = 'instagram' and v_url !~ '^https://(www\.)?instagram\.com/' then
      raise exception '«%»: el link de la publicación no es de Instagram.', v_titulo using errcode = '22023';
    end if;
    if v_red = 'youtube' and v_url !~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/' then
      raise exception '«%»: el link del video no es de YouTube.', v_titulo using errcode = '22023';
    end if;
    if v_imagen <> '' and v_imagen !~ '^https://' then
      raise exception '«%»: la imagen tiene una dirección inválida.', v_titulo using errcode = '22023';
    end if;
    if cardinality(v_cfg.barrios) > 0 then
      if v_barrio = '' then raise exception '«%»: falta el barrio. Elegilo antes de aprobar.', v_titulo using errcode = '22023'; end if;
      if not (v_barrio = any (v_cfg.barrios)) then raise exception '«%»: ese barrio no está en la lista.', v_titulo using errcode = '22023'; end if;
    end if;
    v_tipo := case when (v_it ->> 'tipo') in ('reel', 'video', 'foto', 'carrusel') then v_it ->> 'tipo' else 'foto' end;
    v_vistas := case when jsonb_typeof(v_it -> 'vistas') = 'number' and (v_it ->> 'vistas')::numeric >= 0 then round((v_it ->> 'vistas')::numeric) else null end;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'id', v_id, 'red', v_red, 'url', v_url, 'imagen', v_imagen, 'titulo', v_titulo,
      'resumen', left(btrim(replace(coalesce(v_it ->> 'resumen', ''), E'\r', '')), 300),
      'barrio', v_barrio, 'tipo', v_tipo, 'vistas', v_vistas,
      'redaccion', case when v_it ->> 'redaccion' = 'ia' then 'ia' else 'reglas' end,
      'editada', coalesce((v_it ->> 'editada') = 'true', false)));
  end loop;

  execute 'select state from landings.content_versions where landing = $1 order by created_at desc limit 1' into v_previo using v_cfg.landing;
  v_nota := format('Destacadas de la semana del %s %s al %s %s',
                   extract(day from p_semana)::int, v_mes[extract(month from p_semana)::int],
                   extract(day from p_semana + 6)::int, v_mes[extract(month from p_semana + 6)::int]);
  execute 'insert into landings.content_versions (landing, note, author, state) values ($1, $2, $3, $4)'
    using v_cfg.landing, v_nota, v_autor,
          coalesce(v_previo, '{}'::jsonb) || jsonb_build_object('__destacadas', jsonb_build_object(
            'semana', p_semana, 'aprobada_el', v_ahora, 'aprobada_por', v_autor, 'items', v_items));
  return jsonb_build_object('ok', true, 'landing', v_cfg.landing, 'items', jsonb_array_length(v_items));
end;
$f$;

revoke all on function crm_comunidades_v2.destacadas_de_cliente(uuid) from public, anon;
revoke all on function crm_comunidades_v2.aprobar_destacadas(uuid, date, jsonb) from public, anon;
grant execute on function crm_comunidades_v2.destacadas_de_cliente(uuid) to authenticated, service_role;
grant execute on function crm_comunidades_v2.aprobar_destacadas(uuid, date, jsonb) to authenticated, service_role;
comment on function crm_comunidades_v2.destacadas_de_cliente(uuid) is
  'Configuración de Destacadas de un cliente (página, barrios, canal de YouTube) y las destacadas vigentes. Solo Marketing. Solo lee.';
comment on function crm_comunidades_v2.aprobar_destacadas(uuid, date, jsonb) is
  'Valida y publica las destacadas de una semana (1 a 3): agrega una versión de contenido de la página con «__destacadas» y conserva el resto. Solo Marketing.';
