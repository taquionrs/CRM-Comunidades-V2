// Las pestañas del CRM y el subtítulo de cada pantalla (incluye las que no están en el menú: usuarios y configuración).
// Una pestaña = una ruta: cuando el panel migre a Next.js, cada clave de acá pasa a ser una carpeta de app/. Módulo nativo (PR 3).
export const TABS = [
  { key:'vista_general', label:'Vista general' },
  { key:'overview', label:'Overview' },
  { key:'resumen', label:'Resumen' },
  { key:'control', label:'Control_Comunidades' },
  { key:'atribucion', label:'Atribucion' },
  { key:'base_limpia', label:'Base_Limpia' },
  { key:'contactos', label:'Contactos' },
  { key:'cruces', label:'Cruces' },
  { key:'mapa', label:'Mapa' },
  { key:'ingresos', label:'Ingresos' },
  { key:'dedup', label:'Data_Deduplicada' },
  { key:'crudo', label:'Data_Cruda' },
  { key:'formularios', label:'Respuestas_Formularios' },
  { key:'integraciones', label:'Integraciones' },
  { key:'encuentros', label:'Encuentros' },
  { key:'destacadas', label:'Destacadas' },
  { key:'activacion', label:'Activación (Email)' },
];
export const TAB_SUB = {
  vista_general:'Lo importante del cliente en una pantalla — para el daily y el weekly (15 minutos)',
  overview:'Panel ejecutivo macro — KPIs globales y distribución por comunidad',
  resumen:'Cómo crece la base de personas — altas por origen y por semana, personas activas y calidad de los datos',
  control:'Métricas de performance por plataforma (Meta Ads · ManyChat · WhatsApp)',
  atribucion:'Atribución: qué anuncio trajo a cada persona — qué se atribuye hoy, cómo y qué falta',
  base_limpia:'Gestor de usuarios nominados — vista de cliente',
  ingresos:'Sponsors por barrio — qué marca paga por cada espacio, cuánto por mes y hasta cuándo',
  mapa:'Los grupos del cliente sobre el mapa de CABA — integrantes y etapas de cada zona, solo cantidades',
  cruces:'Qué personas están en más de un grupo del mismo cliente — solo cantidades',
  contactos:'Una fila por persona — todos los orígenes por los que pasó (bot, Instagram, listas de miembros y formularios), su barrio y su comunidad',
  dedup:'Log técnico de atribución — primer evento por teléfono',
  crudo:'Registro de eventos recibidos de ManyChat — con nombre, comunidad y detalle',
  formularios:'Lo que la gente completó en los formularios de la landing del cliente — igual que en Brújula',
  integraciones:'Por dónde entran las personas al CRM — qué está recibiendo datos, desde cuándo y qué falta conectar',
  encuentros:'Quién se anotó a cada encuentro de la comunidad — lista, exportación y recordatorio por WhatsApp',
  destacadas:'Las historias de la semana para la home — se juntan de Instagram y YouTube, se elige hasta 3, se revisa el texto y se aprueba',
  activacion:'Campañas de email por Mailchimp — el recorrido paso a paso y cuál es el próximo paso ideal',
  usuarios:'Quién entra al CRM y con qué rol — solo administradores',
  configuracion:'Elegí qué pestañas ver en el menú y en qué orden — es una preferencia de este navegador',
  biblioteca:'Los documentos del CRM: guías, definiciones, tracking, procedimientos y proyectos — la versión vigente a la vista',
};
// Pestaña a mostrar: la pedida si el rol la ve (o es Configuración o Biblioteca, que siempre se ven); si no, Overview.
export function tabValida(clave, visibles){
  return clave === 'configuracion' || clave === 'biblioteca' || (visibles || []).some(t => t.key === clave) ? clave : 'overview';
}
// Título del encabezado para una pestaña ('Configuración' no está en la lista de pestañas visibles).
export function tituloDeTab(clave, visibles){
  if (clave === 'configuracion') return 'Configuración';
  if (clave === 'biblioteca') return 'Biblioteca';
  const t = (visibles || []).find(x => x.key === clave);
  return t ? t.label : 'Overview';
}
