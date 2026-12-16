-- ============================================================================
-- Accesos del CRM desde Taquion Gluon (base central «equipo»), parte 1 de 2: la base
-- Ref: specs/2026-12-16-accesos-desde-gluon.md · paso a paso: docs/how-to/pasar-los-accesos-a-gluon.md
-- ============================================================================
-- Hasta ahora quién entra al CRM se administraba en la pestaña Usuarios. Taquion creó una base central, «equipo», que se administra
-- desde Taquion Gluon: ahí quien lidera el área da y quita los accesos. La función auth-cloudflare le pregunta a esa base en cada
-- ingreso y la función accesos-equipo cada 15 minutos (db/078). Esta migración deja en la base del CRM lo que eso necesita.
--
-- NO CAMBIA NADA POR SÍ SOLA: mi_acceso(), las políticas y los permisos quedan igual, y mientras la central no conteste
-- «central = true» la pestaña Usuarios funciona como siempre. Se puede aplicar antes de cargar el secreto EQUIPO_DATABASE_URL.
--
--   acceso_central              → una sola fila: qué contestó la central la última vez (si ya manda) y cuándo se sembró y se reconcilió.
--   sincronizar_usuario_crm(…)  → deja la fila de una persona como dice la central (alta, cambio de rol o baja). Solo la clave de servicio.
--   anotar_central(…)           → anota lo que contestó la central. Solo la clave de servicio.
--   guardar_usuario_crm(…), quitar_usuario_crm(…) → iguales a db/030, pero rechazan el cambio cuando la central manda.
--   usuarios_crm()              → igual a db/030, y además devuelve «central» para que la pestaña sepa si es de solo lectura.
--
-- Cómo se traduce cada nivel de la central: marketing → rol marketing · general → rol general · admin → rol marketing + administrador.
-- Los usuarios fijos (db/030) no los toca la sincronización: son el acceso de emergencia de Tecnología y solo se cambian por SQL.
-- Aplicar después de 076. Idempotente. Termina con notify pgrst (la función Edge lee acceso_central por la API).
-- ============================================================================
set search_path = crm_comunidades_v2, public;

-- ----------------------------------------------------------------------------
-- Qué contestó la central (una sola fila)
-- ----------------------------------------------------------------------------
create table if not exists crm_comunidades_v2.acceso_central (
  id                       boolean primary key default true check (id),
  central_manda            boolean not null default false,
  centralizado_en          timestamptz,
  ultima_respuesta_en      timestamptz,
  ultima_siembra_en        timestamptz,
  ultima_siembra_agregados integer,
  ultima_reconciliacion_en timestamptz,
  ultima_reconciliacion    jsonb,
  ultimo_error             text,
  ultimo_error_en          timestamptz
);
insert into crm_comunidades_v2.acceso_central (id) values (true) on conflict (id) do nothing;

alter table crm_comunidades_v2.acceso_central enable row level security;
-- La clave de servicio la lee (la función Edge necesita saber si la central ya mandó), pero no la escribe a mano: solo con las
-- funciones de abajo. Borrar la marca es deshacer el pase, y eso lo hace una persona por SQL.
revoke all on crm_comunidades_v2.acceso_central from public, anon, authenticated, service_role;
grant select on crm_comunidades_v2.acceso_central to service_role;
comment on table crm_comunidades_v2.acceso_central is
  'Accesos desde Taquion Gluon (una sola fila). central_manda: lo último que contestó la base central «equipo» (true = los accesos se administran en Gluon y la pestaña Usuarios es de solo lectura). centralizado_en: la primera vez que contestó que manda; con esa marca puesta, si la central no responde no entra nadie nuevo (no se vuelve a la lista local). El resto es para diagnóstico: última respuesta, última siembra, última reconciliación y último error. Solo se escribe con anotar_central() y sincronizar_usuario_crm().';

-- ----------------------------------------------------------------------------
-- Lo que escribe la sincronización (solo la clave de servicio de las Edge Functions)
-- ----------------------------------------------------------------------------
create or replace function crm_comunidades_v2.anotar_central(
  p_central   boolean default null,
  p_sembrados integer default null,
  p_resumen   jsonb   default null,
  p_error     text    default null)
