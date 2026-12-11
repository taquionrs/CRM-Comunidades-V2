-- ============================================================================
-- PR — Ficha de la persona (Contactos): todo lo que el CRM sabe de UNA persona, en una sola lectura
-- ============================================================================
-- ficha_persona(cliente, clave) devuelve un JSON con:
--   persona        → la fila de Contactos (contactos_unificados, db/059): nombre, email, barrio donde vive, orígenes, primero, comunidad, grupos…
--   linea_de_tiempo → todos sus registros de cualquier fuente (registro_unificado, db/058), del más nuevo al más viejo (hasta 500)
--   estado         → estado actual y etiquetas (usuario_curado) y el historial de cambios de estado (usuario_estado_historial)
-- La clave es la de Contactos: últimos 10 dígitos del teléfono, o ig:<id> para Instagram. Si no hay nadie con esa clave devuelve null.
-- NO incluye consentimientos (todavía no se guardan; cuando existan se agregan aparte). SOLO LEE: no cambia atribución ni métricas.
-- Dato personal: solo Marketing (o la clave de servicio). Aplicar después de 059. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;

create or replace function crm_comunidades_v2.ficha_persona(p_cliente uuid, p_clave text)
returns jsonb
language plpgsql
stable
security definer
set search_path = crm_comunidades_v2, public
as $f$
declare
  v_persona jsonb;
  v_linea   jsonb;
  v_estado  jsonb;
begin
  if not (nullif(current_setting('request.jwt.claims', true), '') is null
          or auth.role() = 'service_role'
          or crm_comunidades_v2.es_marketing()) then
    raise exception 'La ficha de una persona es solo para el rol Marketing' using errcode = '42501';
  end if;
  if p_clave is null or btrim(p_clave) = '' then
    return null;
  end if;

  select to_jsonb(c) into v_persona
    from crm_comunidades_v2.contactos_unificados(p_cliente, null, null, 20000) c
   where c.persona_clave = p_clave;
  if v_persona is null then
    return null;
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.fecha desc, t.referencia desc), '[]'::jsonb) into v_linea
    from (select r.fecha, r.origen, r.telefono, r.comunidad, r.detalle, r.referencia
            from crm_comunidades_v2.registro_unificado(p_cliente, null, null, null, 20000) r
           where r.persona_clave = p_clave
           order by r.fecha desc, r.referencia desc
           limit 500) t;

  select jsonb_build_object(
           'actual', (select max(u.estado) from crm_comunidades_v2.usuario_curado u
                       where u.cliente_id = p_cliente
                         and (case when u.telefono_id ~ '^[0-9]+$' then right(u.telefono_id, 10) else u.telefono_id end) = p_clave),
           'etiquetas', coalesce((select jsonb_agg(distinct e) from crm_comunidades_v2.usuario_curado u, unnest(u.etiquetas) e
                       where u.cliente_id = p_cliente
                         and (case when u.telefono_id ~ '^[0-9]+$' then right(u.telefono_id, 10) else u.telefono_id end) = p_clave), '[]'::jsonb),
           'historial', coalesce((select jsonb_agg(jsonb_build_object('de', h.estado_anterior, 'a', h.estado_nuevo, 'origen', h.origen, 'cuando', h.creado_en) order by h.creado_en desc)
                       from crm_comunidades_v2.usuario_estado_historial h
                       where h.cliente_id = p_cliente
                         and (case when h.telefono_id ~ '^[0-9]+$' then right(h.telefono_id, 10) else h.telefono_id end) = p_clave), '[]'::jsonb))
    into v_estado;

  return jsonb_build_object('persona', v_persona, 'linea_de_tiempo', v_linea, 'estado', v_estado);
end;
$f$;

revoke all on function crm_comunidades_v2.ficha_persona(uuid, text) from public, anon;
grant execute on function crm_comunidades_v2.ficha_persona(uuid, text) to authenticated, service_role;
comment on function crm_comunidades_v2.ficha_persona(uuid, text) is
  'Ficha de una persona (clave de Contactos): sus datos, la línea de tiempo de todos sus registros de cualquier fuente y su estado con el historial de cambios. Sin consentimientos todavía. Solo Marketing. Solo lee.';
