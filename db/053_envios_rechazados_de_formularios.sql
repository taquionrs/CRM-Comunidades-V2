-- ============================================================================
-- PR #103 — Envíos rechazados y descartados de los formularios de las landings, dentro del CRM
-- ============================================================================
-- Cuando alguien manda un formulario de la landing y NO se guarda, la landing deja un evento en landings.events:
--   form_descartado  parecía un robot: envió sin ninguna interacción humana en la página o casi instantáneo (target = el motivo)
--   form_error       falló una validación: falta la aceptación, teléfono o email inválido, muchos envíos seguidos… (target = código y mensaje)
-- Esta función los expone al CRM, para la sección "Envíos rechazados" de la pestaña Respuestas_Formularios (db/052). Igual que el filtro
-- "Rechazados" de Data_Cruda, sirve para encontrar por qué una persona real no quedó registrada.
-- Cada cliente ve los de la landing cuyo nombre interno (landings.events.client) es igual a su slug. Solo Marketing, clave de servicio y
-- conexión directa. Si falta el esquema landings devuelve una lista vacía. Solo lee. Aplicar después de 052. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

drop function if exists crm_comunidades_v2.envios_rechazados_formularios(uuid, date, date, int);

create function crm_comunidades_v2.envios_rechazados_formularios(
  p_cliente uuid,
  p_desde   date default null,
  p_hasta   date default null,
  p_limite  int  default 500
)
returns table (id bigint, creado_en timestamptz, tipo text, motivo text, visitor_id text, device text, country text, referrer text)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Los envíos rechazados de formularios son solo para el rol Marketing' using errcode = '42501';
  end if;

  if to_regclass('landings.events') is null then
    return;
  end if;

  return query
    select e.id, e.created_at, e.event, e.target, e.visitor_id, e.device, e.country, e.referrer
      from landings.events e
      join crm_comunidades_v2.cliente c on c.slug = e.client
     where c.id = p_cliente
       and e.event in ('form_descartado', 'form_error')
       and (p_desde is null or (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= p_desde)
       and (p_hasta is null or (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date <= p_hasta)
     order by e.created_at desc, e.id desc
     limit least(greatest(coalesce(p_limite, 500), 1), 5000);
end;
$f$;

revoke all on function crm_comunidades_v2.envios_rechazados_formularios(uuid, date, date, int) from public, anon;
grant execute on function crm_comunidades_v2.envios_rechazados_formularios(uuid, date, date, int) to authenticated, service_role;
comment on function crm_comunidades_v2.envios_rechazados_formularios(uuid, date, date, int) is
  'Envíos de formularios de la landing de un cliente que NO se guardaron (descartados por parecer un robot, o rechazados por una validación), de landings.events donde client = cliente.slug. Solo Marketing. Alimenta la sección Envíos rechazados de Respuestas_Formularios.';
