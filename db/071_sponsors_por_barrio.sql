-- ============================================================================
-- PR — Ingresos: sponsors por barrio (Fase 8, primer corte)
-- ============================================================================
-- Un SPONSOR es una marca que paga por un espacio en el barrio (cada grupo/comunidad es un barrio). Tabla NUEVA: no toca ninguna tabla existente
-- ni los caminos de carga. No trae ningún sponsor ni precio cargado: los cargan ustedes desde la pestaña «Ingresos» del CRM.
--   sponsor                     → una fila por sponsor: marca, barrio (comunidad), precio mensual y moneda (USD o ARS), vigencia (desde/hasta),
--                                 qué incluye (portada, newsletter, grupo de WhatsApp), notas, quién lo cargó.
--   sponsors_cliente(cli, hoy)  → barrios del cliente con sus integrantes + todos los sponsors con su estado hoy (activo, próximo o vencido). Solo lee.
--   guardar_sponsor(...)        → crea (id nulo) o edita un sponsor. Valida todo; un barrio no puede tener dos sponsors con fechas que se pisan.
--   borrar_sponsor(cli, id)     → lo borra (solo de ese cliente).
-- Solo Marketing (o la clave de servicio). Aplicar después de 070. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create table if not exists crm_comunidades_v2.sponsor (
  id             uuid primary key default gen_random_uuid(),
  cliente_id     uuid not null references crm_comunidades_v2.cliente (id) on delete cascade,
  comunidad_id   uuid not null references crm_comunidades_v2.comunidad (id) on delete cascade,
  marca          text not null check (char_length(marca) between 1 and 80),
  precio_mensual numeric(14, 2) not null check (precio_mensual >= 0),
  moneda         text not null check (moneda in ('USD', 'ARS')),
  desde          date not null,
  hasta          date,
  incluye        text[] not null default '{}',
  notas          text not null default '' check (char_length(notas) <= 300),
  creado_por     text not null default 'sin usuario',
  creado_en      timestamptz not null default now(),
  check (hasta is null or hasta >= desde)
);
create index if not exists sponsor_cliente_idx on crm_comunidades_v2.sponsor (cliente_id, comunidad_id);
alter table crm_comunidades_v2.sponsor enable row level security;
revoke all on crm_comunidades_v2.sponsor from anon, authenticated;
grant select, insert, update, delete on crm_comunidades_v2.sponsor to service_role;
comment on table crm_comunidades_v2.sponsor is
  'Sponsors por barrio (comunidad): marca, precio mensual y moneda, vigencia y qué incluye. Solo se lee y escribe con las funciones de Marketing.';

create or replace function crm_comunidades_v2.sponsors_cliente(p_cliente uuid, p_hoy date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_hoy date := coalesce(p_hoy, (now() at time zone 'America/Argentina/Buenos_Aires')::date);
  v_res jsonb;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Los sponsors son solo para el rol Marketing' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'hoy', v_hoy,
    'barrios', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre,
                   'miembros', (select count(distinct right(mc.telefono_id, 10)) from crm_comunidades_v2.miembro_comunidad mc
                                 where mc.comunidad_id = c.id and mc.salio_en is null)) order by c.nombre)
                 from crm_comunidades_v2.comunidad c where c.cliente_id = p_cliente and not c.oculta), '[]'::jsonb),
    'sponsors', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'marca', s.marca, 'comunidad_id', s.comunidad_id, 'barrio', c.nombre,
                   'precio_mensual', s.precio_mensual, 'moneda', s.moneda, 'desde', s.desde, 'hasta', s.hasta, 'incluye', to_jsonb(s.incluye),
                   'notas', s.notas, 'creado_por', s.creado_por,
                   'estado', case when s.desde > v_hoy then 'proximo' when s.hasta is not null and s.hasta < v_hoy then 'vencido' else 'activo' end)
                 order by s.desde desc, s.marca)
                 from crm_comunidades_v2.sponsor s join crm_comunidades_v2.comunidad c on c.id = s.comunidad_id
                where s.cliente_id = p_cliente), '[]'::jsonb))
    into v_res;
  return v_res;
end;
$f$;

create or replace function crm_comunidades_v2.guardar_sponsor(
  p_cliente uuid, p_id uuid, p_marca text, p_comunidad uuid, p_precio numeric, p_moneda text,
  p_desde date, p_hasta date, p_incluye text[], p_notas text)
