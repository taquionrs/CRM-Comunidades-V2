// Áreas del menú (Opción F del rediseño): las pestañas se agrupan en 5 áreas. Las áreas van en la barra superior y las pantallas del área elegida en el lateral.
// Solo cambia cómo se ve el menú: las claves de las pestañas, los permisos por rol y el menú personal (ocultar y ordenar) siguen igual.
// Funciones puras, sin acceso al navegador.
export const AREAS = [
  { key:'inicio', label:'Inicio', sub:'Qué pasó y cómo viene la base', tabs:['vista_general', 'overview', 'resumen'] },
  { key:'personas', label:'Personas', sub:'Quiénes son y de dónde vienen', tabs:['contactos', 'formularios', 'cruces', 'base_limpia'] },
  { key:'comunidades', label:'Comunidades', sub:'Cómo está cada barrio y cada grupo', tabs:['control', 'mapa', 'encuentros'] },
  { key:'crecimiento', label:'Crecimiento', sub:'De dónde llega la gente y qué ingresa', tabs:['atribucion', 'ingresos', 'destacadas', 'activacion'] },
  { key:'datos', label:'Datos y ajustes', sub:'Para quien administra el CRM', tabs:['crudo', 'dedup', 'integraciones', 'usuarios', 'configuracion', 'biblioteca'] },
];
// Área de una pestaña; una pestaña que no figura (una nueva) cae en la última, así nunca desaparece del menú.
export function areaDe(clave){
  const a = AREAS.find(x => x.tabs.includes(clave));
  return a || AREAS[AREAS.length - 1];
}
// Agrupa las pestañas que la persona ve (ya con su orden y sin las que apagó) en áreas; las áreas vacías no se muestran.
// ordenAreas (opcional): claves de las áreas en el orden elegido; las que no figuran quedan en su lugar de siempre, después.
export function areasEnOrden(ordenAreas){
  const vistas = new Set(), res = [];
  for (const k of ordenAreas || []) { const a = AREAS.find(x => x.key === k); if (a && !vistas.has(k)) { vistas.add(k); res.push(a); } }
  for (const a of AREAS) if (!vistas.has(a.key)) res.push(a);
  return res;
}
export function agruparMenu(tabs, ordenAreas){
  return areasEnOrden(ordenAreas).map(a => ({ key:a.key, label:a.label, tabs:(tabs || []).filter(t => areaDe(t.key).key === a.key) })).filter(a => a.tabs.length);
}
// Migas de pan del encabezado: "Personas › Contactos".
export function migasDe(clave, titulo){
  return `${areaDe(clave).label} › ${titulo}`;
}