returns void
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
begin
  -- Sin JWT es una conexión directa a la base (SQL Editor); la clave de servicio es la de las Edge Functions. Nadie más.
  if not (nullif(current_setting('request.jwt.claims', true), '') is null or auth.role() = 'service_role') then
    raise exception 'Solo la sincronización con Taquion Gluon puede anotar esto.' using errcode = '42501';
  end if;
  update crm_comunidades_v2.acceso_central
     set central_manda            = coalesce(p_central, central_manda),
         -- La marca se pone una vez y no se saca sola: si la central mandó alguna vez, con ella caída no se vuelve a la lista local.
         centralizado_en          = case when p_central and centralizado_en is null then now() else centralizado_en end,
         ultima_respuesta_en      = case when p_central is not null or p_sembrados is not null or p_resumen is not null
                                         then now() else ultima_respuesta_en end,
         ultima_siembra_en        = case when p_sembrados is not null then now() else ultima_siembra_en end,
         ultima_siembra_agregados = coalesce(p_sembrados, ultima_siembra_agregados),
         ultima_reconciliacion_en = case when p_resumen is not null then now() else ultima_reconciliacion_en end,
         ultima_reconciliacion    = coalesce(p_resumen, ultima_reconciliacion),
         ultimo_error             = case when p_error is not null then left(p_error, 300) else ultimo_error end,
         ultimo_error_en          = case when p_error is not null then now() else ultimo_error_en end
   where id;
end;
$f$;
comment on function crm_comunidades_v2.anotar_central(boolean, integer, jsonb, text) is
  'Anota en acceso_central lo que contestó la base central «equipo»: si manda (p_central), cuántos accesos agregó la última siembra (p_sembrados), el resumen de la última reconciliación (p_resumen) o el último error (p_error). Lo que viene en null no se toca. Solo la clave de servicio (funciones auth-cloudflare y accesos-equipo).';

-- Deja la fila de una persona como dice la central. p_rol null = la central ya no la permite: baja.
-- Devuelve qué hizo: alta, cambio, baja, sin_cambios o fijo (los fijos no se tocan).
create or replace function crm_comunidades_v2.sincronizar_usuario_crm(p_email text, p_rol text default null, p_admin boolean default false)
returns text
language plpgsql
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_actor constant text := 'Taquion Gluon';
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_admin boolean := coalesce(p_admin, false);
  v_prev  crm_comunidades_v2.usuario_crm;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null or auth.role() = 'service_role') then
    raise exception 'Solo la sincronización con Taquion Gluon puede usar esta función.' using errcode = '42501';
  end if;
  -- Cualquier dominio: un proveedor de afuera entra si quien lidera el área lo habilitó en Gluon. Lo que se exige es que sea un mail,
  -- con la misma forma que exige la central (equipo.accesos).
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'El email no es válido.' using errcode = '22023';
  end if;
  if p_rol is not null and p_rol not in ('marketing', 'general') then
    raise exception 'Rol inválido (marketing o general).' using errcode = '22023';
  end if;

  -- Esta función se llama solo cuando la central contestó que manda: queda anotado en la misma transacción que el cambio, para que
  -- no pueda existir una fila escrita por la central sin la marca que impide volver a la lista local.
  update crm_comunidades_v2.acceso_central
     set central_manda = true, centralizado_en = coalesce(centralizado_en, now()), ultima_respuesta_en = now()
   where id;

  select * into v_prev from crm_comunidades_v2.usuario_crm where email = v_email for update;
  if v_prev.fijo then
    return 'fijo';
  end if;

  if p_rol is null then
    if v_prev.email is null then
      return 'sin_cambios';
    end if;
    delete from crm_comunidades_v2.usuario_crm where email = v_email;
    insert into crm_comunidades_v2.usuario_crm_auditoria (por, accion, email, rol, admin)
    values (v_actor, 'baja', v_email, v_prev.rol, v_prev.admin);
    return 'baja';
  end if;

  if v_prev.email is not null and v_prev.rol = p_rol and v_prev.admin = v_admin then
    return 'sin_cambios';
  end if;
  -- «on conflict» por si la misma persona entra dos veces a la vez por primera vez: la segunda no puede fallar por duplicado.
  insert into crm_comunidades_v2.usuario_crm as u (email, rol, admin, creado_por, actualizado_por)
  values (v_email, p_rol, v_admin, v_actor, v_actor)
  on conflict (email) do update
    set rol = excluded.rol, admin = excluded.admin, actualizado_en = now(), actualizado_por = v_actor
    where not u.fijo;
  insert into crm_comunidades_v2.usuario_crm_auditoria (por, accion, email, rol, admin)
  values (v_actor, case when v_prev.email is null then 'alta' else 'cambio' end, v_email, p_rol, v_admin);
  return case when v_prev.email is null then 'alta' else 'cambio' end;
