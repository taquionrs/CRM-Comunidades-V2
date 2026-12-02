-- ============================================================================
-- PR #102 — Respuestas de formularios de las landings, dentro del CRM
-- ============================================================================
-- Las landings de los clientes (por ahora Cortado en Jarrito) tienen formularios que se arman en Brújula. Cada envío se guarda en
-- landings.form_submissions (proyecto de las landings, mismo Supabase). Esta función los expone al CRM para la pestaña
-- Respuestas_Formularios, igual que la pantalla "Respuestas de formularios" de Brújula.
--
-- Qué respuestas ve cada cliente: las de la landing cuyo nombre interno (landings.form_submissions.landing) es igual al slug del
-- cliente (crm_comunidades_v2.cliente.slug). Ejemplo: slug 'cortado-en-jarrito' -> landing 'cortado-en-jarrito'.
-- Quién puede verlas: solo el rol Marketing (llevan nombres, teléfonos y emails, como Base_Limpia y Data_Cruda), la clave de servicio
-- y las conexiones directas a la base. El rol General recibe un error de permiso.
-- Si la base no tiene el esquema landings (otro ambiente), devuelve una lista vacía.
-- Solo lee: no modifica nada. Aplicar después de 051. Idempotente.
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
begin
  -- Sin JWT = conexión directa a la base (SQL Editor, pg_cron); service_role = Edge Functions. Con sesión del panel, solo Marketing.
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Las respuestas de formularios son solo para el rol Marketing' using errcode = '42501';
  end if;

  if to_regclass('landings.form_submissions') is null then
    return;
  end if;

  return query
    select f.id, f.created_at, f.landing, f.form_id, f.form_name, f.answers,
           f.utm_source, f.utm_medium, f.utm_campaign, f.utm_content, f.referrer, f.device, f.country, f.crm
      from landings.form_submissions f
      join crm_comunidades_v2.cliente c on c.slug = f.landing
     where c.id = p_cliente
       and (p_desde is null or (f.created_at at time zone 'America/Argentina/Buenos_Aires')::date >= p_desde)
       and (p_hasta is null or (f.created_at at time zone 'America/Argentina/Buenos_Aires')::date <= p_hasta)
     order by f.created_at desc, f.id desc
     limit least(greatest(coalesce(p_limite, 1000), 1), 20000);
end;
$f$;

revoke all on function crm_comunidades_v2.respuestas_formularios(uuid, date, date, int) from public, anon;
grant execute on function crm_comunidades_v2.respuestas_formularios(uuid, date, date, int) to authenticated, service_role;
comment on function crm_comunidades_v2.respuestas_formularios(uuid, date, date, int) is
  'Respuestas de los formularios de la landing de un cliente (landings.form_submissions donde landing = cliente.slug), de la más nueva a la más vieja, con el período en fechas de Argentina. Solo Marketing. Alimenta la pestaña Respuestas_Formularios.';
