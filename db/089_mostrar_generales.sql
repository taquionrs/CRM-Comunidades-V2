-- 089 — Volver a mostrar los grupos "(general)" en el CRM, en todos los clientes (decisión de Juan, 23/12/2026: las bases están creciendo).
-- Deshace db/047 (Cortado en Jarrito) y db/048 (Todo un País): vuelven a figurar y a contar en tablas, totales, CRR, reportes y
-- exportaciones. No cambia miembros ni ningún otro dato. Idempotente.
update crm_comunidades_v2.comunidad co
   set oculta = false
  from crm_comunidades_v2.cliente cl
 where cl.id = co.cliente_id
   and ((cl.slug = 'cortado-en-jarrito' and co.nombre = 'Cortado en Jarrito (general)')
     or (cl.slug = 'todo-un-pais' and co.nombre = 'Todo un País (general)'));
