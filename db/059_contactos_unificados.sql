-- ============================================================================
-- PR — Contactos: una fila por PERSONA, con todos los orígenes por los que pasó
-- ============================================================================
-- Construye sobre registro_unificado (db/058). Agrupa por la clave de persona (últimos 10 dígitos del teléfono, o ig:<id> para Instagram)
-- y devuelve: nombre, email y barrio donde vive (de usuario_curado; si no hay nombre, el último que mandó ManyChat), los orígenes por los
-- que pasó, cuál fue el primero, primera y última actividad, cantidad de registros, la comunidad atribuida (primer contacto del bot) y los
-- grupos en los que sigue según las listas de miembros.
--
-- El período filtra por actividad: entra la persona que tuvo al menos un registro en el período, pero los datos de la fila (primer origen,
-- primera fecha, etc.) salen de toda su historia. SOLO LEE: no cambia la atribución ni ninguna métrica. Los formularios sin teléfono no
-- tienen clave de persona y no aparecen acá (siguen en Respuestas_Formularios).
-- Dato personal: solo Marketing (o la clave de servicio). Aplicar después de 058. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.contactos_unificados(
  p_cliente uuid,
  p_desde   date default null,
  p_hasta   date default null,
  p_limite  int  default 5000
)
returns table (persona_clave text, telefono text, nombre text, email text, barrio_vive text,
               origenes text[], primer_origen text, primera_fecha timestamptz, ultima_fecha timestamptz,
               registros int, comunidad_atribuida text, en_grupo text[])
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Los contactos unificados son solo para el rol Marketing' using errcode = '42501';
  end if;

  return query
  with reg as (
    select r.* from crm_comunidades_v2.registro_unificado(p_cliente, null, null, null, 20000) r where r.persona_clave is not null
  ),
  curado as (
    select case when u.telefono_id ~ '^[0-9]+$' then right(u.telefono_id, 10) else u.telefono_id end as k,
           max(nullif(btrim(u.nombre), '')) as nombre, max(nullif(btrim(u.email), '')) as email, max(nullif(btrim(u.barrio_vive), '')) as barrio_vive
      from crm_comunidades_v2.usuario_curado u
     where u.cliente_id = p_cliente
     group by 1
  ),
  nombre_bot as (
    select case when e.telefono_id ~ '^[0-9]+$' then right(e.telefono_id, 10) else e.telefono_id end as k,
           (array_agg(nullif(btrim(coalesce(e.payload->'contact'->>'name',
                                            concat_ws(' ', e.payload->'contact'->>'first_name', e.payload->'contact'->>'last_name'))), '')
                      order by e.recibido_en desc) filter (where nullif(btrim(coalesce(e.payload->'contact'->>'name',
                                            concat_ws(' ', e.payload->'contact'->>'first_name', e.payload->'contact'->>'last_name'))), '') is not null))[1] as nombre
      from crm_comunidades_v2.evento_crudo e
     where e.cliente_id = p_cliente
     group by 1
  ),
  agr as (
    select g.persona_clave,
           (array_agg(g.telefono order by g.fecha asc))[1] as telefono,
           array_agg(distinct g.origen order by g.origen) as origenes,
           (array_agg(g.origen order by g.fecha asc))[1] as primer_origen,
           min(g.fecha) as primera_fecha,
           max(g.fecha) as ultima_fecha,
           count(*)::int as registros,
           (array_agg(g.comunidad order by g.fecha asc) filter (where g.origen in ('Bot de WhatsApp', 'Instagram') and g.comunidad is not null))[1] as comunidad_atribuida,
           coalesce(array_agg(distinct g.comunidad order by g.comunidad) filter (where g.origen = 'Lista de miembros' and g.detalle = 'Sigue en el grupo' and g.comunidad is not null), '{}') as en_grupo,
           bool_or((p_desde is null or (g.fecha at time zone 'America/Argentina/Buenos_Aires')::date >= p_desde)
                   and (p_hasta is null or (g.fecha at time zone 'America/Argentina/Buenos_Aires')::date <= p_hasta)) as en_periodo
      from reg g
     group by g.persona_clave
  )
  select a.persona_clave, a.telefono,
         coalesce(c.nombre, nb.nombre) as nombre, c.email, c.barrio_vive,
         a.origenes, a.primer_origen, a.primera_fecha, a.ultima_fecha, a.registros, a.comunidad_atribuida, a.en_grupo
    from agr a
    left join curado c on c.k = a.persona_clave
    left join nombre_bot nb on nb.k = a.persona_clave
   where a.en_periodo
   order by a.ultima_fecha desc, a.persona_clave
   limit least(greatest(coalesce(p_limite, 5000), 1), 20000);
end;
$f$;

revoke all on function crm_comunidades_v2.contactos_unificados(uuid, date, date, int) from public, anon;
grant execute on function crm_comunidades_v2.contactos_unificados(uuid, date, date, int) to authenticated, service_role;
comment on function crm_comunidades_v2.contactos_unificados(uuid, date, date, int) is
  'Una fila por persona (clave = últimos 10 dígitos del teléfono, o ig:<id>) con todos los orígenes por los que pasó, el primero, primera/última actividad, comunidad atribuida y grupos en los que sigue. Nombre/email/barrio de usuario_curado. Solo Marketing. Solo lee: no cambia atribución ni métricas.';