end;
$f$;
comment on function crm_comunidades_v2.sincronizar_usuario_crm(text, text, boolean) is
  'Deja la fila de usuario_crm de una persona como dice la base central «equipo» (Taquion Gluon): alta, cambio de rol o, con p_rol null, baja. Acepta mails de cualquier dominio, nunca toca a un usuario fijo, deja auditoría a nombre de «Taquion Gluon» y anota que la central manda. Devuelve alta, cambio, baja, sin_cambios o fijo. Solo la clave de servicio (funciones auth-cloudflare y accesos-equipo): nadie la puede llamar desde el panel.';

-- ----------------------------------------------------------------------------
-- Pestaña Usuarios: de solo lectura cuando la central manda
-- (las tres funciones son las de db/030 tal cual, con lo marcado como «db/077»)
-- ----------------------------------------------------------------------------
create or replace function crm_comunidades_v2.usuarios_crm()
returns jsonb
language plpgsql stable security definer
set search_path = crm_comunidades_v2, public
as $$
begin
  perform crm_comunidades_v2._exigir_admin_crm();
  return jsonb_build_object(
    'usuarios', coalesce((select jsonb_agg(to_jsonb(u) order by u.fijo desc, u.email) from crm_comunidades_v2.usuario_crm u), '[]'::jsonb),
    'auditoria', coalesce((select jsonb_agg(to_jsonb(a) order by a.en desc, a.id desc)
                             from (select * from crm_comunidades_v2.usuario_crm_auditoria order by en desc, id desc limit 200) a), '[]'::jsonb),
    -- db/077: si los accesos ya se administran en Gluon (la pestaña pasa a solo lectura) y cuándo se revisó por última vez.
    'central', (select jsonb_build_object('manda', c.central_manda, 'centralizado_en', c.centralizado_en,
                                          'ultima_respuesta_en', c.ultima_respuesta_en,
                                          'ultima_reconciliacion_en', c.ultima_reconciliacion_en,
                                          'ultimo_error_en', c.ultimo_error_en)
                  from crm_comunidades_v2.acceso_central c where c.id));
end;
$$;

-- Alta o cambio. Reglas: cuenta @taquion.com.ar, nadie se cambia a sí mismo, los fijos no se tocan.
create or replace function crm_comunidades_v2.guardar_usuario_crm(p_email text, p_rol text, p_admin boolean)
returns jsonb
language plpgsql security definer
set search_path = crm_comunidades_v2, public
as $$
declare
  v_actor text := crm_comunidades_v2._exigir_admin_crm();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_prev  crm_comunidades_v2.usuario_crm;
  v_nuevo crm_comunidades_v2.usuario_crm;
begin
  -- db/077: con la central mandando, un cambio hecho acá no valdría (la sincronización lo pisa a los 15 minutos).
  if (select c.central_manda from crm_comunidades_v2.acceso_central c where c.id) then
    raise exception 'Los accesos al CRM se administran desde Taquion Gluon.' using errcode = '42501';
  end if;
  if v_email !~ '^[a-z0-9._%+''-]+@taquion\.com\.ar$' then
    raise exception 'El email tiene que ser una cuenta @taquion.com.ar.' using errcode = '22023';
  end if;
  if p_rol is null or p_rol not in ('marketing', 'general') then
    raise exception 'Rol inválido (marketing o general).' using errcode = '22023';
  end if;
  if v_email = v_actor then
    raise exception 'No podés cambiar ni quitar tu propio acceso. Pedíselo a otro administrador.' using errcode = '42501';
  end if;
  select * into v_prev from crm_comunidades_v2.usuario_crm where email = v_email;
  if v_prev.fijo then
    raise exception 'Es un administrador fijo: no se puede cambiar desde el panel.' using errcode = '42501';
  end if;

  insert into crm_comunidades_v2.usuario_crm (email, rol, admin, creado_por, actualizado_por)
  values (v_email, p_rol, coalesce(p_admin, false), v_actor, v_actor)
  on conflict (email) do update
    set rol = excluded.rol, admin = excluded.admin, actualizado_en = now(), actualizado_por = v_actor
  returning * into v_nuevo;

  insert into crm_comunidades_v2.usuario_crm_auditoria (por, accion, email, rol, admin)
  values (v_actor, case when v_prev.email is null then 'alta' else 'cambio' end, v_email, v_nuevo.rol, v_nuevo.admin);
  return to_jsonb(v_nuevo);
end;
$$;

