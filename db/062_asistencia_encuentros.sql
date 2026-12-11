-- ============================================================================
-- PR — Encuentros con asistencia (Fase 4 del roadmap): marcar quién fue a cada encuentro
-- ============================================================================
-- Los encuentros se cargan y publican en Norte-KPI y las anotaciones llegan como respuestas del formulario 'enc-<id>' (db/055, db/056).
-- Esto suma lo que faltaba: anotar a mano si cada persona ASISTIÓ. SOLO CAMBIOS ADITIVOS (una tabla nueva y dos funciones): no toca
-- ninguna tabla existente ni los caminos de carga.
--
--   encuentro_asistencia          → una fila por (página, encuentro, persona) con asistió sí/no, quién lo marcó y cuándo.
--                                   Persona = la clave de Contactos (últimos 10 dígitos del teléfono). Sin marca = no se sabe todavía.
--   marcar_asistencia(...)        → pone «asistió» o «no asistió»; con null borra la marca. Valida que el encuentro esté publicado. Solo Marketing.
--   asistencia_encuentros()       → todas las marcas, para mostrarlas. Solo Marketing. Solo lee.
-- Aplicar después de 061. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.encuentro_asistencia (
  landing      text not null,
  encuentro_id text not null,
  persona_clave text not null,
  asistio      boolean not null,
  marcado_por  text not null default 'sin usuario',
  marcado_en   timestamptz not null default now(),
  primary key (landing, encuentro_id, persona_clave),
  check (persona_clave ~ '^[0-9]{8,10}$' or persona_clave ~ '^ig:[0-9]{5,}$')
);
alter table crm_comunidades_v2.encuentro_asistencia enable row level security;
revoke all on crm_comunidades_v2.encuentro_asistencia from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.encuentro_asistencia to service_role;
comment on table crm_comunidades_v2.encuentro_asistencia is
  'Asistencia a encuentros marcada a mano: una fila por (página, encuentro, persona) con asistió sí/no, quién lo marcó y cuándo. Persona = clave de Contactos (últimos 10 dígitos del teléfono). Dato personal: solo se lee y escribe con las funciones de Marketing.';

create or replace function crm_comunidades_v2.marcar_asistencia(p_landing text, p_encuentro text, p_clave text, p_asistio boolean)
returns void
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_ok boolean;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Marcar la asistencia es solo para el rol Marketing' using errcode = '42501';
  end if;
  if coalesce(p_landing, '') = '' or coalesce(p_encuentro, '') = '' or coalesce(p_clave, '') !~ '^([0-9]{8,10}|ig:[0-9]{5,})$' then
    raise exception 'Faltan datos para marcar la asistencia (página, encuentro o persona)' using errcode = '22023';
  end if;
  -- El encuentro tiene que estar publicado en esa página (si el esquema landings no existe, no se puede validar y se rechaza).
  if to_regclass('landings.content_versions') is null then
    raise exception 'No se pudo comprobar el encuentro' using errcode = '22023';
  end if;
  select exists (
    select 1 from crm_comunidades_v2.encuentros_publicados() ep, jsonb_array_elements(ep.encuentros) e
     where ep.landing = p_landing and e->>'id' = p_encuentro) into v_ok;
  if not v_ok then
    raise exception 'Ese encuentro no está publicado en esa página' using errcode = '22023';
  end if;

  if p_asistio is null then
    delete from crm_comunidades_v2.encuentro_asistencia where landing = p_landing and encuentro_id = p_encuentro and persona_clave = p_clave;
  else
    insert into crm_comunidades_v2.encuentro_asistencia (landing, encuentro_id, persona_clave, asistio, marcado_por, marcado_en)
    values (p_landing, p_encuentro, p_clave, p_asistio, coalesce(auth.jwt() ->> 'email', 'sin usuario'), now())
    on conflict (landing, encuentro_id, persona_clave) do update
      set asistio = excluded.asistio, marcado_por = excluded.marcado_por, marcado_en = excluded.marcado_en;
  end if;
end;
$f$;

revoke all on function crm_comunidades_v2.marcar_asistencia(text, text, text, boolean) from public, anon;
grant execute on function crm_comunidades_v2.marcar_asistencia(text, text, text, boolean) to authenticated, service_role;
comment on function crm_comunidades_v2.marcar_asistencia(text, text, text, boolean) is
  'Marca si una persona (clave de Contactos) asistió a un encuentro publicado: true/false, o null para borrar la marca. Guarda quién y cuándo. Solo Marketing.';

create or replace function crm_comunidades_v2.asistencia_encuentros()
returns table (landing text, encuentro_id text, persona_clave text, asistio boolean, marcado_por text, marcado_en timestamptz)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'La asistencia a encuentros es solo para el rol Marketing' using errcode = '42501';
  end if;
  return query
    select a.landing, a.encuentro_id, a.persona_clave, a.asistio, a.marcado_por, a.marcado_en
      from crm_comunidades_v2.encuentro_asistencia a
     order by a.marcado_en desc;
end;
$f$;

revoke all on function crm_comunidades_v2.asistencia_encuentros() from public, anon;
grant execute on function crm_comunidades_v2.asistencia_encuentros() to authenticated, service_role;
comment on function crm_comunidades_v2.asistencia_encuentros() is
  'Todas las marcas de asistencia a encuentros (página, encuentro, persona, asistió, quién y cuándo). Solo Marketing. Solo lee.';
