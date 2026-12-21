-- ============================================================================
-- Activación (Email), etapa 2: envío real desde el CRM (interruptor por cliente + registro de todo lo que se hace)
-- ============================================================================
-- Qué agrega:
--   activacion_config.envio_habilitado   interruptor por cliente, APAGADO por defecto. Mientras esté apagado, la función activacion-email
--                                        no sube contactos reales a Mailchimp ni prepara ni manda campañas a la audiencia de ese cliente.
--   activacion_envio_registro            quién hizo qué y cuándo: habilitar, deshabilitar, prueba, envío y error (con campaña, asunto y cantidad).
--   activacion_envio_estado(cliente)     lo que muestra el panel: si está habilitado y quién lo habilitó.
--   activacion_envio_habilitar(c, bool)  enciende o apaga el interruptor (solo Marketing) y lo deja registrado.
--   activacion_envio_historial(c, n)     los últimos movimientos, para mostrarlos en el panel.
-- El interruptor se enciende solo cuando Legal haya validado la regla de consentimiento (db/074 es provisoria). Esto NO lo enciende.
-- Las tablas solo las toca service_role (la función); el panel entra por las funciones de abajo, que exigen rol Marketing.
-- Aplicar después de 086. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

alter table crm_comunidades_v2.activacion_config add column if not exists envio_habilitado boolean not null default false;
alter table crm_comunidades_v2.activacion_config add column if not exists envio_habilitado_por text;
alter table crm_comunidades_v2.activacion_config add column if not exists envio_habilitado_en timestamptz;

create table if not exists crm_comunidades_v2.activacion_envio_registro (
  id            bigserial primary key,
  cliente_id    uuid not null references crm_comunidades_v2.cliente (id) on delete cascade,
  tipo          text not null check (tipo in ('habilitar', 'deshabilitar', 'subida', 'prueba', 'envio', 'error')),
  usuario       text,
  campana       text,
  asunto        text,
  destinatarios integer,
  detalle       text,
  creado_en     timestamptz not null default now()
);
create index if not exists activacion_envio_registro_cliente_idx on crm_comunidades_v2.activacion_envio_registro (cliente_id, creado_en desc);
create index if not exists activacion_envio_registro_campana_idx on crm_comunidades_v2.activacion_envio_registro (campana, tipo) where campana is not null;

alter table crm_comunidades_v2.activacion_envio_registro enable row level security;
revoke all on crm_comunidades_v2.activacion_envio_registro from anon, authenticated;
revoke all on sequence crm_comunidades_v2.activacion_envio_registro_id_seq from anon, authenticated;
grant select, insert on crm_comunidades_v2.activacion_envio_registro to service_role;
grant usage, select on sequence crm_comunidades_v2.activacion_envio_registro_id_seq to service_role;
comment on table crm_comunidades_v2.activacion_envio_registro is
  'Activación (Email): registro de quién habilitó el envío, subió contactos, mandó pruebas y envió campañas (con campaña, asunto y cantidad). Solo lo escribe la función activacion-email.';

-- ¿Está habilitado el envío real para este cliente?
create or replace function crm_comunidades_v2.activacion_envio_estado(p_cliente uuid)
returns table (habilitado boolean, habilitado_por text, habilitado_en timestamptz)
language plpgsql stable security definer set search_path = crm_comunidades_v2, public
as $f$
begin
  if not crm_comunidades_v2.es_marketing() then
    raise exception 'Activación (Email) es solo para el rol Marketing' using errcode = '42501';
  end if;
  return query
    select coalesce(c.envio_habilitado, false), c.envio_habilitado_por, c.envio_habilitado_en
      from (select 1) x left join crm_comunidades_v2.activacion_config c on c.cliente_id = p_cliente;
end;
$f$;

-- Enciende o apaga el envío real de un cliente. Queda en el registro con el email de quien lo hizo.
create or replace function crm_comunidades_v2.activacion_envio_habilitar(p_cliente uuid, p_habilitar boolean)
returns void
language plpgsql security definer set search_path = crm_comunidades_v2, public
as $f$
declare v_email text;
begin
  if not crm_comunidades_v2.es_marketing() then
    raise exception 'Activación (Email) es solo para el rol Marketing' using errcode = '42501';
  end if;
  if not exists (select 1 from crm_comunidades_v2.cliente where id = p_cliente) then
    raise exception 'El cliente no existe' using errcode = '22023';
  end if;
  select email into v_email from crm_comunidades_v2.mi_acceso();
  insert into crm_comunidades_v2.activacion_config (cliente_id, landings) values (p_cliente, '{}')
    on conflict (cliente_id) do nothing;
  update crm_comunidades_v2.activacion_config
     set envio_habilitado = coalesce(p_habilitar, false),
         envio_habilitado_por = v_email,
         envio_habilitado_en = now(),
         actualizado_en = now()
   where cliente_id = p_cliente;
  insert into crm_comunidades_v2.activacion_envio_registro (cliente_id, tipo, usuario)
    values (p_cliente, case when coalesce(p_habilitar, false) then 'habilitar' else 'deshabilitar' end, v_email);
end;
$f$;

-- Últimos movimientos de un cliente (para el panel).
create or replace function crm_comunidades_v2.activacion_envio_historial(p_cliente uuid, p_limite integer default 20)
returns table (creado_en timestamptz, tipo text, usuario text, campana text, asunto text, destinatarios integer, detalle text)
language plpgsql stable security definer set search_path = crm_comunidades_v2, public
as $f$
begin
  if not crm_comunidades_v2.es_marketing() then
    raise exception 'Activación (Email) es solo para el rol Marketing' using errcode = '42501';
  end if;
  return query
    select r.creado_en, r.tipo, r.usuario, r.campana, r.asunto, r.destinatarios, r.detalle
      from crm_comunidades_v2.activacion_envio_registro r
     where r.cliente_id = p_cliente
     order by r.creado_en desc, r.id desc
     limit greatest(1, least(coalesce(p_limite, 20), 100));
end;
$f$;

revoke all on function crm_comunidades_v2.activacion_envio_estado(uuid) from public, anon;
revoke all on function crm_comunidades_v2.activacion_envio_habilitar(uuid, boolean) from public, anon;
revoke all on function crm_comunidades_v2.activacion_envio_historial(uuid, integer) from public, anon;
grant execute on function crm_comunidades_v2.activacion_envio_estado(uuid) to authenticated, service_role;
grant execute on function crm_comunidades_v2.activacion_envio_habilitar(uuid, boolean) to authenticated, service_role;
grant execute on function crm_comunidades_v2.activacion_envio_historial(uuid, integer) to authenticated, service_role;

comment on function crm_comunidades_v2.activacion_envio_estado(uuid) is 'Activación (Email): si el envío real está habilitado para el cliente y quién lo habilitó. Solo Marketing.';
comment on function crm_comunidades_v2.activacion_envio_habilitar(uuid, boolean) is 'Activación (Email): enciende o apaga el envío real de un cliente y lo deja registrado. Solo Marketing.';
comment on function crm_comunidades_v2.activacion_envio_historial(uuid, integer) is 'Activación (Email): últimos movimientos del envío real de un cliente. Solo Marketing.';
