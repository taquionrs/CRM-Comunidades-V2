-- ============================================================================
-- Activación (Email): el diseño de cada cliente para armar emails (colores, tipografía, logo)
-- ============================================================================
-- El armador de emails de Activación (Email) usa un «tema» por cliente: colores, tipografía, logo, ancho. Se guarda como JSON validado en el panel
-- (public/app/nucleo/email.js); acá solo se guarda y se protege (solo Marketing lo lee y lo cambia; el tema no lleva datos personales).
-- Se carga el de Cortado en Jarrito (colores y tipografías de su landing; el logo es PNG porque Gmail y Outlook no muestran SVG).
-- Aplicar después de 085. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.email_tema (
  cliente_id     uuid primary key references crm_comunidades_v2.cliente (id) on delete cascade,
  tema           jsonb not null check (jsonb_typeof(tema) = 'object' and octet_length(tema::text) <= 8000),
  actualizado_en timestamptz not null default now()
);

alter table crm_comunidades_v2.email_tema enable row level security;

drop policy if exists marketing_select on crm_comunidades_v2.email_tema;
create policy marketing_select on crm_comunidades_v2.email_tema for select to authenticated
  using ((select crm_comunidades_v2.es_marketing()));
drop policy if exists marketing_insert on crm_comunidades_v2.email_tema;
create policy marketing_insert on crm_comunidades_v2.email_tema for insert to authenticated
  with check ((select crm_comunidades_v2.es_marketing()));
drop policy if exists marketing_update on crm_comunidades_v2.email_tema;
create policy marketing_update on crm_comunidades_v2.email_tema for update to authenticated
  using ((select crm_comunidades_v2.es_marketing())) with check ((select crm_comunidades_v2.es_marketing()));

revoke all on crm_comunidades_v2.email_tema from anon, authenticated;
grant select, insert, update on crm_comunidades_v2.email_tema to authenticated;
grant select, insert, update, delete on crm_comunidades_v2.email_tema to service_role;

comment on table crm_comunidades_v2.email_tema is
  'Diseño de cada cliente para armar emails en Activación (Email): colores, tipografía, logo y ancho (JSON). Solo Marketing.';

-- Cortado en Jarrito: colores de su landing (rojo #e66749, azul #283bbc, hueso #f3ece0) y logo PNG propio.
insert into crm_comunidades_v2.email_tema (cliente_id, tema)
select c.id, jsonb_build_object(
  'nombre', 'Cortado en Jarrito',
  'fondo', '#f3ece0', 'hoja', '#ffffff', 'texto', '#000000', 'acento', '#e66749', 'acento2', '#283bbc', 'botonTexto', '#ffffff',
  'fuente', 'impacto',
  'logo', 'https://crm-comunidades-v2.vercel.app/assets/email/cortado-en-jarrito/logo.png', 'logoAncho', 220)
  from crm_comunidades_v2.cliente c
 where c.slug = 'cortado-en-jarrito'
on conflict (cliente_id) do nothing;
