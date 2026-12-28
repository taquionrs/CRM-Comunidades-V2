// Biblioteca del CRM: la lista de documentos de documentación (PDF) que se abren desde el menú. Misma ficha que la Biblioteca de Pulso.
//
// Regla: UNA ficha por cada archivo de la carpeta `biblioteca/` y UN archivo por cada ficha (lo verifica tests/biblioteca.test.mjs).
// Para sumar un documento: copiá el PDF en `biblioteca/<categoría>/` y agregá su ficha acá abajo (guía: docs/how-to/agregar-un-documento-a-la-biblioteca.md).
// Para reemplazarlo por una versión nueva: agregá la ficha nueva con la misma `serie` y pasá la anterior a `vigente: false` (queda en «Versiones anteriores»).
//
// Los archivos NO están en `public/`: se sirven por /api/biblioteca?id=<id>, que exige la sesión del CRM (api/biblioteca.js).
// Aunque el repo es público, la carpeta no se publica en el sitio. Sin dependencias del navegador ni del servidor: la usan la pantalla, la ruta y las pruebas.

export const CATEGORIAS = [
  { key:'como-usar', titulo:'Cómo usar el CRM', detalle:'Guías paso a paso para el equipo.' },
  { key:'definiciones', titulo:'Definiciones y métricas', detalle:'Qué significa cada número del CRM y de dónde sale.' },
  { key:'tracking', titulo:'Tracking y reportes', detalle:'Qué se mide, qué falta medir y cómo se reporta a las comunidades.' },
  { key:'procedimientos', titulo:'Procedimientos', detalle:'SOP e instructivos para tareas puntuales.' },
  { key:'proyectos', titulo:'Proyectos y decisiones', detalle:'Propuestas, proyectos y decisiones que dieron forma al CRM y a sus productos hermanos.' },
];

