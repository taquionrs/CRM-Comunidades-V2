-- ============================================================================
-- Todo un País: 5 comunidades nuevas (canales de WhatsApp nuevos), 16/12/2026
--
-- Nombre = cliente + localidad: "Todo un País - Tilisarao". Es el texto EXACTO que cada rama de ManyChat manda como
-- community_id en el POST al webhook (si difiere en una letra responde "Comunidad no encontrada").
-- Las comunidades que ya existían (Quines, La Toma, San Luis Capital) conservan su nombre.
-- Idempotente: no duplica si se corre dos veces. No toca nada existente. Sin reglas de Meta todavía (hay que saber
-- el conjunto de anuncios de cada zona).
-- ============================================================================
insert into crm_comunidades_v2.comunidad (cliente_id, nombre)
select cl.id, v.nombre
  from crm_comunidades_v2.cliente cl
  cross join (values
    ('Todo un País - Tilisarao'),
    ('Todo un País - Buena Esperanza'),
    ('Todo un País - Potrero de los Funes'),
    ('Todo un País - El Trapiche'),
    ('Todo un País - San Francisco del Monte de Oro')
  ) as v(nombre)
 where cl.slug = 'todo-un-pais'
   and not exists (select 1 from crm_comunidades_v2.comunidad c where c.cliente_id = cl.id and c.nombre = v.nombre);

select nombre, oculta from crm_comunidades_v2.comunidad
 where cliente_id = (select id from crm_comunidades_v2.cliente where slug = 'todo-un-pais') order by nombre;
