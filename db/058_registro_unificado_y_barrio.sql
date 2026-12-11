-- ============================================================================
-- PR — Registro unificado de personas (con su ORIGEN) y barrio donde vive la persona
-- ============================================================================
-- Hoy las personas entran al CRM por tres puertas que casi no se cruzan: el bot (ManyChat → evento_crudo), las listas de miembros
-- de los grupos (miembro_comunidad) y los formularios de las landings (landings.form_submissions). Esta migración suma, SIN tocar nada
-- de lo que ya existe (ni la atribución ni ninguna métrica):
--
--   1) usuario_curado.barrio_vive  → el barrio donde VIVE la persona (decisión de Juan, 10/12/2026). Es un dato distinto de la
--      comunidad atribuida (barrio de la campaña). Hoy queda vacío; lo completa la función de altas de las landings (migración
--      aparte, admin/migraciones/2026-12-11_barrio-en-el-crm.sql de Landing-taquion) y, a futuro, la pantalla Contactos.
--   2) registro_unificado(cliente, desde, hasta, origen, limite) → una fila por HECHO de cualquier fuente, con la columna ORIGEN:
--        'Bot de WhatsApp' · 'Instagram' · 'Lista de miembros' · 'Formulario web' · 'Formulario de encuentro'
--      más una clave de persona (últimos 10 dígitos del teléfono; las personas de Instagram quedan con su ig:<id> hasta que den un
--      teléfono). SOLO LEE. Es la base de Data_Cruda unificada y de la ficha de Contactos.
--
-- Dato personal (teléfonos): solo Marketing (o la clave de servicio), igual que respuestas_formularios. Sin el esquema landings
-- (otro ambiente) la fuente de formularios simplemente no aparece. Aplicar después de 057. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

alter table crm_comunidades_v2.usuario_curado add column if not exists barrio_vive text;
comment on column crm_comunidades_v2.usuario_curado.barrio_vive is
  'Barrio donde VIVE la persona (lista de barrios de CABA o "Otro"), tal como lo declaró en un formulario. No es la comunidad atribuida (barrio de la campaña). Null = no lo sabemos.';

create or replace function crm_comunidades_v2.registro_unificado(
  p_cliente uuid,
  p_desde   date default null,
  p_hasta   date default null,
  p_origen  text default null,
  p_limite  int  default 2000
)
returns table (fecha timestamptz, origen text, persona_clave text, telefono text,
               comunidad_id uuid, comunidad text, detalle text, referencia text)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_slug text;
  v_lim  int := least(greatest(coalesce(p_limite, 2000), 1), 20000);
  v_sql  text;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'El registro unificado de personas es solo para el rol Marketing' using errcode = '42501';
  end if;

  select c.slug into v_slug from crm_comunidades_v2.cliente c where c.id = p_cliente;
  if v_slug is null then
    return;
  end if;

  -- 1) Bot: cada evento crudo (WhatsApp o Instagram según el identificador).
  v_sql := $q$
    select e.recibido_en as fecha,
           case when e.telefono_id like 'ig:%' then 'Instagram' else 'Bot de WhatsApp' end as origen,
           case when e.telefono_id ~ '^[0-9]+$' then right(e.telefono_id, 10) else e.telefono_id end as persona_clave,
           e.telefono_id as telefono,
           e.comunidad_id,
           c.nombre as comunidad,
           'Entrada al flow'::text as detalle,
           e.id::text as referencia
      from crm_comunidades_v2.evento_crudo e
      left join crm_comunidades_v2.comunidad c on c.id = e.comunidad_id
     where e.cliente_id = $1 and $2::text is not null
  $q$
  -- 2) Listas de miembros: el ingreso al grupo (con la salida en el detalle si ya se fue).
  || $q$
    union all
    select (m.fecha::timestamp at time zone 'America/Argentina/Buenos_Aires'),
           'Lista de miembros',
           right(m.telefono_id, 10),
           m.telefono_id,
           m.comunidad_id,
           c.nombre,
           case when m.salio_en is null then 'Sigue en el grupo' else 'Salió el ' || to_char(m.salio_en, 'DD/MM/YYYY') end,
           m.comunidad_id::text || ':' || m.telefono_id
      from crm_comunidades_v2.miembro_comunidad m
      left join crm_comunidades_v2.comunidad c on c.id = m.comunidad_id
     where m.cliente_id = $1
  $q$;

  -- 3) Formularios de las landings del cliente (mismas reglas que respuestas_formularios: landing = slug o asignada en landings.config).
  if to_regclass('landings.form_submissions') is not null then
    v_sql := v_sql || $q$
    union all
    select f.created_at,
           case when left(coalesce(f.form_id, ''), 4) = 'enc-' then 'Formulario de encuentro' else 'Formulario web' end,
           case when length(t.dig) >= 8 then right(t.dig, 10) else null end,
           case when length(t.dig) >= 8 then t.dig else null end,
           null::uuid,
           null::text,
           coalesce(f.form_name, f.form_id) || ' (' || f.landing || ')',
           f.id::text
      from landings.form_submissions f
    $q$
    || case when to_regclass('landings.config') is not null
            then ' left join landings.config m on m.clave = ''crm_cliente:'' || f.landing ' else '' end
    || $q$
      cross join lateral (
        select regexp_replace(coalesce((
          select a->>'value'
            from jsonb_array_elements(case when jsonb_typeof(f.answers) = 'array' then f.answers else '[]'::jsonb end) a
           where a->>'id' = 'telefono' or coalesce(a->>'label', '') ~* 'tel[eé]fono|whats|celu'
           limit 1), ''), '\D', '', 'g') as dig
      ) t
     where $2 = $q$
    || case when to_regclass('landings.config') is not null then 'coalesce(m.valor, f.landing)' else 'f.landing' end;
  end if;

  return query execute
    'select u.* from (' || v_sql || ') u'
    || ' where ($3::date is null or (u.fecha at time zone ''America/Argentina/Buenos_Aires'')::date >= $3::date)'
    || '   and ($4::date is null or (u.fecha at time zone ''America/Argentina/Buenos_Aires'')::date <= $4::date)'
    || '   and ($5::text is null or u.origen = $5::text)'
    || ' order by u.fecha desc, u.referencia desc limit $6::int'
    using p_cliente, v_slug, p_desde, p_hasta, p_origen, v_lim;
end;
$f$;

revoke all on function crm_comunidades_v2.registro_unificado(uuid, date, date, text, int) from public, anon;
grant execute on function crm_comunidades_v2.registro_unificado(uuid, date, date, text, int) to authenticated, service_role;
comment on function crm_comunidades_v2.registro_unificado(uuid, date, date, text, int) is
  'Registro unificado de personas: una fila por hecho de cualquier fuente (bot de WhatsApp, Instagram, lista de miembros, formulario web, formulario de encuentro) con su ORIGEN y la clave de persona (últimos 10 dígitos del teléfono). Del más nuevo al más viejo, período en fechas de Argentina. Solo Marketing. Solo lee: no cambia la atribución ni ninguna métrica.';