-- Baja. Devuelve false si no existía. La sesión del usuario deja de servir en el pedido siguiente.
create or replace function crm_comunidades_v2.quitar_usuario_crm(p_email text)
returns boolean
language plpgsql security definer
set search_path = crm_comunidades_v2, public
as $$
declare
  v_actor text := crm_comunidades_v2._exigir_admin_crm();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_prev  crm_comunidades_v2.usuario_crm;
begin
  -- db/077: con la central mandando, la baja se hace en Gluon (acá la persona volvería a tener su fila en el próximo ingreso).
  if (select c.central_manda from crm_comunidades_v2.acceso_central c where c.id) then
    raise exception 'Los accesos al CRM se administran desde Taquion Gluon.' using errcode = '42501';
  end if;
  if v_email = v_actor then
    raise exception 'No podés cambiar ni quitar tu propio acceso. Pedíselo a otro administrador.' using errcode = '42501';
  end if;
  select * into v_prev from crm_comunidades_v2.usuario_crm where email = v_email;
  if v_prev.email is null then
    return false;
  end if;
  if v_prev.fijo then
    raise exception 'Es un administrador fijo: no se puede quitar desde el panel.' using errcode = '42501';
  end if;
  delete from crm_comunidades_v2.usuario_crm where email = v_email;
  insert into crm_comunidades_v2.usuario_crm_auditoria (por, accion, email, rol, admin)
  values (v_actor, 'baja', v_email, v_prev.rol, v_prev.admin);
  return true;
end;
$$;

-- Hasta ahora no tenían comentario; con lo que cambia acá conviene que la referencia del esquema lo diga.
comment on function crm_comunidades_v2.usuarios_crm() is
  'Pestaña Usuarios: los usuarios, los últimos 200 cambios y «central» (si los accesos se administran desde Taquion Gluon y cuándo se revisó por última vez). Solo administradores. Solo lee.';
comment on function crm_comunidades_v2.guardar_usuario_crm(text, text, boolean) is
  'Alta o cambio de un usuario desde la pestaña Usuarios: cuenta @taquion.com.ar, nadie se cambia a sí mismo y los fijos no se tocan. Solo administradores. Rechaza el cambio cuando los accesos se administran desde Taquion Gluon (acceso_central.central_manda).';
comment on function crm_comunidades_v2.quitar_usuario_crm(text) is
  'Baja de un usuario desde la pestaña Usuarios (false si no existía): nadie se quita a sí mismo y los fijos no se tocan. Solo administradores. Rechaza el cambio cuando los accesos se administran desde Taquion Gluon (acceso_central.central_manda).';

comment on table crm_comunidades_v2.usuario_crm is
  'Quién entra al CRM y con qué rol. marketing: ve y edita todo. general: conteos sin plata ni datos personales, solo lectura. admin: además gestiona usuarios. fijo: no se cambia desde el panel ni desde Taquion Gluon (solo por SQL); es el acceso de emergencia de Tecnología. Cuando los accesos se administran en Gluon (acceso_central.central_manda), las demás filas las escribe sincronizar_usuario_crm() con lo que dice la base central «equipo».';

-- ----------------------------------------------------------------------------
-- Permisos
-- ----------------------------------------------------------------------------
-- Las dos funciones nuevas: solo la clave de servicio. Ni la clave pública ni una sesión del panel las pueden ejecutar.
revoke all on function crm_comunidades_v2.anotar_central(boolean, integer, jsonb, text) from public, anon, authenticated;
revoke all on function crm_comunidades_v2.sincronizar_usuario_crm(text, text, boolean) from public, anon, authenticated;
grant execute on function crm_comunidades_v2.anotar_central(boolean, integer, jsonb, text) to service_role;
grant execute on function crm_comunidades_v2.sincronizar_usuario_crm(text, text, boolean) to service_role;
-- Las tres de la pestaña quedan como en db/030 y db/031 (se repite por si la base las tenía de otra forma).
revoke all on function crm_comunidades_v2.usuarios_crm() from public, anon;
revoke all on function crm_comunidades_v2.guardar_usuario_crm(text, text, boolean) from public, anon;
revoke all on function crm_comunidades_v2.quitar_usuario_crm(text) from public, anon;
grant execute on function crm_comunidades_v2.usuarios_crm(), crm_comunidades_v2.guardar_usuario_crm(text, text, boolean),
  crm_comunidades_v2.quitar_usuario_crm(text) to authenticated, service_role;

notify pgrst, 'reload schema';
