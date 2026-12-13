-- ============================================================================
-- Encuentros: plazo de la meta («Meta seleccionada: 30D»)
-- ============================================================================
-- Cada encuentro tiene un cupo (la meta de lugares). Esto suma EN CUÁNTOS DÍAS se espera llenarlo, para mostrarlo en la pestaña Encuentros del CRM
-- junto con los días que quedan y si el ritmo de anotados alcanza. SOLO CAMBIOS ADITIVOS: una tabla y dos funciones; no toca Norte-KPI ni los encuentros.
--
--   encuentro_meta              → una fila por (página, encuentro) con el plazo elegido en días (7, 14, 21, 30, 45, 60 o 90), quién y cuándo.
--   fijar_meta_encuentro(...)   → elige el plazo; con null lo borra. Valida que el encuentro esté publicado. Solo Marketing.
--   metas_encuentros()          → plazos elegidos + «desde» = día en que el encuentro se publicó por primera vez (si no se puede saber, el día en que
--                                  se eligió el plazo). Solo Marketing. Solo lee.
-- Aplicar después de 075. Idempotente. Después: notify pgrst, 'reload schema';
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.encuentro_meta (
  landing      text not null,
  encuentro_id text not null,
  dias         int  not null check (dias in (7, 14, 21, 30, 45, 60, 90)),
  elegida_por  text not null default 'sin usuario',
  elegida_en   timestamptz not null default now(),
  primary key (landing, encuentro_id)
);
alter table crm_comunidades_v2.encuentro_meta enable row level security;
revoke all on crm_comunidades_v2.encuentro_meta from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.encuentro_meta to service_role;
comment on table crm_comunidades_v2.encuentro_meta is
  'Plazo de la meta de cada encuentro, en días (en cuánto se espera llenar el cupo): una fila por (página, encuentro), con quién y cuándo lo eligió. Solo se escribe con fijar_meta_encuentro().';

create or replace function crm_comunidades_v2.fijar_meta_encuentro(p_landing text, p_encuentro text, p_dias int)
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
    raise exception 'Elegir la meta de un encuentro es solo para el rol Marketing' using errcode = '42501';
  end if;
  if coalesce(p_landing, '') = '' or coalesce(p_encuentro, '') = '' then
    raise exception 'Faltan datos para elegir la meta (página o encuentro)' using errcode = '22023';
  end if;
  if p_dias is not null and p_dias not in (7, 14, 21, 30, 45, 60, 90) then
    raise exception 'El plazo tiene que ser de 7, 14, 21, 30, 45, 60 o 90 días' using errcode = '22023';
  end if;
  if to_regclass('landings.content_versions') is null then
    raise exception 'No se pudo comprobar el encuentro' using errcode = '22023';
  end if;
  select exists (
    select 1 from crm_comunidades_v2.encuentros_publicados() ep, jsonb_array_elements(ep.encuentros) e
     where ep.landing = p_landing and e->>'id' = p_encuentro) into v_ok;
  if not v_ok then
    raise exception 'Ese encuentro no está publicado en esa página' using errcode = '22023';
  end if;

  if p_dias is null then
    delete from crm_comunidades_v2.encuentro_meta where landing = p_landing and encuentro_id = p_encuentro;
  else
    insert into crm_comunidades_v2.encuentro_meta (landing, encuentro_id, dias, elegida_por, elegida_en)
    values (p_landing, p_encuentro, p_dias, coalesce(auth.jwt() ->> 'email', 'sin usuario'), now())
    on conflict (landing, encuentro_id) do update
      set dias = excluded.dias, elegida_por = excluded.elegida_por, elegida_en = excluded.elegida_en;
  end if;
end;
$f$;
revoke all on function crm_comunidades_v2.fijar_meta_encuentro(text, text, int) from public, anon;
grant execute on function crm_comunidades_v2.fijar_meta_encuentro(text, text, int) to authenticated, service_role;
comment on function crm_comunidades_v2.fijar_meta_encuentro(text, text, int) is
  'Elige el plazo (7, 14, 21, 30, 45, 60 o 90 días) en que se espera llenar el cupo de un encuentro publicado; con null borra la elección. Guarda quién y cuándo. Solo Marketing.';

create or replace function crm_comunidades_v2.metas_encuentros()
returns table (landing text, encuentro_id text, dias int, desde date, elegida_por text, elegida_en timestamptz)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Las metas de los encuentros son solo para el rol Marketing' using errcode = '42501';
  end if;
  return query
    select m.landing, m.encuentro_id, m.dias,
           coalesce(
             case when to_regclass('landings.content_versions') is null then null else
               (select min((v.created_at at time zone 'America/Argentina/Buenos_Aires')::date)
                  from landings.content_versions v
                 where v.landing = m.landing
                   and jsonb_typeof(v.state->'__encuentros') = 'array'
                   and v.state->'__encuentros' @> jsonb_build_array(jsonb_build_object('id', m.encuentro_id)))
             end,
             (m.elegida_en at time zone 'America/Argentina/Buenos_Aires')::date),
           m.elegida_por, m.elegida_en
      from crm_comunidades_v2.encuentro_meta m
     order by m.landing, m.encuentro_id;
end;
$f$;
revoke all on function crm_comunidades_v2.metas_encuentros() from public, anon;
grant execute on function crm_comunidades_v2.metas_encuentros() to authenticated, service_role;
comment on function crm_comunidades_v2.metas_encuentros() is
  'Plazo de la meta de cada encuentro con su fecha de inicio (primera publicación del encuentro; si no se sabe, el día en que se eligió). Solo Marketing. Solo lee.';