// serie = el mismo documento en distintas versiones; vigente = la que se muestra (las demás van plegadas). fecha = AAAA-MM-DD.
export const DOCUMENTOS = [
  // Cómo usar el CRM
  { id:'guia-para-el-equipo-ignite', titulo:'Guía del CRM V2 para el equipo IGNITE', descripcion:'Para qué sirve el CRM y cómo se usa cada pantalla, explicado para el equipo (19 diapositivas).', categoria:'como-usar', serie:'guia-para-el-equipo-ignite', version:'Única', fecha:'2026-11-06', archivo:'como-usar/guia-para-el-equipo-ignite.pdf', vigente:true },
  { id:'menu-antes-y-despues-opcion-f-v2', titulo:'CRM Comunidades V2: menú antes y después', descripcion:'Cómo cambió el menú del CRM, de la lista larga a las cinco áreas (Opción F).', categoria:'como-usar', serie:'menu-antes-y-despues', version:'V2 (Opción F)', fecha:'2026-12-11', archivo:'como-usar/menu-antes-y-despues-opcion-f-v2.pdf', vigente:true },
  { id:'menu-antes-y-despues-v1', titulo:'CRM Comunidades V2: menú antes y después', descripcion:'Primera versión de la presentación del cambio de menú.', categoria:'como-usar', serie:'menu-antes-y-despues', version:'V1', fecha:'2026-12-11', archivo:'como-usar/menu-antes-y-despues-v1.pdf', vigente:false },
  { id:'guia-rapida-del-crm', titulo:'Guía rápida del CRM', descripcion:'Qué es el CRM de Comunidades y cómo funciona, para el equipo (anterior al menú por áreas del V2).', categoria:'como-usar', serie:'guia-rapida', version:'Única', fecha:'2026-09-29', archivo:'como-usar/guia-rapida-del-crm.pdf', vigente:true },

  { id:'alertas-para-completar', titulo:'Las alertas «Para completar»', descripcion:'Qué significa cada alerta del CRM, cuándo aparece y qué hacer.', categoria:'como-usar', serie:'alertas-para-completar', version:'V1', fecha:'2026-12-24', archivo:'como-usar/alertas-para-completar-v1.pdf', vigente:true },
  { id:'conteo-automatico-de-whatsapp', titulo:'Conteo automático de miembros de WhatsApp', descripcion:'Cómo se cuentan solos los miembros, cómo sumar un grupo y qué hacer si algo falla.', categoria:'como-usar', serie:'conteo-automatico-de-whatsapp', version:'V1', fecha:'2026-12-28', archivo:'como-usar/conteo-automatico-de-whatsapp-v1.pdf', vigente:true },
  // Definiciones y métricas
  { id:'definiciones-y-lineas-de-base', titulo:'Definiciones y líneas de base', descripcion:'Qué significa cada métrica del CRM y los valores de partida para compararlas (borrador del 10/10/2026).', categoria:'definiciones', serie:'definiciones-y-lineas-de-base', version:'v0', fecha:'2026-10-10', archivo:'definiciones/definiciones-y-lineas-de-base-v0.pdf', vigente:true },
  { id:'guia-de-crr-y-churn', titulo:'Guía de CRR y churn', descripcion:'Cómo leer la tabla de retención (CRR) y churn: cuánta gente se queda en cada comunidad.', categoria:'definiciones', serie:'guia-de-crr-y-churn', version:'Única', fecha:'2026-11-17', archivo:'definiciones/guia-de-crr-y-churn.pdf', vigente:true },
  { id:'revision-de-columnas-y-metricas-por-comunidad', titulo:'Revisión de columnas y métricas por comunidad', descripcion:'De las 32 columnas de Métricas por comunidad, cuáles quedan visibles y cuáles se ocultan por defecto.', categoria:'definiciones', serie:'revision-de-columnas', version:'11/11/2026', fecha:'2026-11-17', archivo:'definiciones/revision-de-columnas-y-metricas-por-comunidad.pdf', vigente:true },
  { id:'base-limpia-dedup-y-cruda', titulo:'Base limpia, Dedup y Data cruda', descripcion:'Documentación de las tres tablas de datos del CRM: qué guarda cada una y para qué sirve.', categoria:'definiciones', serie:'base-limpia-dedup-y-cruda', version:'1.0', fecha:'2026-11-18', archivo:'definiciones/base-limpia-dedup-y-cruda.pdf', vigente:true },
  { id:'puntaje-instagram-vs-whatsapp', titulo:'Puntaje de participación: Instagram vs WhatsApp', descripcion:'Puntaje de cada canal (0 a 10 por criterio) con los criterios de la carta oferta, al 15/10/2026.', categoria:'definiciones', serie:'puntaje-instagram-vs-whatsapp', version:'Única', fecha:'2026-10-15', archivo:'definiciones/puntaje-instagram-vs-whatsapp.pdf', vigente:true },

  // Tracking y reportes
  { id:'tracking-actual-2026-11-11', titulo:'Tracking actual del CRM', descripcion:'Qué está cubierto, parcial o sin cubrir en la cadena anuncio → conversación → flow → grupo → CRM → tablero (al 11/11/2026).', categoria:'tracking', serie:'tracking-del-crm', version:'11/11/2026', fecha:'2026-11-11', archivo:'tracking/tracking-actual-2026-11-11.pdf', vigente:true },
  { id:'repaso-tracking-whatsapp-2026-10-19', titulo:'Repaso del tracking de WhatsApp', descripcion:'Repaso del tracking de las acciones principales por WhatsApp (19/10/2026); lo actualiza el tracking del 11/11.', categoria:'tracking', serie:'tracking-del-crm', version:'19/10/2026', fecha:'2026-10-19', archivo:'tracking/repaso-tracking-whatsapp-2026-10-19.pdf', vigente:false },
  { id:'analisis-y-reporte-de-tracking-2026-11-13', titulo:'Análisis y reporte de tracking', descripcion:'Dónde se pierde la medición entre Meta y el CRM en Cortado en Jarrito (estado al 13/11/2026).', categoria:'tracking', serie:'analisis-y-reporte-de-tracking', version:'13/11/2026', fecha:'2026-11-13', archivo:'tracking/analisis-y-reporte-de-tracking-2026-11-13.pdf', vigente:true },
  { id:'datos-que-faltan-trackear', titulo:'Datos que faltan trackear', descripcion:'Por cada sección del panel, qué datos todavía no se capturan y cómo se resolvería (al 15/10/2026).', categoria:'tracking', serie:'datos-que-faltan-trackear', version:'Única', fecha:'2026-10-15', archivo:'tracking/datos-que-faltan-trackear.pdf', vigente:true },
  { id:'plan-de-pruebas-de-campanas-cortado-en-jarrito', titulo:'Plan de pruebas de campañas: Cortado en Jarrito', descripcion:'Cómo mejorar el costo por miembro nuevo en Cortado en Jarrito, de a una prueba por vez.', categoria:'tracking', serie:'plan-de-pruebas-de-campanas', version:'1.0', fecha:'2026-11-18', archivo:'tracking/plan-de-pruebas-de-campanas-cortado-en-jarrito.pdf', vigente:true },
  { id:'flyer-de-ejemplo-reporte-de-comunidades', titulo:'Flyer de ejemplo: reporte de comunidades', descripcion:'Ejemplo de reporte de una comunidad (Cortado en Jarrito, 26/10 al 17/11/2026), versión con logo.', categoria:'tracking', serie:'flyer-reporte-de-comunidades', version:'Con logo', fecha:'2026-11-18', archivo:'tracking/flyer-de-ejemplo-con-logo.pdf', vigente:true },
  { id:'flyer-de-ejemplo-reporte-de-comunidades-sin-logo', titulo:'Flyer de ejemplo: reporte de comunidades', descripcion:'El mismo reporte de ejemplo, sin logo.', categoria:'tracking', serie:'flyer-reporte-de-comunidades', version:'Sin logo', fecha:'2026-11-18', archivo:'tracking/flyer-de-ejemplo-sin-logo.pdf', vigente:false },

  // Procedimientos
  { id:'sop-001-alta-de-cliente', titulo:'SOP-001: alta de un cliente', descripcion:'Paso a paso para dar de alta un cliente en el CRM de Comunidades V2, con la prueba final en Data_Cruda.', categoria:'procedimientos', serie:'sop-001-alta-de-cliente', version:'1.5', fecha:'2026-10-08', archivo:'procedimientos/sop-001-alta-de-cliente.pdf', vigente:true },
  { id:'instructivo-trigger-manychat-cortado', titulo:'Instructivo: trigger de ManyChat cortado', descripcion:'Cómo agregar el aviso de «Trigger entregado» en el flow de ManyChat de Cortado en Jarrito (10 minutos).', categoria:'procedimientos', serie:'instructivo-trigger-manychat-cortado', version:'Única', fecha:'2026-10-08', archivo:'procedimientos/instructivo-trigger-manychat-cortado.pdf', vigente:true },

  // Proyectos y decisiones
  { id:'sso-que-necesita-el-crm', titulo:'SSO: qué necesita el CRM', descripcion:'Qué necesita el CRM del login único con la cuenta de Google Workspace de Taquion (pedido a Tecnología, 19/10/2026).', categoria:'proyectos', serie:'sso-que-necesita-el-crm', version:'Única', fecha:'2026-10-19', archivo:'proyectos/sso-que-necesita-el-crm.pdf', vigente:true },
  { id:'propuesta-comunidades-nivel-2-v2', titulo:'Propuesta Comunidades Nivel 2', descripcion:'Un «universo» propio para cada cliente, con medición real de miembros activos.', categoria:'proyectos', serie:'propuesta-comunidades-nivel-2', version:'V2', fecha:'2026-11-05', archivo:'proyectos/propuesta-comunidades-nivel-2-v2.pdf', vigente:true },
  { id:'propuesta-comunidades-nivel-2-v1', titulo:'Propuesta Comunidades Nivel 2', descripcion:'Primera versión de la propuesta.', categoria:'proyectos', serie:'propuesta-comunidades-nivel-2', version:'V1', fecha:'2026-11-05', archivo:'proyectos/propuesta-comunidades-nivel-2-v1.pdf', vigente:false },
  { id:'hilo-documentacion-del-proyecto-v1', titulo:'Hilo: documentación del proyecto', descripcion:'Memoria narrativa de Las comunidades: documentación de Hilo, una propuesta para armar el equipo.', categoria:'proyectos', serie:'hilo-documentacion', version:'V1', fecha:'2026-12-13', archivo:'proyectos/hilo-documentacion-del-proyecto-v1.pdf', vigente:true },
  { id:'como-se-dividio-norte-kpi-v1', titulo:'Cómo se dividió Norte-KPI', descripcion:'Qué pasó con cada pantalla de Norte-KPI (antes Brújula) y dónde vive hoy.', categoria:'proyectos', serie:'como-se-dividio-norte-kpi', version:'V1', fecha:'2026-12-10', archivo:'proyectos/como-se-dividio-norte-kpi-v1.pdf', vigente:true },
  { id:'traspaso-de-contexto-norte-kpi-pulso-crm-v1', titulo:'Traspaso de contexto: Norte-KPI, Pulso y CRM', descripcion:'Dónde vive cada sistema, quién lo lleva y qué decisiones se tomaron, para retomar el trabajo sin perder lo que estaba en conversaciones.', categoria:'proyectos', serie:'traspaso-de-contexto', version:'V1', fecha:'2026-12-09', archivo:'proyectos/traspaso-de-contexto-norte-kpi-pulso-crm-v1.pdf', vigente:true },
  { id:'pulso-cortes-de-finanzas-spec', titulo:'Pulso: cortes de finanzas hacia Superlum y el P&L', descripcion:'Propuesta de un botón en Finanzas de Pulso que genera un corte del período (30/10/2026; nada implementado).', categoria:'proyectos', serie:'pulso-cortes-de-finanzas', version:'Propuesta', fecha:'2026-11-02', archivo:'proyectos/pulso-cortes-de-finanzas-spec.pdf', vigente:true },
  { id:'pulso-roadmap-de-octubre', titulo:'Pulso Ignite: roadmap de la semana que viene', descripcion:'Qué había que resolver en Pulso la semana siguiente al 9/10/2026, empezando por el despliegue en Vercel.', categoria:'proyectos', serie:'pulso-roadmap-de-octubre', version:'9/10/2026', fecha:'2026-10-09', archivo:'proyectos/pulso-roadmap-de-octubre.pdf', vigente:true },
  { id:'newsletter-mockup-de-la-pestana-v1', titulo:'Newsletter: mockup de la pestaña del CRM', descripcion:'Cómo se vería la pestaña Newsletter en el CRM (maqueta con números de ejemplo, solo Marketing).', categoria:'proyectos', serie:'newsletter-mockup', version:'V1', fecha:'2026-12-09', archivo:'proyectos/newsletter-mockup-de-la-pestana-v1.pdf', vigente:true },
  { id:'newsletter-email-de-requerimientos', titulo:'Newsletter: email de requerimientos', descripcion:'Los requerimientos completos de la newsletter de Norte-KPI.', categoria:'proyectos', serie:'newsletter-requerimientos', version:'Completo', fecha:'2026-12-07', archivo:'proyectos/newsletter-email-de-requerimientos.pdf', vigente:true },
  { id:'newsletter-email-de-requerimientos-corto', titulo:'Newsletter: email de requerimientos (corto)', descripcion:'La versión corta del email de requerimientos de la newsletter.', categoria:'proyectos', serie:'newsletter-requerimientos-corto', version:'Corto', fecha:'2026-12-07', archivo:'proyectos/newsletter-email-de-requerimientos-corto.pdf', vigente:true },
];

