-- ============================================================================
-- PR — Etapas y puntaje de participación de cada persona (Fase 3 del roadmap)
-- ============================================================================
-- personas_etapa(cliente, hoy, clave) devuelve, por persona (la misma clave de Contactos), su ETAPA y su PUNTAJE. Se CALCULA al leer, con lo que
-- ya existe (Contactos db/059, registro unificado db/058, asistencia a encuentros db/062): no guarda nada ni toca ningún camino de carga.
--
-- ETAPAS (reglas decididas por Juan el 11/12/2026; se evalúan en este orden y gana la primera que se cumple):
--   salio      → alguna vez estuvo en una lista de miembros y hoy ya no figura en ningún grupo
--   embajador  → asistió a 2 o más encuentros
--   en_riesgo  → sigue en un grupo pero hace 60 días o más que no tiene ninguna actividad
--   participa  → se anotó a un encuentro, completó un formulario o asistió a uno
--   nuevo      → su primera actividad fue hace menos de 14 días
--   en_grupo   → figura en algún grupo
--   contacto   → el resto: habló con el bot o con Instagram y todavía no entró a un grupo ni participó
-- PUNTAJE = 1 (alta) + 2 (si figura en un grupo) + 2 por cada formulario web completado + 3 por cada anotación a un encuentro + 5 por cada asistencia.
-- «hoy» es la fecha de Argentina (se puede pasar otra para probar). p_clave limita el resultado a una persona (la ficha).
-- Solo Marketing (o la clave de servicio). SOLO LEE. Aplicar después de 063. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.personas_etapa(p_cliente uuid, p_hoy date default null, p_clave text default null)
returns table (persona_clave text, etapa text, puntaje int, formularios int, anotaciones int, asistencias int,
               en_grupo boolean, tuvo_grupo boolean, dias_desde_alta int, dias_sin_actividad int)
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
    raise exception 'Las etapas de las personas son solo para el rol Marketing' using errcode = '42501';
  end if;

  return query
  with c as (
    select u.persona_clave, u.primera_fecha, u.ultima_fecha, coalesce(array_length(u.en_grupo, 1), 0) > 0 as en_grupo
      from crm_comunidades_v2.contactos_unificados(p_cliente, null, null, 20000) u
     where p_clave is null or u.persona_clave = p_clave
  ),
  r as (
    select x.persona_clave,
           count(*) filter (where x.origen = 'Formulario web')::int as formularios,
           count(*) filter (where x.origen = 'Formulario de encuentro')::int as anotaciones,
           (count(*) filter (where x.origen = 'Lista de miembros') > 0) as tuvo_grupo
      from crm_comunidades_v2.registro_unificado(p_cliente, null, null, null, 20000) x
     where x.persona_clave is not null and (p_clave is null or x.persona_clave = p_clave)
     group by x.persona_clave
  ),
  a as (
    select e.persona_clave, count(*)::int as asistencias
      from crm_comunidades_v2.encuentro_asistencia e
     where e.asistio and (p_clave is null or e.persona_clave = p_clave)
     group by e.persona_clave
  ),
  t as (
    select c.persona_clave, c.en_grupo,
           coalesce(r.formularios, 0) as formularios, coalesce(r.anotaciones, 0) as anotaciones, coalesce(a.asistencias, 0) as asistencias,
           coalesce(r.tuvo_grupo, false) as tuvo_grupo,
           v_hoy - (c.primera_fecha at time zone 'America/Argentina/Buenos_Aires')::date as dias_alta,
           v_hoy - (c.ultima_fecha at time zone 'America/Argentina/Buenos_Aires')::date as dias_sin
      from c left join r using (persona_clave) left join a using (persona_clave)
  )
  select t.persona_clave,
         case when t.tuvo_grupo and not t.en_grupo then 'salio'
              when t.asistencias >= 2 then 'embajador'
              when t.en_grupo and t.dias_sin >= 60 then 'en_riesgo'
              when t.anotaciones > 0 or t.formularios > 0 or t.asistencias > 0 then 'participa'
              when t.dias_alta < 14 then 'nuevo'
              when t.en_grupo then 'en_grupo'
              else 'contacto' end,
         1 + case when t.en_grupo then 2 else 0 end + 2 * t.formularios + 3 * t.anotaciones + 5 * t.asistencias,
         t.formularios, t.anotaciones, t.asistencias, t.en_grupo, t.tuvo_grupo, t.dias_alta, t.dias_sin
    from t
   order by 3 desc, 1;
end;
$f$;

revoke all on function crm_comunidades_v2.personas_etapa(uuid, date, text) from public, anon;
grant execute on function crm_comunidades_v2.personas_etapa(uuid, date, text) to authenticated, service_role;
comment on function crm_comunidades_v2.personas_etapa(uuid, date, text) is
  'Etapa (salio, embajador, en_riesgo, participa, nuevo, en_grupo, contacto) y puntaje de participación de cada persona, calculados al leer sobre Contactos, el registro unificado y la asistencia a encuentros. Solo Marketing. Solo lee.';
