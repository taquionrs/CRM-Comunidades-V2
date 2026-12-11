// Áreas del menú (Opción A del rediseño): las pestañas se agrupan en 5 áreas que se abren y se cierran.
// Solo cambia cómo se ve el menú: las claves de las pestañas, los permisos por rol y el menú personal (ocultar y ordenar) siguen igual.
// Funciones puras, sin acceso al navegador.
export const AREAS = [
  { key:'inicio', label:'Inicio', tabs:['overview', 'resumen'] },
  { key:'personas', label:'Personas', tabs:['contactos', 'formularios', 'cruces', 'base_limpia'] },
  { key:'comunidades', label:'Comunidades', tabs:['control', 'mapa', 'encuentros'] },
  { key:'crecimiento', label:'Crecimiento', tabs:['atribucion', 'ingresos'] },
  { key:'datos', label:'Datos y ajustes', tabs:['crudo', 'dedup', 'integraciones', 'usuarios', 'configuracion'] },
];
// Área de una pestaña; una pestaña que no figura (una nueva) cae en la última, así nunca desaparece del menú.
export function areaDe(clave){
  const a = AREAS.find(x => x.tabs.includes(clave));
  return a || AREAS[AREAS.length - 1];
}
// Agrupa las pestañas que la persona ve (ya con su orden y sin las que apagó) en áreas; las áreas vacías no se muestran.
export function agruparMenu(tabs){
  return AREAS.map(a => ({ key:a.key, label:a.label, tabs:(tabs || []).filter(t => areaDe(t.key).key === a.key) })).filter(a => a.tabs.length);
}
// Migas de pan del encabezado: "Personas › Contactos".
export function migasDe(clave, titulo){
  return `${areaDe(clave).label} › ${titulo}`;
}
// Qué áreas están abiertas: las que la persona abrió, más siempre la de la pestaña actual.
export function areasAbiertas(abiertas, claveTab){
  const s = new Set(abiertas || []); s.add(areaDe(claveTab).key); return s;
}
