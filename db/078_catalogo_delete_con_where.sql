-- ============================================================================
-- CRM de Comunidades V2 — Arreglo: el catálogo automático de anuncios fallaba con "DELETE requires a WHERE clause" (PR #189)
--
-- registrar_anuncios_en_catalogo (db/042) vaciaba su tabla temporal con "delete from _anu_ult;" (sin WHERE). Supabase corta
-- los DELETE sin condición cuando la llamada entra por la API, y como meta_anuncios_aplicar la corre al final, la función
-- meta-anuncios respondía 400 y no guardaba nada (se vio el 16/12/2026 al volver a traer el rango tras db/077).
-- La función es IDÉNTICA a la de 042; solo cambia ese DELETE ("where true", sobre una tabla temporal vacía o propia de la
-- transacción). Misma firma y permisos. Aplicar después de 077. Idempotente.
-- ============================================================================
set search_path = crm_comunidades_v2, public;
-- Alta de los anuncios nuevos (y actualización de los nombres) a partir de las métricas por anuncio. p_cliente null = todos.
create or replace function crm_comunidades_v2.registrar_anuncios_en_catalogo(p_cliente uuid default null)
returns integer
language plpgsql
set search_path = crm_comunidades_v2, public
as $$
declare
  r record;
  v_pref text; v_n int; v_cod text; v_nuevos int := 0; v_max int; v_pasada int;
begin
  -- Un registro por anuncio de Meta, con el último nombre, campaña y conjunto que se vieron.
  create temp table if not exists _anu_ult (cliente_id uuid, comunidad_id uuid, ad_id text, ad_nombre text, campana text, adset text, primero date) on commit drop;
  delete from _anu_ult where true;   -- con WHERE: Supabase (pg-safeupdate) rechaza un DELETE sin condición
  insert into _anu_ult
  select distinct on (m.cliente_id, m.ad_id) m.cliente_id, m.comunidad_id, m.ad_id, m.ad_nombre, m.campana_nombre, m.adset_nombre,
         (select min(x.fecha) from crm_comunidades_v2.meta_ads_anuncio_metrica x where x.cliente_id = m.cliente_id and x.ad_id = m.ad_id)
    from crm_comunidades_v2.meta_ads_anuncio_metrica m
   where (p_cliente is null or m.cliente_id = p_cliente)
   order by m.cliente_id, m.ad_id, m.fecha desc;

  -- 1) Códigos cargados a mano que todavía no tienen ad_id: se vinculan por nombre normalizado y comunidad.
  update crm_comunidades_v2.anuncio_codigo a
     set ad_id = u.ad_id, adset_nombre = u.adset, campana_nombre = coalesce(nullif(u.campana, ''), a.campana_nombre)
    from _anu_ult u
   where a.ad_id is null and a.cliente_id = u.cliente_id and a.comunidad_id = u.comunidad_id
     and crm_comunidades_v2.normalizar_nombre(a.anuncio_nombre) = crm_comunidades_v2.normalizar_nombre(u.ad_nombre)
     and not exists (select 1 from crm_comunidades_v2.anuncio_codigo b where b.cliente_id = a.cliente_id and b.ad_id = u.ad_id);

  -- 2) Anuncios que ya están en el catálogo: se actualizan nombre, campaña y conjunto (el código no cambia).
  update crm_comunidades_v2.anuncio_codigo a
     set anuncio_nombre = u.ad_nombre, campana_nombre = coalesce(nullif(u.campana, ''), a.campana_nombre), adset_nombre = u.adset
    from _anu_ult u
   where a.cliente_id = u.cliente_id and a.ad_id = u.ad_id
     and (a.anuncio_nombre is distinct from u.ad_nombre or a.adset_nombre is distinct from u.adset
          or a.campana_nombre is distinct from coalesce(nullif(u.campana, ''), a.campana_nombre))
     and btrim(u.ad_nombre) <> '';

  -- 3) Anuncios nuevos, en dos pasadas para que un número del nombre nunca se lo lleve otro anuncio:
  --    a) los que traen número en el nombre conservan ese número si está libre (el primero que apareció se lo queda);
  --    b) el resto (sin número, o con el número ya tomado) recibe el primer número libre de su zona.
  for v_pasada in 1..2 loop
    for r in
      select u.*, co.nombre as zona
        from _anu_ult u
        join crm_comunidades_v2.comunidad co on co.id = u.comunidad_id and co.cliente_id = u.cliente_id
       where not exists (select 1 from crm_comunidades_v2.anuncio_codigo a where a.cliente_id = u.cliente_id and a.ad_id = u.ad_id)
         and btrim(u.ad_nombre) <> ''
         and (v_pasada = 2 or crm_comunidades_v2.numero_anuncio(u.ad_nombre) is not null)
       order by u.primero, u.ad_id
    loop
      v_pref := crm_comunidades_v2.prefijo_zona(r.zona);
      v_n := crm_comunidades_v2.numero_anuncio(r.ad_nombre);
      v_cod := case when v_n is not null then v_pref || '-' || lpad(v_n::text, 2, '0') end;
      if v_cod is not null and exists (select 1 from crm_comunidades_v2.anuncio_codigo b where b.cliente_id = r.cliente_id and b.codigo = v_cod) then
        continue when v_pasada = 1;   -- número tomado: espera a la segunda pasada
        v_cod := null;
      end if;
      if v_cod is null then
        select coalesce(max(substring(b.codigo from '-([0-9]+)$')::int), 0) into v_max
          from crm_comunidades_v2.anuncio_codigo b
         where b.cliente_id = r.cliente_id and b.codigo like v_pref || '-%';
        v_n := v_max + 1;
        v_cod := v_pref || '-' || lpad(v_n::text, 2, '0');
        while exists (select 1 from crm_comunidades_v2.anuncio_codigo b where b.cliente_id = r.cliente_id and b.codigo = v_cod) loop
          v_n := v_n + 1; v_cod := v_pref || '-' || lpad(v_n::text, 2, '0');
        end loop;
      end if;
      insert into crm_comunidades_v2.anuncio_codigo (cliente_id, comunidad_id, codigo, anuncio_nombre, campana_nombre, adset_nombre, ad_id, automatico)
      values (r.cliente_id, r.comunidad_id, v_cod, r.ad_nombre, nullif(r.campana, ''), r.adset, r.ad_id, true);
      v_nuevos := v_nuevos + 1;
    end loop;
  end loop;

  return v_nuevos;
end;
$$;
revoke all on function crm_comunidades_v2.registrar_anuncios_en_catalogo(uuid) from public, anon, authenticated;
grant execute on function crm_comunidades_v2.registrar_anuncios_en_catalogo(uuid) to service_role;
comment on function crm_comunidades_v2.registrar_anuncios_en_catalogo(uuid) is
  'Registra en anuncio_codigo cada anuncio de meta_ads_anuncio_metrica que todavía no tiene código (ZONA-NN) y actualiza los nombres. Idempotente. La corre meta_anuncios_aplicar.';

