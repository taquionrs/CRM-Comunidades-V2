-- ============================================================================
-- PR — Segmentos guardados en Contactos (Fase 3, parte 3b)
-- ============================================================================
-- Un SEGMENTO es una combinación de filtros de Contactos con nombre (por ejemplo «En riesgo, solo del bot») para volver a usarla con un clic.
-- Se guardan por cliente y los ve todo el equipo de Marketing. Es una tabla NUEVA: no toca ninguna tabla existente ni los caminos de carga.
--   segmento_guardado            → una fila por segmento: nombre (único por cliente, sin distinguir mayúsculas), filtros, quién lo creó y cuándo.
--   guardar_segmento(...)        → crea el segmento (o reemplaza los filtros si ya existe uno con ese nombre). Valida nombre y filtros. Hasta 30 por cliente.
--   segmentos_guardados(cliente) → los lista, del más nuevo al más viejo. Solo lee.
--   borrar_segmento(cliente, id) → lo borra. Solo borra un segmento de ese cliente.
-- Filtros que se aceptan (el resto se ignora): busqueda (texto, hasta 100), origen (uno de los 5 o 'todos'), etapa (una de las 7 o 'todas'), soloGrupo (sí/no).
-- Solo Marketing (o la clave de servicio). Aplicar después de 066. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.segmento_guardado (
  id         uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references crm_comunidades_v2.cliente (id) on delete cascade,
  nombre     text not null check (char_length(nombre) between 1 and 60),
  filtros    jsonb not null default '{}'::jsonb,
  creado_por text not null default 'sin usuario',
  creado_en  timestamptz not null default now()
);
create unique index if not exists segmento_guardado_nombre_uq on crm_comunidades_v2.segmento_guardado (cliente_id, lower(nombre));
alter table crm_comunidades_v2.segmento_guardado enable row level security;
revoke all on crm_comunidades_v2.segmento_guardado from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.segmento_guardado to service_role;
comment on table crm_comunidades_v2.segmento_guardado is
  'Segmentos de Contactos guardados con nombre (combinación de filtros), por cliente. Solo se lee y escribe con las funciones de Marketing.';

create or replace function crm_comunidades_v2.guardar_segmento(p_cliente uuid, p_nombre text, p_filtros jsonb)
returns uuid
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_nombre  text := left(btrim(coalesce(p_nombre, '')), 60);
  v_origen  text := coalesce(p_filtros ->> 'origen', 'todos');
  v_etapa   text := coalesce(p_filtros ->> 'etapa', 'todas');
  v_filtros jsonb;
  v_id      uuid;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Guardar segmentos es solo para el rol Marketing' using errcode = '42501';
  end if;
  if v_nombre = '' then raise exception 'Poné un nombre para el segmento' using errcode = '22023'; end if;
  if p_filtros is null or jsonb_typeof(p_filtros) <> 'object' then raise exception 'Los filtros no son válidos' using errcode = '22023'; end if;
  if v_origen <> all (array['todos', 'Bot de WhatsApp', 'Instagram', 'Lista de miembros', 'Formulario web', 'Formulario de encuentro']) then
    raise exception 'El origen elegido no existe' using errcode = '22023';
  end if;
  if v_etapa <> all (array['todas', 'salio', 'embajador', 'en_riesgo', 'participa', 'nuevo', 'en_grupo', 'contacto']) then
    raise exception 'La etapa elegida no existe' using errcode = '22023';
  end if;
  v_filtros := jsonb_build_object('busqueda', left(btrim(coalesce(p_filtros ->> 'busqueda', '')), 100),
                                  'origen', v_origen, 'etapa', v_etapa,
                                  'soloGrupo', coalesce((p_filtros ->> 'soloGrupo') = 'true', false));
  if not exists (select 1 from crm_comunidades_v2.segmento_guardado s where s.cliente_id = p_cliente and lower(s.nombre) = lower(v_nombre))
     and (select count(*) from crm_comunidades_v2.segmento_guardado s where s.cliente_id = p_cliente) >= 30 then
    raise exception 'Ya hay 30 segmentos guardados: borrá alguno para guardar otro' using errcode = '22023';
  end if;

  insert into crm_comunidades_v2.segmento_guardado (cliente_id, nombre, filtros, creado_por)
  values (p_cliente, v_nombre, v_filtros, coalesce(auth.jwt() ->> 'email', 'sin usuario'))
  on conflict (cliente_id, lower(nombre)) do update set filtros = excluded.filtros, creado_por = excluded.creado_por, creado_en = now()
  returning id into v_id;
  return v_id;
end;
$f$;

create or replace function crm_comunidades_v2.segmentos_guardados(p_cliente uuid)
returns table (id uuid, nombre text, filtros jsonb, creado_por text, creado_en timestamptz)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Los segmentos guardados son solo para el rol Marketing' using errcode = '42501';
  end if;
  return query select s.id, s.nombre, s.filtros, s.creado_por, s.creado_en
                 from crm_comunidades_v2.segmento_guardado s where s.cliente_id = p_cliente order by s.creado_en desc;
end;
$f$;

create or replace function crm_comunidades_v2.borrar_segmento(p_cliente uuid, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_n int;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Borrar segmentos es solo para el rol Marketing' using errcode = '42501';
  end if;
  delete from crm_comunidades_v2.segmento_guardado where cliente_id = p_cliente and id = p_id;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$f$;

revoke all on function crm_comunidades_v2.guardar_segmento(uuid, text, jsonb) from public, anon;
revoke all on function crm_comunidades_v2.segmentos_guardados(uuid) from public, anon;
revoke all on function crm_comunidades_v2.borrar_segmento(uuid, uuid) from public, anon;
grant execute on function crm_comunidades_v2.guardar_segmento(uuid, text, jsonb) to authenticated, service_role;
grant execute on function crm_comunidades_v2.segmentos_guardados(uuid) to authenticated, service_role;
grant execute on function crm_comunidades_v2.borrar_segmento(uuid, uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.guardar_segmento(uuid, text, jsonb) is
  'Guarda (o reemplaza, si el nombre ya existe) un segmento de Contactos: nombre y filtros validados. Hasta 30 por cliente. Solo Marketing.';
comment on function crm_comunidades_v2.segmentos_guardados(uuid) is
  'Lista los segmentos guardados de un cliente, del más nuevo al más viejo. Solo Marketing. Solo lee.';
comment on function crm_comunidades_v2.borrar_segmento(uuid, uuid) is
  'Borra un segmento guardado de ese cliente. Devuelve si había algo para borrar. Solo Marketing.';
