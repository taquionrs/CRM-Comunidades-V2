-- ============================================================================
-- PR — Centro de acciones: reglas nuevas sobre PERSONAS (Fase 3, parte 2)
-- ============================================================================
-- acciones_personas(cliente, hoy) devuelve, con las mismas columnas que acciones_pendientes (db/051), las acciones que salen de las ETAPAS de las
-- personas (db/064). Es una función APARTE a propósito: acciones_pendientes (y el aviso por correo de n8n que la usa) queda intacta; el panel
-- junta las dos listas. Respeta «Posponer» igual que las demás. SOLO LEE.
--   personas_en_riesgo   prioridad 2  hay personas que siguen en un grupo pero hace 60 días o más que no tienen actividad
--   posibles_embajadores prioridad 3  hay personas que asistieron a 1 encuentro (a uno de ser embajadoras)
--   nuevos_sin_grupo     prioridad 3  hay personas nuevas (menos de 14 días) que todavía no figuran en ningún grupo
-- Solo Marketing (o la clave de servicio). posponer_accion se reemplaza solo para aceptar los tres códigos nuevos. Aplicar después de 064. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.acciones_personas(p_cliente uuid, p_hoy date default null)
returns table (codigo text, prioridad integer, mensaje text, boton text, destino text,
               comunidad_ids uuid[], comunidades text[], dato numeric)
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
    return;   -- como acciones_pendientes: a quien no es Marketing no le devuelve nada
  end if;

  return query
  with p as materialized (select * from crm_comunidades_v2.personas_etapa(p_cliente, v_hoy)),
  acc as (
    select 'personas_en_riesgo'::text as codigo, 2 as prioridad,
           case when n = 1 then '1 persona sigue en un grupo pero hace 60 días o más que no tiene actividad.'
                else n || ' personas siguen en un grupo pero hace 60 días o más que no tienen actividad.' end as mensaje,
           'Ver en Contactos'::text as boton, 'contactos_en_riesgo'::text as destino, n::numeric as dato
      from (select count(*) n from p where p.etapa = 'en_riesgo') x where n > 0
    union all
    select 'posibles_embajadores', 3,
           case when n = 1 then '1 persona asistió a un encuentro: con otra asistencia pasa a ser embajadora.'
                else n || ' personas asistieron a un encuentro: con otra asistencia pasan a ser embajadoras.' end,
           'Ver en Contactos', 'contactos_participa', n::numeric
      from (select count(*) n from p where p.asistencias = 1 and p.etapa <> 'salio') x where n > 0
    union all
    select 'nuevos_sin_grupo', 3,
           case when n = 1 then '1 persona nueva (menos de 14 días) todavía no figura en ningún grupo.'
                else n || ' personas nuevas (menos de 14 días) todavía no figuran en ningún grupo.' end,
           'Ver en Contactos', 'contactos_nuevo', n::numeric
      from (select count(*) n from p where p.etapa = 'nuevo' and not p.en_grupo) x where n > 0
  )
  select a.codigo, a.prioridad, a.mensaje, a.boton, a.destino, null::uuid[], null::text[], a.dato
    from acc a
   where not exists (select 1 from crm_comunidades_v2.accion_pospuesta q
                      where q.cliente_id = p_cliente and q.codigo = a.codigo and q.hasta >= v_hoy)
   order by a.prioridad, a.dato desc, a.codigo;
end;
$f$;

revoke all on function crm_comunidades_v2.acciones_personas(uuid, date) from public, anon;
grant execute on function crm_comunidades_v2.acciones_personas(uuid, date) to authenticated, service_role;
comment on function crm_comunidades_v2.acciones_personas(uuid, date) is
  'Acciones del centro de acciones que salen de las etapas de las personas (en riesgo, posibles embajadores, nuevos sin grupo). Mismas columnas que acciones_pendientes. Solo Marketing. Solo lee.';

-- Posponer: la lista de códigos válidos suma las tres acciones de personas (el resto de la función queda igual que en db/051).
create or replace function crm_comunidades_v2.posponer_accion(p_cliente uuid, p_codigo text, p_dias integer default 7, p_motivo text default null)
returns date
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_hasta date;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Solo el rol Marketing puede posponer acciones';
  end if;
  if p_codigo is null or p_codigo <> all (array['miembros_sin_carga', 'carga_no_cuadra', 'meta_sin_sincronizar', 'miembros_sin_cargas',
                                               'miembros_una_carga', 'gasto_sin_comunidad', 'sin_clasificar', 'miembros_toca_carga',
                                               'personas_en_riesgo', 'posibles_embajadores', 'nuevos_sin_grupo']) then
    raise exception 'La acción % no existe', coalesce(p_codigo, '(vacía)');
  end if;
  if p_dias is null or p_dias < 1 or p_dias > 30 then raise exception 'Se puede posponer entre 1 y 30 días'; end if;
  v_hasta := (now() at time zone 'America/Argentina/Buenos_Aires')::date + p_dias;
  insert into crm_comunidades_v2.accion_pospuesta (cliente_id, codigo, hasta, motivo, por)
  values (p_cliente, p_codigo, v_hasta, left(nullif(btrim(coalesce(p_motivo, '')), ''), 200), coalesce(auth.jwt() ->> 'email', 'sin usuario'));
  return v_hasta;
end;
$f$;
