-- Una comunidad por cliente para El Enjambre, La Comunidad y La Escapada, con la cuenta de Meta y las campañas de cada uno.
-- Decisión de Juan (17/12/2026): una comunidad por cliente; las localidades no aplican a estos tres (si cambia, se avisa).
-- Sin esto, los anuncios de estos clientes no se asignaban a ninguna comunidad y la Vista general y los reportes salían vacíos.
-- Las campañas salen de la API de Meta (cuentas «TQN - Growing 2 - LC» y «La Escapada - Taquion»). Una regla por campaña completa
-- (adset_nombre nulo): cubre también los conjuntos nuevos que se creen dentro de la campaña. Idempotente: se puede correr dos veces.
set search_path = crm_comunidades_v2, public;

-- 1) Cuenta de Meta de cada cliente (la que lee la función meta-anuncios).
update cliente set meta_cuenta_id = '1669338306456901' where slug in ('el-enjambre', 'la-comunidad') and meta_cuenta_id is null;
update cliente set meta_cuenta_id = '728417251039075'  where slug = 'la-escapada' and meta_cuenta_id is null;

-- 2) Una comunidad por cliente, con el nombre del cliente (así debe llegar el community_id desde ManyChat).
insert into comunidad (cliente_id, nombre)
select c.id, v.nombre
from (values ('el-enjambre', 'El Enjambre'), ('la-comunidad', 'La Comunidad'), ('la-escapada', 'La Escapada')) as v(slug, nombre)
join cliente c on c.slug = v.slug
where not exists (select 1 from comunidad x where x.cliente_id = c.id and x.nombre = v.nombre);

-- 3) Reglas: qué campañas de Meta cuentan para cada comunidad.
insert into comunidad_meta_origen (cliente_id, comunidad_id, campana_nombre, adset_nombre, cuenta)
select c.id, co.id, v.campana, null, true
from (values
  ('el-enjambre', 'El Enjambre',  'TQN_AON_META_INTERACCION_MANUAL_ENJAMBRE'),
  ('la-comunidad', 'La Comunidad', 'TQN_AON_META_INTERACCION_RMARCA_MANUAL_LA_COMUNIDAD'),
  ('la-escapada', 'La Escapada', 'TQN_AON_META_CON_INTERACCION_MANUAL_LA_ESCAPADA_ZONAS'),
  ('la-escapada', 'La Escapada', 'TQN_AON_META_CON_AWARENESS_MANUAL_ESCAPADA_PAÍS')
) as v(slug, comunidad, campana)
join cliente c on c.slug = v.slug
join comunidad co on co.cliente_id = c.id and co.nombre = v.comunidad
where not exists (select 1 from comunidad_meta_origen o where o.comunidad_id = co.id and o.campana_nombre = v.campana and o.adset_nombre is null);