export const documentoPorId = (id) => DOCUMENTOS.find(d => d.id === id);

// Los documentos de una categoría agrupados por serie: la versión vigente y sus anteriores (la más nueva primero).
export function seriesDe(categoria){
  const grupos = new Map();
  for (const d of DOCUMENTOS.filter(x => x.categoria === categoria)) grupos.set(d.serie, [...(grupos.get(d.serie) || []), d]);
  return [...grupos.values()]
    .map(docs => {
      const vigente = docs.find(d => d.vigente) || docs[0];
      const anteriores = docs.filter(d => d !== vigente).sort((a, b) => b.fecha.localeCompare(a.fecha));
      return { vigente, anteriores };
    })
    .sort((a, b) => b.vigente.fecha.localeCompare(a.vigente.fecha));
}

// Problemas de la lista (vacía si está bien): ids o archivos repetidos, series sin vigente o con más de una, categorías que no existen.
export function revisarDocumentos(docs = DOCUMENTOS){
  const errores = [], ids = new Set(), archivos = new Set();
  for (const d of docs) {
    if (!/^[a-z0-9-]+$/.test(d.id)) errores.push(`id inválido: ${d.id}`);
    if (ids.has(d.id)) errores.push(`id repetido: ${d.id}`);
    ids.add(d.id);
    if (archivos.has(d.archivo)) errores.push(`archivo repetido: ${d.archivo}`);
    archivos.add(d.archivo);
    if (!CATEGORIAS.some(c => c.key === d.categoria)) errores.push(`categoría inexistente en ${d.id}`);
    if (!d.archivo.startsWith(d.categoria + '/') || d.archivo.includes('..')) errores.push(`el archivo de ${d.id} no está en la carpeta de su categoría`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)) errores.push(`fecha inválida en ${d.id}`);
  }
  for (const serie of new Set(docs.map(d => d.serie))) {
    const n = docs.filter(d => d.serie === serie && d.vigente).length;
    if (n !== 1) errores.push(`la serie ${serie} tiene ${n} versiones vigentes (tiene que haber exactamente una)`);
  }
  return errores;
}
