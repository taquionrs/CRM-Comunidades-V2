-- 089 — Volver a mostrar "Cortado en Jarrito (general)" en el CRM (decisión de Juan, 23/12/2026: la base del grupo está creciendo).
-- Deshace para este cliente lo de db/047: vuelve a figurar y a contar en tablas, totales, CRR, reportes y exportaciones.
-- "Todo un País (general)" (db/048) sigue oculta. No cambia miembros ni ningún otro dato. Idempotente.
update crm_comunidades_v2.comunidad co
   set oculta = false
  from crm_comunidades_v2.cliente cl
 where cl.id = co.cliente_id and cl.slug = 'cortado-en-jarrito' and co.nombre = 'Cortado en Jarrito (general)';
