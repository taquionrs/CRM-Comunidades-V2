-- ============================================================================
-- PR — Respuestas de formularios: también las de la HOME de la comunidad
-- ============================================================================
-- La home de Cortado en Jarrito (landing interna "cortado-home") tiene sus propios formularios y las anotaciones a encuentros, pero su
-- nombre interno no es igual al slug del cliente del CRM ("cortado-en-jarrito"), así que db/052 no las mostraba.
-- Ahora un cliente ve también las respuestas de las landings que se asignen a su slug en landings.config, con la clave
--     'crm_cliente:<landing>'  ->  <slug del cliente>        (ejemplo: 'crm_cliente:cortado-home' -> 'cortado-en-jarrito')
-- Esa misma asignación la usa la función de las landings que copia cada alta al CRM (admin/migraciones/2026-12-08_crm-de-la-home.sql).
-- Sin la tabla landings.config (otro ambiente) o sin asignaciones, funciona exactamente como antes (landing = slug).
-- Solo lee. Mismos permisos que db/052 (solo Marketing). Aplicar después de 053. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.respuestas_formularios(
  p_cliente uuid,
  p_desde   date default null,
  p_hasta   date default null,
  p_limite  int  default 1000
)
returns table (id uuid, creado_en timestamptz, landing text, form_id text, form_name text, answers jsonb,
               utm_source text, utm_medium text, utm_campaign text, utm_content text, referrer text,
               device text, country text, crm text)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_slug text;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Las respuestas de formularios son solo para el rol Marketing' using errcode = '42501';
  end if;

  if to_regclass('landings.form_submissions') is null then
    return;
  end if;

  select c.slug into v_slug from crm_comunidades_v2.cliente c where c.id = p_cliente;
  if v_slug is null then
    return;
  end if;

  -- Con landings.config: las landings cuyo nombre ES el slug, más las asignadas a este cliente. Sin ella: solo landing = slug.
  if to_regclass('landings.config') is not null then
    return query
      select f.id, f.created_at, f.landing, f.form_id, f.form_name, f.answers,
             f.utm_source, f.utm_medium, f.utm_campaign, f.utm_content, f.referrer, f.device, f.country, f.crm
        from landings.form_submissions f
        left join landings.config m on m.clave = 'crm_cliente:' || f.landing
       where coalesce(m.valor, f.landing) = v_slug
         and (p_desde is null or (f.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= p_desde)
         and (p_hasta is null or (f.created_at at time zone 'America/Argentina/Buenos_Aires')::date <= p_hasta)
       order by f.created_at desc, f.id desc
       limit least(greatest(coalesce(p_limite, 1000), 1), 20000);
  else
    return query
      select f.id, f.created_at, f.landing, f.form_id, f.form_name, f.answers,
             f.utm_source, f.utm_medium, f.utm_campaign, f.utm_content, f.referrer, f.device, f.country, f.crm
        from landings.form_submissions f
       where f.landing = v_slug
         and (p_desde is null or (f.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= p_desde)
         and (p_hasta is null or (f.created_at at time zone 'America/Argentina/Buenos_Aires')::date <= p_hasta)
       order by f.created_at desc, f.id desc
       limit least(greatest(coalesce(p_limite, 1000), 1), 20000);
  end if;
end;
$f$;

revoke all on function crm_comunidades_v2.respuestas_formularios(uuid, date, date, int) from public, anon;
grant execute on function crm_comunidades_v2.respuestas_formularios(uuid, date, date, int) to authenticated, service_role;
comment on function crm_comunidades_v2.respuestas_formularios(uuid, date, date, int) is
  'Respuestas de los formularios de las landings de un cliente (landings.form_submissions donde landing = cliente.slug o la landing está asignada al cliente en landings.config con la clave crm_cliente:<landing>), de la más nueva a la más vieja, con el período en fechas de Argentina. Solo Marketing.';
