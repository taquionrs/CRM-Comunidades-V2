// Novedades del CRM (campanita del encabezado): lista escrita a mano y funciones puras. Módulo nativo (PR 2 de la modularización).
// Para agregar una: docs/how-to/agregar-una-novedad.md — se suma UNA entrada arriba de todo en NOVEDADES.
// Novedades del CRM: lo que se muestra al tocar la campanita del encabezado (como en Pulso). Lista escrita a mano, sin base de datos:
// cada PR que cambia algo que el equipo ve, o cada comunicación que haya que dar, agrega UNA entrada ARRIBA DE TODO. Ver docs/how-to/agregar-una-novedad.md.
// Reglas: más nueva primero; el id es único y estable (la campanita recuerda en el navegador cuál fue la última que se vio); texto en lenguaje simple,
// sin datos de clientes ni claves. `marketing: true` = solo la ve el rol Marketing (habla de plata o de funciones solo de Marketing).
// `ruta` = pestaña donde se ve el cambio. Tipos: nuevo, mejora, cambio, arreglo y aviso (una comunicación: fechas, pedidos, recordatorios).
export const NOVEDAD_TIPO = { nuevo: 'Nuevo', mejora: 'Mejora', cambio: 'Cambio', arreglo: 'Arreglo', aviso: 'Aviso' };
export const NOVEDAD_AREA = { general: 'Todo el CRM', overview: 'Overview', control: 'Control_Comunidades', atribucion: 'Atribución', datos: 'Datos', reportes: 'Reportes' };
export const NOVEDADES = [
  { id: '2026-12-11-retencion-por-mes-de-alta', fecha: '2026-12-11', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'resumen',
    titulo: 'Resumen: retención por mes de alta',
    detalle: 'Una tabla nueva en Resumen agrupa a las personas por el mes en que aparecieron por primera vez y muestra, de cada mes, cuántas entraron a un grupo, cuántas siguen en un grupo hoy (la retención), y cuántas tuvieron actividad en los últimos 30 días. Es la mirada por personas del CRR; el CRR de cada comunidad no cambia.' },
  { id: '2026-12-11-etapas-en-resumen-y-acciones', fecha: '2026-12-11', tipo: 'mejora', area: 'datos', marketing: true, ruta: 'resumen',
    titulo: 'Etapas en Resumen y avisos nuevos en «Para completar»',
    detalle: 'Resumen muestra cuántas personas hay en cada etapa. Y la franja «Para completar» suma tres avisos sobre personas: quienes siguen en un grupo pero hace 60 días o más que no tienen actividad (En riesgo), quienes asistieron a un encuentro y están a una asistencia de ser embajadores, y las personas nuevas que todavía no entraron a un grupo. El botón lleva a Contactos ya filtrado, y cada aviso se puede posponer como los demás.' },
  { id: '2026-12-11-etapas-y-puntaje', fecha: '2026-12-11', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'contactos',
    titulo: 'Etapas y puntaje de cada persona',
    detalle: 'En Contactos aparecen dos columnas nuevas, Etapa y Puntaje, y botones para filtrar por etapa (Nuevo, En el grupo, Participa, Embajador, En riesgo, Salió, Contacto). La ficha de cada persona muestra su etapa y cómo se suma su puntaje. Se calculan al mirar la pantalla, con lo que ya está en el CRM; no cambian ningún dato. Las reglas se pueden leer en la misma pantalla («¿Cómo se calculan?»).' },
  { id: '2026-12-11-asistencia-en-ficha-y-resumen', fecha: '2026-12-11', tipo: 'mejora', area: 'datos', marketing: true, ruta: 'resumen',
    titulo: 'La asistencia a encuentros, en la ficha y en Resumen',
    detalle: 'En la ficha de cada persona hay una sección nueva «Encuentros» con los encuentros donde se marcó si asistió o no. En Resumen aparece «Asistencia a encuentros»: cuántas asistencias se marcaron, cuántas personas distintas asistieron y en cuántos encuentros se marcó. Lo que no se marcó no cuenta como falta.' },
  { id: '2026-12-11-asistencia-a-encuentros', fecha: '2026-12-11', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'encuentros',
    titulo: 'Encuentros: marcar quién asistió',
    detalle: 'En la lista de anotados de cada encuentro hay una columna nueva «¿Asistió?» con los botones Sí y No (tocar de nuevo el que está elegido borra la marca). Cada encuentro muestra cuántos de los marcados asistieron, y arriba aparece el porcentaje de asistencia total. Queda guardado quién marcó y cuándo. Solo lo ve el rol Marketing.' },
  { id: '2026-12-11-pestana-resumen', fecha: '2026-12-11', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'resumen',
    titulo: 'Nueva pestaña: Resumen',
    detalle: 'Muestra cómo crece la base de personas: cuántas hay, cuántas altas hubo en el período (comparadas con el período anterior), cuántas tuvieron actividad en los últimos 30 días, de dónde llegaron (por su primer origen), cómo fueron las altas semana a semana y qué tan completos están los datos (teléfono, nombre, email y barrio). Overview no cambia. Solo la ve el rol Marketing.' },
  { id: '2026-12-11-ficha-de-la-persona', fecha: '2026-12-11', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'contactos',
    titulo: 'Contactos: ficha de la persona',
    detalle: 'Tocá una fila de Contactos y se abre la ficha: sus datos (nombre, contacto, email, barrio donde vive), de dónde llegó, su estado con el historial de cambios y una línea de tiempo con todo lo que se registró de ella, de cualquier fuente. Es solo lectura. Solo la ve el rol Marketing.' },
  { id: '2026-12-11-pestana-contactos', fecha: '2026-12-11', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'contactos',
    titulo: 'Nueva pestaña: Contactos',
    detalle: 'Una fila por persona, con todos los orígenes por los que pasó (bot de WhatsApp, Instagram, listas de miembros y formularios), cuál fue el primero, su barrio, su comunidad y si sigue en algún grupo. Se puede buscar, filtrar por origen y exportar. Solo la ve el rol Marketing. Es solo una vista: no cambia la atribución ni ninguna métrica.' },
  { id: '2026-12-11-data-cruda-origen', fecha: '2026-12-11', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'crudo',
    titulo: 'Data_Cruda: todas las fuentes con su origen',
    detalle: 'Arriba de los contactos repetidos hay una tarjeta nueva que junta lo que entró por el bot, Instagram, las listas de miembros y los formularios, con una columna Origen y botones para filtrar por origen. Muestra cuántas personas pasaron por más de un origen. Solo la ve el rol Marketing.' },
  { id: '2026-12-10-miembros-nuevos-por-semana', fecha: '2026-12-10', tipo: 'nuevo', area: 'datos', ruta: 'overview',
    titulo: 'Overview: miembros nuevos por semana',
    detalle: 'Nueva tabla chica en Overview con cuántas personas entraron cada semana a cada comunidad. Al lado de cada número hay un + si entraron más que la semana anterior, un − si entraron menos y un = si igual. La última semana todavía no terminó.' },
  { id: '2026-12-10-menu-configurable', fecha: '2026-12-10', tipo: 'nuevo', area: 'datos',
    titulo: 'Configuración del menú',
    detalle: 'Ahora podés elegir qué pestañas ver en el menú lateral (con un interruptor), cambiarles el orden con ↑ ↓ y confirmar con Guardar o deshacer con Descartar. Lo que apagues no se borra. El menú lateral tiene scroll propio y “Configuración” queda siempre a mano. Es una preferencia de tu navegador: no cambia el menú de tus compañeros.' },
  { id: '2026-12-10-aviso-de-limite-de-filas', fecha: '2026-12-10', tipo: 'mejora', area: 'datos', marketing: true, ruta: 'crudo',
    titulo: 'Aviso cuando una lista llega a su límite',
    detalle: 'Data_Cruda, Envíos rechazados de formularios y Encuentros ahora avisan en pantalla cuando una lista llega justo al máximo de filas que se piden (por ejemplo, 200 eventos o 20.000 respuestas): puede haber más que no se ven. Antes se cortaba sin decir nada.' },
  { id: '2026-12-09-pestana-encuentros', fecha: '2026-12-09', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'encuentros',
    titulo: 'Nueva pestaña: Encuentros',
    detalle: 'Muestra los encuentros publicados en la home de la comunidad y quién se anotó a cada uno: barra de lugares, lista de anotados, exportación a CSV y el mensaje de recordatorio por WhatsApp (copiarlo o abrir el chat de cada persona). Los encuentros se siguen cargando y publicando en Norte-KPI. Esto reemplaza la lista de anotados de Norte-KPI.' },
  { id: '2026-12-09-respuestas-de-todas-las-paginas', fecha: '2026-12-09', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'formularios',
    titulo: 'Respuestas_Formularios: ver todas las páginas y borrar una respuesta',
    detalle: 'Arriba de las respuestas hay un selector: «Solo este cliente» (como siempre) o «Todas las páginas», que suma las de La Escapada, El Enjambre y La Comunidad, que no son clientes del CRM. Cada fila tiene un botón Borrar que pide confirmación (no se puede deshacer; la ficha del CRM no se toca). Esto reemplaza a Respuestas y Personas de Norte-KPI.' },
  { id: '2026-12-08-pestana-integraciones', fecha: '2026-12-08', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'integraciones',
    titulo: 'Nueva pestaña: Integraciones',
    detalle: 'Muestra por dónde entran las personas al CRM (bot de WhatsApp, formularios de las landings, encuentros, listas de miembros y Meta Ads), si cada fuente está recibiendo datos, cuándo llegó el último y cuántos en los últimos 30 días. También marca lo que todavía no está conectado. Solo la ve el rol Marketing.' },
  { id: '2026-12-08-personas-en-formularios', fecha: '2026-12-08', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'formularios',
    titulo: 'Respuestas_Formularios ahora tiene la vista Personas',
    detalle: 'Arriba de las respuestas aparece una fila por persona (no por envío): nombre, barrio, por dónde entró, si está suscripta a la newsletter, si dejó su WhatsApp y su última actividad. Tocá una persona para ver su ficha con la línea de tiempo; se puede buscar, filtrar por barrio y descargar en CSV. Todo lo que ya estaba (respuestas, envíos rechazados, CSV) sigue igual.' },
  { id: '2026-12-02-envios-rechazados-de-formularios', fecha: '2026-12-02', tipo: 'mejora', area: 'datos', marketing: true, ruta: 'formularios',
    titulo: 'Respuestas_Formularios ahora muestra los envíos rechazados',
    detalle: 'Debajo de las respuestas aparece la lista de intentos de enviar el formulario que no se guardaron: los descartados porque parecían un robot (la persona igual vio «gracias») y los que fallaron una validación (por ejemplo, sin tildar la aceptación). Sirve para encontrar por qué una persona real no quedó registrada.' },
  { id: '2026-12-02-respuestas-de-formularios', fecha: '2026-12-02', tipo: 'nuevo', area: 'datos', marketing: true, ruta: 'formularios',
    titulo: 'Nueva pestaña: Respuestas_Formularios',
    detalle: 'Muestra lo que la gente completó en los formularios de la landing del cliente (nombre, teléfono, email y lo que pida cada formulario), con el origen, si se copió al CRM, filtros por formulario y período y descarga en CSV. Es la misma información que la pantalla Respuestas de formularios de Brújula. Solo la ve el rol Marketing.' },
  { id: '2026-11-19-aviso-toca-cargar', fecha: '2026-11-19', tipo: 'mejora', area: 'general', marketing: true, ruta: 'control',
    titulo: 'Aviso «Toca cargar» los lunes y jueves',
    detalle: 'En Para completar (Overview y Control_Comunidades) aparece el aviso de cargar la lista de miembros cada lunes y jueves, hasta que la cargues, aunque hayas cargado el día anterior. Vale para todos los clientes y también llega en el recordatorio por correo de n8n.' },
  { id: '2026-11-18-logo-en-los-exportes', fecha: '2026-11-18', tipo: 'mejora', area: 'control', ruta: 'control',
    titulo: 'El logo de Taquión en el Excel y en el flyer',
    detalle: 'El Excel con formato lleva el logo en la columna de comunidad (queda fijo al desplazarte) y el flyer en PDF lo lleva arriba a la izquierda. Si no se puede cargar el logo, el archivo sale igual.' },
  { id: '2026-11-18-sin-tabla-de-retencion', fecha: '2026-11-18', tipo: 'cambio', area: 'control', ruta: 'control',
    titulo: 'Se quitó la tabla de retención de abajo',
    detalle: 'La tabla Retención de miembros (CRR) y churn, con su botón Exportar CSV, ya estaba completa dentro de Métricas por comunidad (período, miembros, CRR y churn con flechitas). Para bajarla, usá Exportar Excel, Exportar CSV o el Flyer de esa tabla.' },
  { id: '2026-11-18-flyer-del-reporte', fecha: '2026-11-18', tipo: 'nuevo', area: 'control', ruta: 'control',
    titulo: 'Flyer del reporte en PDF',
    detalle: 'El botón Flyer del reporte (PDF) de Métricas por comunidad baja una página lista para mandar al cliente: números clave, semáforo de cada comunidad, retención y churn con sus flechitas, y cómo leer el reporte. Usa las fechas y la comunidad elegidas.' },
  { id: '2026-11-18-excel-con-formato', fecha: '2026-11-18', tipo: 'nuevo', area: 'control', ruta: 'control',
    titulo: 'Exportar Excel con formato profesional',
    detalle: 'El botón Exportar Excel de Métricas por comunidad baja un archivo listo para presentar: etapas con color, números y monedas con su formato, semáforos pintados, flechitas, fila del total destacada y filtros. El CSV sigue disponible.' },
  { id: '2026-11-18-semaforo-en-el-excel', fecha: '2026-11-18', tipo: 'nuevo', area: 'reportes', marketing: true, ruta: 'control',
    titulo: 'El reporte semanal en Excel trae semáforos',
    detalle: 'Tres columnas nuevas al final: semáforo de cobertura, de frescura de la lista y estado general (Verde, Amarillo, Rojo, Revisar o Sin datos). Son los mismos umbrales que la tabla. Si usás la hoja Historial, agregá esos tres encabezados a la derecha.' },
  { id: '2026-11-18-consultas-generales', fecha: '2026-11-18', tipo: 'nuevo', area: 'overview', ruta: 'overview',
    titulo: 'Overview cuenta las consultas generales',
    detalle: 'Ahora ves cuántas personas escribieron al número sin elegir comunidad, cuántas siguen sin registrar y cuántas después eligieron una comunidad. Las registradas no se cuentan dos veces en el total.' },
  { id: '2026-11-18-atribucion-actualizada', fecha: '2026-11-18', tipo: 'mejora', area: 'atribucion', ruta: 'atribucion',
    titulo: 'La pestaña Atribución dice lo que hay hoy',
    detalle: 'Explica qué se atribuye hoy y cómo (gasto a comunidad, persona a comunidad, entrada a anuncio por código) y el estado real de los cinco requisitos para una atribución exacta.' },
  { id: '2026-11-18-aviso-conteo-20-11', fecha: '2026-11-18', tipo: 'aviso', area: 'datos',
    titulo: 'Próximo conteo de miembros: jueves 20/11',
    detalle: 'El conteo se hace lunes y jueves. Desde ahora el grupo «(general)» no se cuenta ni se carga: ya no es una comunidad del CRM.' },
  { id: '2026-11-17-semaforo-en-columnas', fecha: '2026-11-17', tipo: 'nuevo', area: 'control', ruta: 'control',
    titulo: 'Semáforos en la tabla de métricas',
    detalle: 'Tres columnas con punto de color: Estado (el peor de los semáforos), Cobertura del tracking y Frescura de la lista. Al pasar el mouse explican el porqué, por ejemplo «hace 22 días: más de 14 días».' },
  { id: '2026-11-17-columnas-de-fabrica', fecha: '2026-11-17', tipo: 'cambio', area: 'control', ruta: 'control',
    titulo: 'La tabla arranca con menos columnas',
    detalle: 'Se ocultaron de fábrica 16 columnas repetidas o de detalle. No se borró ninguna: se activan desde el botón Columnas. Si ya habías elegido las tuyas, se respetan.' },
  { id: '2026-11-17-ultimo-periodo-cerrado', fecha: '2026-11-17', tipo: 'mejora', area: 'control', ruta: 'control',
    titulo: 'La retención siempre tiene datos',
    detalle: 'Si las fechas elegidas no tocan ninguna carga de miembros, la tabla muestra el último período cerrado hasta el «Hasta» elegido, y la columna Período entre cargas dice cuál es. Antes quedaba vacía.' },
  { id: '2026-11-17-costo-por-miembro', fecha: '2026-11-17', tipo: 'cambio', area: 'control', marketing: true, ruta: 'control',
    titulo: 'Costo por miembro con los miembros reales',
    detalle: 'El costo por miembro neto ahora usa las cargas de lista completa (las del CRR) y la inversión de ese período. Nueva columna: costo por miembro nuevo, que no se rompe cuando un grupo pierde gente.' },
  { id: '2026-11-17-general-oculta', fecha: '2026-11-17', tipo: 'cambio', area: 'general',
    titulo: 'Los canales «(general)» ya no son comunidades',
    detalle: 'Cortado en Jarrito (general) y Todo un País (general) son el número oficial, no una comunidad: dejaron de verse y de sumar en tablas, totales, CRR, reportes y avisos. Los datos no se borraron.' },
  { id: '2026-11-17-crr-en-la-tabla', fecha: '2026-11-17', tipo: 'nuevo', area: 'control', ruta: 'control',
    titulo: 'CRR y churn en la tabla principal, con exportación',
    detalle: 'La retención y el churn, con una flechita verde o roja contra el período anterior, están en Métricas por comunidad. Los botones Exportar CSV bajan la tabla en formato para presentar a clientes.' },
  { id: '2026-11-17-para-completar', fecha: '2026-11-17', tipo: 'nuevo', area: 'general', marketing: true, ruta: 'overview',
    titulo: 'Para completar: el CRM te dice qué falta',
    detalle: 'Una franja arriba de Overview y Control_Comunidades con lo que el CRM necesita que completes (listas de miembros vencidas, cargas que no cuadran, Meta sin sincronizar, personas sin clasificar), con el botón que lo resuelve. Se puede posponer 7 días.' },
];
// Cuántas novedades son más nuevas que la última que esa persona vio (la lista va de la más nueva a la más vieja).
export function novedadesVisibles(lista, esMkt){ return (lista || []).filter(n => esMkt || !n.marketing); }
export function contarNovedadesSinVer(vistoId, lista){
  const i = (lista || []).findIndex(n => n.id === vistoId);
  return i < 0 ? (lista || []).length : i;
}
export function novedadSinVer(id, vistoId, lista){
  const idx = (lista || []).findIndex(n => n.id === id), visto = (lista || []).findIndex(n => n.id === vistoId);
  return idx >= 0 && (visto < 0 || idx < visto);
}
export function fechaNovedad(iso){
  const [a, m, d] = String(iso).split('-').map(Number);
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `${d} de ${meses[m - 1]}`;
}