returns uuid
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_marca   text := left(btrim(coalesce(p_marca, '')), 80);
  v_notas   text := left(btrim(coalesce(p_notas, '')), 300);
  v_incluye text[];
  v_otro    text;
  v_id      uuid;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Guardar sponsors es solo para el rol Marketing' using errcode = '42501';
  end if;
  if v_marca = '' then raise exception 'Poné la marca del sponsor' using errcode = '22023'; end if;
  if not exists (select 1 from crm_comunidades_v2.comunidad c where c.id = p_comunidad and c.cliente_id = p_cliente and not c.oculta) then
    raise exception 'Elegí un barrio de este cliente' using errcode = '22023';
  end if;
  if p_precio is null or p_precio < 0 or p_precio > 100000000 then raise exception 'El precio mensual no es válido' using errcode = '22023'; end if;
  if p_moneda is null or p_moneda <> all (array['USD', 'ARS']) then raise exception 'La moneda tiene que ser USD o ARS' using errcode = '22023'; end if;
  if p_desde is null then raise exception 'Poné desde qué fecha rige' using errcode = '22023'; end if;
  if p_hasta is not null and p_hasta < p_desde then raise exception 'La fecha de fin no puede ser anterior a la de inicio' using errcode = '22023'; end if;
  v_incluye := coalesce(array(select distinct x from unnest(coalesce(p_incluye, '{}')) x order by x), '{}');
  if exists (select 1 from unnest(v_incluye) x where x <> all (array['portada', 'newsletter', 'grupo_whatsapp'])) then
    raise exception 'Lo que incluye el espacio no es válido' using errcode = '22023';
  end if;
  -- Un barrio no puede tener dos sponsors con fechas que se pisan.
  select s.marca into v_otro from crm_comunidades_v2.sponsor s
   where s.cliente_id = p_cliente and s.comunidad_id = p_comunidad and s.id is distinct from p_id
     and s.desde <= coalesce(p_hasta, 'infinity'::date) and coalesce(s.hasta, 'infinity'::date) >= p_desde
   limit 1;
  if v_otro is not null then raise exception 'Ese barrio ya tiene a % en esas fechas', v_otro using errcode = '22023'; end if;

  if p_id is null then
    insert into crm_comunidades_v2.sponsor (cliente_id, comunidad_id, marca, precio_mensual, moneda, desde, hasta, incluye, notas, creado_por)
    values (p_cliente, p_comunidad, v_marca, round(p_precio, 2), p_moneda, p_desde, p_hasta, v_incluye, v_notas, coalesce(auth.jwt() ->> 'email', 'sin usuario'))
    returning id into v_id;
  else
    update crm_comunidades_v2.sponsor set comunidad_id = p_comunidad, marca = v_marca, precio_mensual = round(p_precio, 2), moneda = p_moneda,
           desde = p_desde, hasta = p_hasta, incluye = v_incluye, notas = v_notas
     where id = p_id and cliente_id = p_cliente returning id into v_id;
    if v_id is null then raise exception 'No se encontró ese sponsor' using errcode = '22023'; end if;
  end if;
  return v_id;
end;
$f$;

create or replace function crm_comunidades_v2.borrar_sponsor(p_cliente uuid, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_n int;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'Borrar sponsors es solo para el rol Marketing' using errcode = '42501';
  end if;
  delete from crm_comunidades_v2.sponsor where cliente_id = p_cliente and id = p_id;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$f$;

revoke all on function crm_comunidades_v2.sponsors_cliente(uuid, date) from public, anon;
revoke all on function crm_comunidades_v2.guardar_sponsor(uuid, uuid, text, uuid, numeric, text, date, date, text[], text) from public, anon;
revoke all on function crm_comunidades_v2.borrar_sponsor(uuid, uuid) from public, anon;
grant execute on function crm_comunidades_v2.sponsors_cliente(uuid, date) to authenticated, service_role;
grant execute on function crm_comunidades_v2.guardar_sponsor(uuid, uuid, text, uuid, numeric, text, date, date, text[], text) to authenticated, service_role;
grant execute on function crm_comunidades_v2.borrar_sponsor(uuid, uuid) to authenticated, service_role;
comment on function crm_comunidades_v2.sponsors_cliente(uuid, date) is
  'Barrios del cliente (con integrantes actuales) y todos sus sponsors con su estado hoy (activo, próximo o vencido). Solo Marketing. Solo lee.';
comment on function crm_comunidades_v2.guardar_sponsor(uuid, uuid, text, uuid, numeric, text, date, date, text[], text) is
  'Crea (id nulo) o edita un sponsor de un barrio. Valida marca, barrio, precio, moneda USD/ARS, fechas y qué incluye; un barrio no puede tener dos sponsors con fechas que se pisan. Solo Marketing.';
comment on function crm_comunidades_v2.borrar_sponsor(uuid, uuid) is
  'Borra un sponsor de ese cliente. Devuelve si había algo para borrar. Solo Marketing.';
