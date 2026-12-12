-- ============================================================================
-- PR — Menú predeterminado del equipo
-- ============================================================================
-- Un administrador arma el orden del menú (áreas, pantallas de cada área y cuáles se ven) y lo guarda como PREDETERMINADO: es el menú que ve todo el
-- equipo mientras no arme el suyo. Cada persona puede después personalizar el suyo (eso sigue guardándose en su navegador, no acá).
-- Es una tabla NUEVA de una sola fila: no toca ninguna tabla existente ni los caminos de carga.
--   menu_predeterminado          → la fila única: config (areas, orden, ocultas), quién la guardó y cuándo.
--   menu_predeterminado()        → devuelve {config, actualizado_por, actualizado_en} o null si no hay. Lo puede leer cualquier usuario del CRM.
--   guardar_menu_predeterminado(config) → solo administradores. Valida que sean listas de claves cortas; con null borra el predeterminado.
-- Aplicar después de 071. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.menu_predeterminado (
  id             boolean primary key default true check (id),
  config         jsonb not null,
  actualizado_por text not null default 'sin usuario',
  actualizado_en timestamptz not null default now()
);
alter table crm_comunidades_v2.menu_predeterminado enable row level security;
revoke all on crm_comunidades_v2.menu_predeterminado from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.menu_predeterminado to service_role;
comment on table crm_comunidades_v2.menu_predeterminado is
  'Menú predeterminado del equipo (una sola fila). Solo se lee y escribe con las funciones de abajo.';

create or replace function crm_comunidades_v2.menu_predeterminado()
returns jsonb
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v record;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_usuario_crm()) then
    raise exception 'Sin acceso al CRM' using errcode = '42501';
  end if;
  select m.config, m.actualizado_por, m.actualizado_en into v from crm_comunidades_v2.menu_predeterminado m where m.id;
  if not found then return null; end if;
  return jsonb_build_object('config', v.config, 'actualizado_por', v.actualizado_por, 'actualizado_en', v.actualizado_en);
end;
$f$;

create or replace function crm_comunidades_v2.guardar_menu_predeterminado(p_config jsonb)
returns void
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_actor text;
  v_clave text;
  v_lista jsonb;
  v_el    jsonb;
  v_config jsonb := '{}'::jsonb;
begin
  if nullif(current_setting('request.jwt.claims', true), '') is null or auth.role() = 'service_role' then
    v_actor := 'servicio';
  else
    v_actor := crm_comunidades_v2._exigir_admin_crm();
  end if;
  if p_config is null or p_config = 'null'::jsonb then
    delete from crm_comunidades_v2.menu_predeterminado where id;
    return;
  end if;
  if jsonb_typeof(p_config) <> 'object' then raise exception 'El menú no es válido' using errcode = '22023'; end if;
  foreach v_clave in array array['areas', 'orden', 'ocultas'] loop
    v_lista := coalesce(p_config -> v_clave, '[]'::jsonb);
    if jsonb_typeof(v_lista) <> 'array' or jsonb_array_length(v_lista) > 40 then
      raise exception 'El menú no es válido (%).', v_clave using errcode = '22023';
    end if;
    for v_el in select * from jsonb_array_elements(v_lista) loop
      if jsonb_typeof(v_el) <> 'string' or (v_el #>> '{}') !~ '^[a-z_]{1,40}$' then
        raise exception 'El menú no es válido (%).', v_clave using errcode = '22023';
      end if;
    end loop;
    v_config := v_config || jsonb_build_object(v_clave, v_lista);
  end loop;
  insert into crm_comunidades_v2.menu_predeterminado (id, config, actualizado_por, actualizado_en)
  values (true, v_config, v_actor, now())
  on conflict (id) do update set config = excluded.config, actualizado_por = excluded.actualizado_por, actualizado_en = now();
end;
$f$;

revoke all on function crm_comunidades_v2.menu_predeterminado() from public, anon;
revoke all on function crm_comunidades_v2.guardar_menu_predeterminado(jsonb) from public, anon;
grant execute on function crm_comunidades_v2.menu_predeterminado() to authenticated, service_role;
grant execute on function crm_comunidades_v2.guardar_menu_predeterminado(jsonb) to authenticated, service_role;
