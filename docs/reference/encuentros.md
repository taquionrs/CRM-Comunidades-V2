# Encuentros (pestaña del CRM)

Muestra quién se anotó a cada encuentro de la comunidad, con la lista exportable y el recordatorio por WhatsApp. Solo la ve el rol **Marketing**. Se agregó el 10/12/2026 (db/056) como parte de la migración desde Norte-KPI.

## De dónde salen los datos
- **Los encuentros** se **cargan y publican en Norte-KPI** (pantalla Encuentros): quedan dentro del contenido de la página, en la clave reservada `__encuentros` de `landings.content_versions`. El CRM solo los lee.
- **Las anotaciones** son las respuestas del formulario oculto `enc-<id>` que la home dibuja en cada encuentro. Se leen con `respuestas_formularios_todas` (db/055) y se filtran por ese prefijo.

## Qué se ve
- Encuentros publicados, con la barra «X de Y lugares» (completo cuando se llena el cupo). Primero los próximos, después «Ya pasaron». La hora es la de Argentina.
- Anotados de cada uno, **sin repetir el mismo WhatsApp** (cuenta los últimos 10 dígitos), del más nuevo al más viejo.
- **Exportar lista** (CSV; las celdas que empiezan con `=`, `+`, `-` o `@` llevan una comilla delante para que Excel no las ejecute).
- **Recordatorio:** el CRM no manda mensajes solo. Arma el texto («¡Hola! Te recordamos que te anotaste a …») y un botón **WhatsApp** por persona que abre el chat con el mensaje escrito; se puede copiar el mensaje.
- Selector de página si hay encuentros publicados en más de una.

## Función de la base
`crm_comunidades_v2.encuentros_publicados()` devuelve, por página, los encuentros de su **última** versión publicada (solo si hay al menos uno). Solo lee; solo Marketing o clave de servicio; sin el esquema `landings` devuelve vacío. Archivo: `db/056_encuentros_publicados.sql`.

## Límites
- No se cargan ni se editan encuentros desde el CRM (decisión del 9/12/2026: la carga queda con la publicación de la home).
- Son datos personales: usalos solo para lo que la comunidad espera.
