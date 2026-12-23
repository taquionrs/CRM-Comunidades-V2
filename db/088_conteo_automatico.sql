-- 088 — Conteo automático de miembros de WhatsApp, etapa 1: modo comparación.
--
-- El programa del servidor (repo conteo-miembros-wsp) envía una vez por día los teléfonos de cada grupo. Esta entrada los
-- compara con los miembros que el CRM tiene hoy y devuelve SOLO CANTIDADES. No modifica miembros, comunidades ni cargas.
--
-- Seguridad:
--   - la llama el programa (sin usuario), con una clave propia distinta de la clave de carga; en la base queda solo su hash,
--     que carga una persona (docs/how-to/conteo-automatico.md). Sin hash cargado, rechaza todo.
--   - no devuelve ni guarda teléfonos.
--
-- Qué crea:
--   config_conteo_automatico     el hash de la clave del programa
--   conteo_automatico_registro   una fila por envío, con las cantidades por comunidad
--   comparar_conteo_automatico   la entrada

create table if not exists crm_comunidades_v2.config_conteo_automatico (
  id             boolean primary key default true check (id),
  clave_hash     text not null check (clave_hash ~ '^[0-9a-f]{64}$'),
  actualizado_en timestamptz not null default clock_timestamp()
);

create table if not exists crm_comunidades_v2.conteo_automatico_registro (
  id          bigint generated always as identity primary key,
  recibido_en timestamptz not null default clock_timestamp(),
  cliente_id  uuid not null references crm_comunidades_v2.cliente(id) on delete cascade,
  detalle     jsonb not null
);
create index if not exists idx_conteo_auto_reg on crm_comunidades_v2.conteo_automatico_registro (cliente_id, recibido_en desc);

alter table crm_comunidades_v2.config_conteo_automatico enable row level security;
alter table crm_comunidades_v2.conteo_automatico_registro enable row level security;
revoke all on crm_comunidades_v2.config_conteo_automatico, crm_comunidades_v2.conteo_automatico_registro from anon, authenticated;
grant select, insert, update on crm_comunidades_v2.config_conteo_automatico, crm_comunidades_v2.conteo_automatico_registro to service_role;
comment on table crm_comunidades_v2.config_conteo_automatico is
  'Hash (sha256) de la clave del programa de conteo. El valor real no se guarda en el repositorio.';
comment on table crm_comunidades_v2.conteo_automatico_registro is
  'Cada conteo automático recibido: solo cantidades por comunidad, sin teléfonos.';

-- p_cliente: slug del cliente. p_conteo: [{"comunidad": "Boedo", "telefonos": ["549...", ...]}]
create or replace function crm_comunidades_v2.comparar_conteo_automatico(p_clave text, p_cliente text, p_conteo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = crm_comunidades_v2, public, extensions
as $$
declare
  v_hash text; v_cliente uuid; v_grupo jsonb; v_nombre text; v_com uuid; v_tels text[];
  v_crm int; v_conteo int; v_altas int; v_bajas int; v_detalle jsonb := '[]'::jsonb; v_vistas uuid[] := '{}'; v_sin jsonb := '[]'::jsonb;
begin
  select clave_hash into v_hash from crm_comunidades_v2.config_conteo_automatico where id;
  if v_hash is null or p_clave is null or encode(digest(p_clave, 'sha256'), 'hex') <> v_hash then
    raise exception 'Clave de conteo incorrecta' using errcode = '42501';
  end if;

  select c.id into v_cliente from crm_comunidades_v2.cliente c where c.slug = p_cliente;
  if v_cliente is null then raise exception 'El cliente no existe'; end if;
  if jsonb_typeof(p_conteo) is distinct from 'array' or jsonb_array_length(p_conteo) not between 1 and 50 then
    raise exception 'El conteo tiene que traer entre 1 y 50 comunidades';
  end if;

  for v_grupo in select e from jsonb_array_elements(p_conteo) e loop
    v_nombre := btrim(coalesce(v_grupo->>'comunidad', ''));
    select co.id into v_com from crm_comunidades_v2.comunidad co
     where co.cliente_id = v_cliente and not co.oculta
       and crm_comunidades_v2.normalizar_nombre(co.nombre) = crm_comunidades_v2.normalizar_nombre(v_nombre);
    -- Un grupo que el CRM no tiene (u oculta) no frena la comparación del resto: se informa.
    if v_com is null then v_sin := v_sin || to_jsonb(v_nombre); continue; end if;
    if v_com = any(v_vistas) then raise exception 'La comunidad "%" viene repetida', v_nombre; end if;
    v_vistas := v_vistas || v_com;

    if jsonb_typeof(v_grupo->'telefonos') is distinct from 'array' or jsonb_array_length(v_grupo->'telefonos') not between 1 and 20000 then
      raise exception 'La lista de "%" está vacía o es demasiado larga', v_nombre;
    end if;
    select coalesce(array_agg(distinct t), '{}') into v_tels
      from jsonb_array_elements_text(v_grupo->'telefonos') t where t ~ '^[0-9]{8,15}$';
    v_conteo := cardinality(v_tels);
    if v_conteo = 0 then raise exception 'La lista de "%" no tiene ningún número válido', v_nombre; end if;

    select count(*), count(*) filter (where mc.telefono_id <> all (v_tels)) into v_crm, v_bajas
      from crm_comunidades_v2.miembro_comunidad mc where mc.comunidad_id = v_com and mc.salio_en is null;
    v_altas := v_conteo - (v_crm - v_bajas);

    v_detalle := v_detalle || jsonb_build_array(jsonb_build_object(
      'comunidad', v_nombre, 'crm', v_crm, 'conteo', v_conteo, 'altas', v_altas, 'bajas', v_bajas));
  end loop;

  if jsonb_array_length(v_detalle) = 0 then raise exception 'Ninguna de las comunidades del conteo existe en el CRM para este cliente'; end if;

  insert into crm_comunidades_v2.conteo_automatico_registro (cliente_id, detalle) values (v_cliente, v_detalle);
  return jsonb_build_object('modo', 'comparacion', 'comunidades', v_detalle, 'sin_comparar', v_sin);
end;
$$;
revoke all on function crm_comunidades_v2.comparar_conteo_automatico(text, text, jsonb) from public, authenticated;
grant execute on function crm_comunidades_v2.comparar_conteo_automatico(text, text, jsonb) to anon, service_role;
