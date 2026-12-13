-- ============================================================================
-- Activación (Email) (2a): quién puede recibir emails (consentimiento) y qué páginas cuentan
-- ============================================================================
-- Decisión de Juan (13/12/2026): la audiencia de Mailchimp se arma con personas del CRM que dieron su email Y aceptaron recibirlo.
-- Criterio de consentimiento (el mismo que usa Norte-KPI para «suscripta a la newsletter»): la persona completó un formulario cuyo nombre
-- (o id) habla de newsletter / suscripción / boletín, o marcó una pregunta de ese tema con una respuesta afirmativa. Es una regla provisoria:
-- hay que validarla con Legal antes de usarla con listas reales (el texto de aceptación del formulario es parte de eso).
--   activacion_config               → por cliente: qué páginas (landings) aportan formularios.
--   activacion_destinatarios(cli)   → una fila por email con consentimiento: email, nombre, barrio, página y cuándo aceptó. Solo Marketing o la función
--                                     del servidor (clave de servicio). Solo lee; NO envía nada a ningún lado.
-- Aplicar después de 073. Idempotente. Necesita el esquema «landings» (mismo proyecto de Supabase); sin él devuelve una lista vacía.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.activacion_config (
  cliente_id     uuid primary key references crm_comunidades_v2.cliente (id) on delete cascade,
  landings       text[] not null default '{}' check (cardinality(landings) <= 20),
  actualizado_en timestamptz not null default now()
);
alter table crm_comunidades_v2.activacion_config enable row level security;
revoke all on crm_comunidades_v2.activacion_config from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.activacion_config to service_role;
comment on table crm_comunidades_v2.activacion_config is
  'Activación (Email) por cliente: páginas (landings) cuyos formularios cuentan para saber quién aceptó recibir emails. Solo se lee con activacion_destinatarios().';

-- Cortado en Jarrito: la landing y la home (a confirmar).
insert into crm_comunidades_v2.activacion_config (cliente_id, landings)
select c.id, array['cortado-en-jarrito', 'cortado-home']
  from crm_comunidades_v2.cliente c
 where c.slug = 'cortado-en-jarrito'
on conflict (cliente_id) do nothing;

create or replace function crm_comunidades_v2.activacion_destinatarios(p_cliente uuid)
returns table (email text, nombre text, barrio text, landing text, consentido_en timestamptz)
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Activación (Email) es solo para el rol Marketing' using errcode = '42501';
  end if;
  if to_regclass('landings.form_submissions') is null then
    return;
  end if;

  return query execute $q$
    with base as (
      select f.created_at, f.landing,
             (select lower(btrim(e ->> 'value')) from jsonb_array_elements(f.answers) e
               where (e ->> 'label') ~* '(e-?mail|correo|mail)' and coalesce(btrim(e ->> 'value'), '') <> '' limit 1) as mail,
             (select btrim(e ->> 'value') from jsonb_array_elements(f.answers) e
               where (e ->> 'label') ~* 'nombre' and coalesce(btrim(e ->> 'value'), '') <> '' limit 1) as nom,
             (select btrim(e ->> 'value') from jsonb_array_elements(f.answers) e
               where (e ->> 'label') ~* 'barrio' and coalesce(btrim(e ->> 'value'), '') <> '' limit 1) as bar,
             ((coalesce(f.form_name, '') || ' ' || coalesce(f.form_id, '')) ~* '(news|suscri|bolet[ií]n)'
              or exists (select 1 from jsonb_array_elements(f.answers) e
                          where (e ->> 'label') ~* '(news|suscri|bolet[ií]n)'
                            and coalesce(btrim(e ->> 'value'), '') <> ''
                            and btrim(e ->> 'value') !~* '^(no|false)$')) as acepto
        from landings.form_submissions f
        join crm_comunidades_v2.activacion_config ac on ac.cliente_id = $1 and f.landing = any (ac.landings)
    )
    select distinct on (b.mail) b.mail, b.nom, b.bar, b.landing, min(b.created_at) over (partition by b.mail)
      from base b
     where b.acepto and b.mail ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
     order by b.mail, b.created_at desc
  $q$ using p_cliente;
end;
$f$;

revoke all on function crm_comunidades_v2.activacion_destinatarios(uuid) from public, anon;
grant execute on function crm_comunidades_v2.activacion_destinatarios(uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.activacion_destinatarios(uuid) is
  'Personas con email que aceptaron recibirlo (formularios de newsletter o suscripción de las páginas del cliente): email, nombre, barrio, página y primera aceptación. Solo Marketing. Solo lee.';
