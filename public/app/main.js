// CRM de Comunidades V2 — arranque y toda la lógica de la app. Cargado como módulo nativo desde index.html.
// Por ahora es el contenido del <script> que vivía en index.html movido TAL CUAL (PR 0 de docs: Plan de modularizacion del CRM);
// de acá se irán separando módulos (util/, nucleo/, datos/, pestanas/). Las rutas se resuelven desde este archivo (public/app/).
import { createClient } from '../vendor/supabase-js.mjs';   // copia local (scripts/vendor-supabase.js): el CRM no depende de un servidor de terceros para abrir

const cfg = window.CRM_COMUNIDADES_V2_CONFIG || {};
const supabase = (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY)
  ? createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { db: { schema: 'crm_comunidades_v2' } })
  : null;

/* ---------- estado + navegación ---------- */
const TABS = [
  { key:'overview', label:'Overview' },
  { key:'control', label:'Control_Comunidades' },
  { key:'atribucion', label:'Atribucion' },
  { key:'base_limpia', label:'Base_Limpia' },
  { key:'dedup', label:'Data_Deduplicada' },
  { key:'crudo', label:'Data_Cruda' },
  { key:'formularios', label:'Respuestas_Formularios' },
  { key:'integraciones', label:'Integraciones' },
  { key:'encuentros', label:'Encuentros' },
];
const TAB_SUB = {
  overview:'Panel ejecutivo macro — KPIs globales y distribución por comunidad',
  control:'Métricas de performance por plataforma (Meta Ads · ManyChat · WhatsApp)',
  atribucion:'Atribución: qué anuncio trajo a cada persona — qué se atribuye hoy, cómo y qué falta',
  base_limpia:'Gestor de usuarios nominados — vista de cliente',
  dedup:'Log técnico de atribución — primer evento por teléfono',
  crudo:'Registro de eventos recibidos de ManyChat — con nombre, comunidad y detalle',
  formularios:'Lo que la gente completó en los formularios de la landing del cliente — igual que en Brújula',
  integraciones:'Por dónde entran las personas al CRM — qué está recibiendo datos, desde cuándo y qué falta conectar',
  encuentros:'Quién se anotó a cada encuentro de la comunidad — lista, exportación y recordatorio por WhatsApp',
  usuarios:'Quién entra al CRM y con qué rol — solo administradores',
  configuracion:'Elegí qué pestañas ver en el menú y en qué orden — es una preferencia de este navegador',
};
/* NOVEDADES:INICIO */
// Novedades del CRM: lo que se muestra al tocar la campanita del encabezado (como en Pulso). Lista escrita a mano, sin base de datos:
// cada PR que cambia algo que el equipo ve, o cada comunicación que haya que dar, agrega UNA entrada ARRIBA DE TODO. Ver docs/how-to/agregar-una-novedad.md.
// Reglas: más nueva primero; el id es único y estable (la campanita recuerda en el navegador cuál fue la última que se vio); texto en lenguaje simple,
// sin datos de clientes ni claves. `marketing: true` = solo la ve el rol Marketing (habla de plata o de funciones solo de Marketing).
// `ruta` = pestaña donde se ve el cambio. Tipos: nuevo, mejora, cambio, arreglo y aviso (una comunicación: fechas, pedidos, recordatorios).
const NOVEDAD_TIPO = { nuevo: 'Nuevo', mejora: 'Mejora', cambio: 'Cambio', arreglo: 'Arreglo', aviso: 'Aviso' };
const NOVEDAD_AREA = { general: 'Todo el CRM', overview: 'Overview', control: 'Control_Comunidades', atribucion: 'Atribución', datos: 'Datos', reportes: 'Reportes' };
const NOVEDADES = [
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
function novedadesVisibles(lista, esMkt){ return (lista || []).filter(n => esMkt || !n.marketing); }
function contarNovedadesSinVer(vistoId, lista){
  const i = (lista || []).findIndex(n => n.id === vistoId);
  return i < 0 ? (lista || []).length : i;
}
function novedadSinVer(id, vistoId, lista){
  const idx = (lista || []).findIndex(n => n.id === id), visto = (lista || []).findIndex(n => n.id === vistoId);
  return idx >= 0 && (visto < 0 || idx < visto);
}
function fechaNovedad(iso){
  const [a, m, d] = String(iso).split('-').map(Number);
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `${d} de ${meses[m - 1]}`;
}
/* NOVEDADES:FIN */

/* ROLES:INICIO */
// Qué ve cada rol (specs/2026-10-21-sso-cloudflare-y-roles.md). Quien decide es la base (db/031): esto solo evita mostrar
// pestañas, columnas y botones que para el rol General vendrían vacíos o fallarían.
const TABS_SOLO_MARKETING = ['base_limpia', 'dedup', 'crudo', 'formularios', 'integraciones', 'encuentros'];
const esMarketing = () => !!state.acceso && state.acceso.rol === 'marketing';
const esAdmin = () => !!state.acceso && state.acceso.admin === true;
function tabsVisibles(){
  return [...TABS.filter(t => esMarketing() || !TABS_SOLO_MARKETING.includes(t.key)),
          ...(esAdmin() ? [{ key:'usuarios', label:'Usuarios' }] : [])];
}
const ROL_LABEL = { marketing:'Marketing', general:'General' };
/* ROLES:FIN */
/* MENU-CONFIG:INICIO */
// Menú a gusto de cada persona: qué pestañas ver y en qué orden. Es una preferencia de ESTE navegador (localStorage), no del equipo.
// Lo que se oculta no se borra: la pestaña sigue existiendo (las novedades y los botones de otras pantallas pueden llevar a ella).
// "Configuración" no entra en la lista: siempre se ve, para no poder quedarte sin cómo volver a mostrar lo oculto.
const CLAVE_MENU_ORDEN = 'crm_v2_menu_orden';
const CLAVE_MENU_OCULTAS = 'crm_v2_menu_ocultas';
let menuMemoria = null;   // si el navegador no deja guardar, la preferencia vale hasta cerrar la pestaña
function leerListaGuardada(clave){
  try { const v = JSON.parse(localStorage.getItem(clave) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch (_) { return null; }
}
function leerMenuGuardado(){
  const orden = leerListaGuardada(CLAVE_MENU_ORDEN), ocultas = leerListaGuardada(CLAVE_MENU_OCULTAS);
  if (orden === null || ocultas === null) return menuMemoria ? { orden: [...menuMemoria.orden], ocultas: [...menuMemoria.ocultas] } : { orden: [], ocultas: [] };
  return { orden, ocultas };
}
function guardarMenuGuardado(m){
  menuMemoria = { orden: [...m.orden], ocultas: [...m.ocultas] };
  try { localStorage.setItem(CLAVE_MENU_ORDEN, JSON.stringify(m.orden)); localStorage.setItem(CLAVE_MENU_OCULTAS, JSON.stringify(m.ocultas)); return true; } catch (_) { return false; }
}
// Orden completo: primero lo que la persona ordenó y después, en su lugar de siempre, lo que no figura (una pestaña nueva, por ejemplo).
function ordenarClaves(claves, guardado){
  const vistos = new Set(), res = [];
  for (const k of guardado || []) if (claves.includes(k) && !vistos.has(k)) { vistos.add(k); res.push(k); }
  for (const k of claves) if (!vistos.has(k)) res.push(k);
  return res;
}
function moverClave(orden, clave, dir){
  const i = orden.indexOf(clave), j = dir === 'arriba' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= orden.length || (dir !== 'arriba' && dir !== 'abajo')) return orden;
  const r = [...orden]; [r[i], r[j]] = [r[j], r[i]]; return r;
}
// Estado completo del menú para las pestañas que la persona puede ver (según su rol): { orden, ocultas } sin claves que ya no existen.
function menuNormalizado(tabs, m){
  const claves = tabs.map(t => t.key);
  return { orden: ordenarClaves(claves, m && m.orden), ocultas: ((m && m.ocultas) || []).filter(k => claves.includes(k)) };
}
function tabsDelMenu(tabs, m){
  const n = menuNormalizado(tabs, m);
  return n.orden.filter(k => !n.ocultas.includes(k)).map(k => tabs.find(t => t.key === k));
}
function menuIgual(a, b){
  return JSON.stringify(a.orden) === JSON.stringify(b.orden) && JSON.stringify([...a.ocultas].sort()) === JSON.stringify([...b.ocultas].sort());
}
function renderMenuConfig(tabs, borrador, guardado, sub, opciones = {}){
  const b = menuNormalizado(tabs, borrador), g = menuNormalizado(tabs, guardado);
  const sucio = !menuIgual(b, g);
  const filas = b.orden.map((k, n) => {
    const t = tabs.find(x => x.key === k), visible = !b.ocultas.includes(k);
    return `<li class="${visible ? '' : 'oculta'}">
      <label class="sw"><input type="checkbox" role="switch" data-mc-vis="${esc(k)}" data-mc-foco="vis-${esc(k)}" aria-label="Mostrar ${esc(t.label)} en el menú" ${visible ? 'checked' : ''}><span class="sw-pista"></span></label>
      <div class="menu-cfg-txt"><b>${esc(t.label)}</b><div class="sub">${esc(sub[k] || '')}</div></div>
      <span class="menu-cfg-mover">
        <button class="btn btn-mini" type="button" data-mc-mover="${esc(k)}" data-dir="arriba" data-mc-foco="arriba-${esc(k)}" aria-label="Subir ${esc(t.label)}" title="Subir" ${n === 0 ? 'disabled' : ''}>↑</button>
        <button class="btn btn-mini" type="button" data-mc-mover="${esc(k)}" data-dir="abajo" data-mc-foco="abajo-${esc(k)}" aria-label="Bajar ${esc(t.label)}" title="Bajar" ${n === b.orden.length - 1 ? 'disabled' : ''}>↓</button>
      </span>
    </li>`;
  }).join('');
  const estado = opciones.mensaje ? `<span class="sub" style="margin:0; color:var(--ok, #5fd39a)" role="status">${esc(opciones.mensaje)}</span>`
    : sucio ? '<span class="sub" style="margin:0; color:var(--warn)" role="status">Tenés cambios sin guardar. Si salís de esta pantalla, se descartan.</span>'
    : '<span class="sub" style="margin:0" role="status">Todo guardado.</span>';
  return `<div class="card" style="max-width:760px">
    <h3>Menú</h3>
    <div class="sub">Prendé o apagá cada pestaña con el interruptor y usá ↑ ↓ para cambiar el orden. Nada se aplica hasta que toques <b>Guardar</b>; <b>Descartar</b> deshace lo que cambiaste. “Configuración” siempre queda visible. Lo que apagues no se borra: podés volver a prenderlo cuando quieras. Es una preferencia de este navegador: no cambia el menú de tus compañeros.</div>
    <ul class="menu-cfg">${filas}</ul>
    <div class="menu-cfg-barra">
      <button class="btn btn-on" type="button" id="mcGuardar" ${sucio ? '' : 'disabled'}>Guardar</button>
      <button class="btn" type="button" id="mcDescartar" ${sucio ? '' : 'disabled'}>Descartar</button>
      <button class="btn" type="button" id="mcTodo" data-mc-foco="mcTodo">Mostrar todo</button>
      <button class="btn" type="button" id="mcOrden" data-mc-foco="mcOrden">Volver al orden de siempre</button>
      ${estado}
    </div>
  </div>`;
}
/* MENU-CONFIG:FIN */
// Pestañas que van al menú de ESTA persona: las de su rol, en su orden y sin las que apagó.
const tabsEnMenu = () => tabsDelMenu(tabsVisibles(), leerMenuGuardado());
function wireMenuConfig(){
  const tabs = tabsVisibles();
  const borrador = () => state.menuBorrador || menuNormalizado(tabs, leerMenuGuardado());
  const redibujar = (foco, mensaje) => {
    document.getElementById('content').innerHTML = renderMenuConfig(tabs, borrador(), leerMenuGuardado(), TAB_SUB, { mensaje });
    wireMenuConfig();
    if (foco) { const el = document.querySelector(`[data-mc-foco="${foco}"]`); if (el && !el.disabled) el.focus(); }
  };
  const c = document.getElementById('content');
  c.querySelectorAll('[data-mc-vis]').forEach(inp => inp.onchange = () => {
    const b = menuNormalizado(tabs, borrador()), k = inp.dataset.mcVis;
    state.menuBorrador = { orden: b.orden, ocultas: inp.checked ? b.ocultas.filter(x => x !== k) : [...b.ocultas, k] };
    redibujar('vis-' + k);
  });
  c.querySelectorAll('[data-mc-mover]').forEach(btn => btn.onclick = () => {
    const b = menuNormalizado(tabs, borrador()), k = btn.dataset.mcMover, dir = btn.dataset.dir;
    const nuevo = moverClave(b.orden, k, dir), i = nuevo.indexOf(k);
    state.menuBorrador = { orden: nuevo, ocultas: b.ocultas };
    // si el botón que tocó quedó sin lugar (llegó al borde), el foco pasa al otro para seguir moviendo con el teclado
    redibujar((dir === 'arriba' && i === 0 ? 'abajo-' : dir === 'abajo' && i === nuevo.length - 1 ? 'arriba-' : dir + '-') + k);
  });
  document.getElementById('mcTodo').onclick = () => { const b = menuNormalizado(tabs, borrador()); state.menuBorrador = { orden: b.orden, ocultas: [] }; redibujar('mcTodo'); };
  document.getElementById('mcOrden').onclick = () => { const b = menuNormalizado(tabs, borrador()); state.menuBorrador = { orden: tabs.map(t => t.key), ocultas: b.ocultas }; redibujar('mcOrden'); };
  document.getElementById('mcDescartar').onclick = () => { state.menuBorrador = null; redibujar(null, 'Descartamos los cambios.'); };
  document.getElementById('mcGuardar').onclick = () => {
    const ok = guardarMenuGuardado(menuNormalizado(tabs, borrador()));
    state.menuBorrador = null; renderNav();
    redibujar(null, ok ? 'Listo, guardamos tu menú.' : 'Guardado solo hasta que cierres esta pestaña: este navegador no deja guardar preferencias.');
  };
}

/* MENU-LATERAL:INICIO */
// El menú lateral se puede ocultar para ganar ancho (útil en la matriz de Control_Comunidades). La preferencia queda en este
// navegador; si no hay almacenamiento disponible, vale solo para la sesión.
const CLAVE_MENU_OCULTO = 'crm_v2_menu_oculto';
function leerMenuOculto(){
  try { return localStorage.getItem(CLAVE_MENU_OCULTO) === '1'; } catch (_) { return false; }
}
function aplicarMenuOculto(oculto, guardar = true){
  document.getElementById('app').classList.toggle('menu-oculto', oculto);
  document.getElementById('btnMenuAbrir').hidden = !oculto;
  document.getElementById('btnMenuAbrir').setAttribute('aria-expanded', String(!oculto));
  document.getElementById('btnMenuCerrar').setAttribute('aria-expanded', String(!oculto));
  if (guardar) { try { localStorage.setItem(CLAVE_MENU_OCULTO, oculto ? '1' : '0'); } catch (_) { /* sin almacenamiento */ } }
  if (oculto) document.getElementById('btnMenuAbrir').focus(); else document.getElementById('btnMenuCerrar').focus();
}
function iniciarMenuLateral(){
  document.getElementById('btnMenuCerrar').onclick = () => aplicarMenuOculto(true);
  document.getElementById('btnMenuAbrir').onclick = () => aplicarMenuOculto(false);
  if (leerMenuOculto()) {
    document.getElementById('app').classList.add('menu-oculto');
    document.getElementById('btnMenuAbrir').hidden = false;
    document.getElementById('btnMenuAbrir').setAttribute('aria-expanded', 'false');
    document.getElementById('btnMenuCerrar').setAttribute('aria-expanded', 'false');
  }
}
/* MENU-LATERAL:FIN */
iniciarMenuLateral();

/* TOOLTIP-INFO:INICIO */
// Un solo globo flotante para todos los botones "i" y los estados vacíos de la tabla: así no lo recorta el scroll horizontal.
(function(){
  let tip = null;
  const cerrar = () => { if (tip) { tip.remove(); tip = null; } };
  const abrir = (el) => {
    const texto = el.dataset.info || el.dataset.ayuda; if (!texto) return;
    cerrar();
    tip = document.createElement('div'); tip.id = 'tipFlotante'; tip.setAttribute('role', 'tooltip'); tip.textContent = texto;
    document.body.appendChild(tip);
    const r = el.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = (r.bottom + 8) + 'px';
    if (tip.getBoundingClientRect().bottom > window.innerHeight - 8) tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
  };
  const esInfo = (e) => e.target && e.target.closest ? e.target.closest('.info-btn, .vacio[data-ayuda]') : null;
  document.addEventListener('mouseover', e => { const b = esInfo(e); if (b) abrir(b); });
  document.addEventListener('mouseout', e => { if (esInfo(e)) cerrar(); });
  document.addEventListener('focusin', e => { const b = esInfo(e); if (b) abrir(b); });
  document.addEventListener('focusout', cerrar);
  document.addEventListener('click', e => { const b = esInfo(e); if (b) abrir(b); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });
})();
/* TOOLTIP-INFO:FIN */

let state = { tab:'overview', entered:false, clienteId:null, clientes:[], columnasControl:null, columnasAbierto:false, canalControl:'todos' };

/* ---------- selector de cliente ---------- */
function leerClienteGuardado(){
  try { return localStorage.getItem('crm_v2_cliente'); } catch { return null; }
}
function guardarCliente(id){
  try { localStorage.setItem('crm_v2_cliente', id || ''); } catch { /* sin storage: no pasa nada */ }
}
function renderSelectorCliente(){
  const sel = document.getElementById('selCliente');
  sel.innerHTML = state.clientes.length
    ? state.clientes.map(c => `<option value="${c.id}" ${c.id===state.clienteId?'selected':''}>${esc(c.nombre)}</option>`).join('')
    : '<option value="">Sin clientes</option>';
  sel.disabled = state.clientes.length < 1;
  sel.onchange = () => {
    state.clienteId = sel.value || null;
    guardarCliente(state.clienteId);
    state.filtroComunidad = null;
    state.baseLimpiaFiltro = null;
    state.fechaDesde = null;
    state.fechaHasta = null;
    state.canalControl = 'todos';
    state.metaVivo = null;
    renderAll();
  };
}

function renderNav(){
  const nav = document.getElementById('nav');
  nav.innerHTML = tabsEnMenu().map(t => `<button class="nav-item ${state.tab===t.key?'active':''}" data-t="${t.key}">${t.label}</button>`).join('');
  const fijo = document.getElementById('navFijo');
  fijo.innerHTML = `<button class="nav-item ${state.tab==='configuracion'?'active':''}" data-t="configuracion">⚙ Configuración</button>`;
  [...nav.querySelectorAll('.nav-item'), ...fijo.querySelectorAll('.nav-item')].forEach(btn => btn.onclick = () => { state.tab = btn.dataset.t; renderAll(); });
}

function enterApp(){
  if (!state.entered) {
    state.entered = true;
    const primera = tabsEnMenu()[0];   // si la persona apagó Overview, abre en la primera pestaña que sí ve
    if (primera && !tabsEnMenu().some(t => t.key === state.tab)) state.tab = primera.key;
    renderAll();
  }
}

/* ---------- helpers ---------- */
const fmtMoney = v => v==null ? '—' : '$' + Number(v).toLocaleString('es-AR', { maximumFractionDigits:2 });
const fmtInt = v => v==null ? '—' : Number(v).toLocaleString('es-AR');
const fmtPct = v => v==null ? '—' : Math.round(v*10)/10 + '%';
const fmtFecha = v => v ? new Date(v).toLocaleString('es-AR') : '—';
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
/* Canal de la persona: el identificador es un teléfono (WhatsApp) o "ig:<id>" (Instagram), ver db/008 */
const esInstagram = id => String(id ?? '').startsWith('ig:');
const canalPill = id => esInstagram(id) ? '<span class="pill pill-ig">Instagram</span>' : '<span class="pill">WhatsApp</span>';
const idVisible = (id, payload) => {
  const user = payload && payload.contact && payload.contact.ig_username;
  return esInstagram(id) && user ? '@' + user : id;
};
/* Aviso de dónde viene el campo "Nombre": ⓘ en el encabezado (hover) + nota visible bajo el título */
const NOMBRE_ORIGEN = 'Nombre: user name de WhatsApp o Instagram de la persona (según el canal). Lo envía ManyChat tal cual lo tiene el perfil; puede ser un alias, un emoji o un punto, y no es un dato verificado.';
const thNombre = `<th>Nombre <span class="hint" title="${esc(NOMBRE_ORIGEN)}">ⓘ</span></th>`;
const notaNombre = `<div class="nota-campo">ⓘ ${esc(NOMBRE_ORIGEN)}</div>`;
const naCell = (nota) => `<span class="na" title="${esc(nota)}">— sin fuente</span>`;

function kpiGrid(items){
  return '<div class="kpi-grid">' + items.map(([v,l,,info]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}${info ? ` <button type="button" class="info-btn" data-info="${esc(info)}" aria-label="Qué significa: ${esc(l)}">i</button>` : ''}</div></div>`).join('') + '</div>';
}

/* FILTROS-DATOS:INICIO */
// Filtros de fecha y comunidad de Overview, Base_Limpia, Data_Deduplicada y Data_Cruda. Las fechas se toman en hora de Buenos Aires (UTC-3, sin horario de verano).
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
function limitesFecha(desde, hasta){
  const mas1 = (f) => { const [a, m, d] = f.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10); };
  return {
    gte: desde && FECHA_ISO.test(desde) ? `${desde}T00:00:00-03:00` : null,
    lt: hasta && FECHA_ISO.test(hasta) ? `${mas1(hasta)}T00:00:00-03:00` : null,   // hasta incluido: el límite es el día siguiente
  };
}
// Agrega a una consulta de supabase-js el período y la comunidad. colComunidad puede ser null si la tabla no la tiene.
function aplicarFiltrosDatos(q, f, colFecha, colComunidad){
  const l = limitesFecha(f && f.desde, f && f.hasta);
  if (l.gte) q = q.gte(colFecha, l.gte);
  if (l.lt) q = q.lt(colFecha, l.lt);
  if (f && f.comunidad && colComunidad) q = q.eq(colComunidad, f.comunidad);
  return q;
}
const hayFiltroDatos = (f) => !!(f && (f.desde || f.hasta || f.comunidad));
// Los totales de Overview a partir de las filas por comunidad (las mismas de Control_Comunidades, para el período elegido).
function kpisDesdeComunidades(cs){
  const l = Array.isArray(cs) ? cs : [];
  const suma = (campo) => l.reduce((s, c) => s + (Number(c[campo]) || 0), 0);
  const redondeo = (v) => (v == null ? null : Math.round(v * 100) / 100);
  const inv = l.some(c => c.inversion != null) ? suma('inversion') : null;    // null si el rol no ve la plata
  const conv = suma('conversaciones_meta'), mi = suma('miembros_iniciales'), mf = suma('miembros_finales');
  const medidas = l.filter(c => c.bajas_estimadas != null);
  const bajas = medidas.reduce((s, c) => s + (Number(c.bajas_estimadas) || 0), 0);
  const mfMedidas = medidas.reduce((s, c) => s + (Number(c.miembros_finales) || 0), 0);
  return {
    inversion_total: inv,
    conversaciones_totales: conv,
    cpl_global: inv != null && conv > 0 ? redondeo(inv / conv) : null,
    clics_unicos_totales: suma('clics_unicos'),
    miembros_efectivos_totales: mf,
    cpme_global: inv != null && mf - mi > 0 ? redondeo(inv / (mf - mi)) : null,
    tasa_fuga_global_pct: medidas.length && bajas + mfMedidas > 0 ? redondeo(bajas / (bajas + mfMedidas) * 100) : null,
  };
}
/* FILTROS-DATOS:FIN */

/* ---------- loaders ---------- */
async function loadKpisMacro(){
  const { data, error } = await supabase.from('kpis_macro').select('*').eq('cliente_id', state.clienteId).maybeSingle();
  if (error) throw error;
  return data;
}
// Las vistas devuelven comunidad_id; el panel identifica cada comunidad por `id` (selectores, filtros y el botón Guardar de Overview).
// Sin este alias esos controles recibían "undefined" y no filtraban ni guardaban.
const conIdComunidad = (filas) => (filas || []).map((r) => ({ ...r, id: r.id ?? r.comunidad_id }));
async function loadComunidadesPerformance(){
  const { data, error } = await supabase.from('comunidad_performance').select('*').eq('cliente_id', state.clienteId).order('nombre');
  if (error) throw error;
  return conIdComunidad(data);
}
// Matriz de Control_Comunidades filtrable por fechas (db/006). desde/hasta nulos = todo el histórico.
async function loadComunidadesRango(desde, hasta, canal){
  const { data, error } = await supabase.rpc('comunidad_performance_rango', {
    p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_canal: canal || 'todos',
  });
  if (error) throw error;
  return conIdComunidad(data);
}
/* GLOBAL-CLIENTE:INICIO */
// Lo que gastan y logran las campañas globales del cliente (db/034): no pertenecen a ninguna comunidad, así que van en una fila propia y en los totales.
// La fila lleva las mismas columnas que una comunidad; las de miembros y entradas quedan vacías. Sin datos no hay fila.
const NOMBRE_FILA_GLOBAL = 'Campañas globales (sin comunidad)';
function filaGlobalCliente(g){
  if (!g) return null;
  const n = (v) => Number(v) || 0;
  const inv = g.inversion == null ? null : n(g.inversion), conv = n(g.conversaciones_meta), imp = n(g.impresiones), clics = n(g.clics), leads = n(g.leads_meta);
  // Clics en el enlace (db/036): null = ningún día trae el dato todavía. CTR y costo usan las impresiones y la inversión de los días que sí lo traen.
  const enlace = g.clics_enlace == null ? null : n(g.clics_enlace), impEnlace = n(g.impresiones_enlace), invEnlace = g.inversion_enlace == null ? null : n(g.inversion_enlace);
  if (!(n(g.inversion) || conv || imp || clics || leads)) return null;
  const razon = (a, b) => (a != null && b > 0 ? Math.round(a / b * 100) / 100 : null);
  return {
    id: '__global__', comunidad_id: null, es_global: true, nombre: NOMBRE_FILA_GLOBAL,
    miembros_iniciales: 0, miembros_finales: 0, crecimiento_neto: 0, bajas_estimadas: null, tasa_fuga_pct: null,
    inversion: inv, conversaciones_meta: conv, impresiones: imp, clics, leads_meta: leads,
    clics_enlace: enlace, impresiones_enlace: impEnlace, inversion_enlace: invEnlace, dias_sin_clics_enlace: 0,
    ctr_enlace_pct: enlace != null && impEnlace > 0 ? Math.round(enlace / impEnlace * 10000) / 100 : null,
    cpc_enlace: enlace != null && invEnlace != null && enlace > 0 ? Math.round(invEnlace / enlace * 100) / 100 : null,
    ctr_anuncio_pct: imp > 0 ? Math.round(clics / imp * 10000) / 100 : null,
    clics_unicos: 0, triggers_entregados: 0, clics_me_sumo: 0,
    cpl: razon(inv, conv), costo_por_lead: razon(inv, leads), cpcu: null, cpmn: null, costo_por_clic_me_sumo: null,
  };
}
/* GLOBAL-CLIENTE:FIN */
async function loadGlobalCliente(desde, hasta){
  const { data, error } = await supabase.rpc('metricas_globales_cliente', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta });
  if (error) { console.warn('metricas_globales_cliente:', error.message); return null; }   // si falla, las comunidades se ven igual
  return filaGlobalCliente(Array.isArray(data) ? data[0] : data);
}
/* ENTRADAS-FLOW:INICIO */
// Entradas al flow con las personas que le escribieron al número y todavía no eligieron comunidad (db/035). La fila de la base trae
// clasificadas, sin_clasificar, total, tasa_clasificacion_pct y hay_registro. Sin ningún aviso registrado todavía (hay_registro = false) no
// hay nada que mostrar: "100 % clasificadas" sería engañoso si ManyChat aún no avisa a los que no eligen. Devuelve null en ese caso.
function entradasFlowDesdeFila(r){
  if (!r || !r.hay_registro) return null;
  const n = (v) => Number(v) || 0;
  const clasificadas = n(r.clasificadas), sinClasificar = n(r.sin_clasificar), total = n(r.total) || clasificadas + sinClasificar;
  return {
    clasificadas, sin_clasificar: sinClasificar, total,
    tasa_clasificacion_pct: total > 0 ? Math.round(clasificadas / total * 1000) / 10 : null,
    // Consultas generales (db/050): personas que escribieron sin elegir comunidad, registradas o no. Solo si la base ya las trae.
    ...(r.consultas_generales != null ? { consultas_generales: n(r.consultas_generales), consultas_registradas: n(r.consultas_registradas) } : {}),
  };
}
/* ENTRADAS-FLOW:FIN */
// Entradas totales al flow del período elegido. Si falla o la función todavía no existe (db/035), Overview se ve igual, sin esas tarjetas.
async function loadEntradasFlow(desde, hasta, canal){
  const { data, error } = await supabase.rpc('entradas_flow_cliente', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_canal: canal || 'todos' });
  if (error) { console.warn('entradas_flow_cliente:', error.message); return null; }
  return entradasFlowDesdeFila(Array.isArray(data) ? data[0] : data);
}
// Los avisos "sin clasificar" no tienen comunidad: con una comunidad elegida no se muestran. Solo Marketing los lee (llevan el teléfono).
async function loadSinClasificar(f){
  if ((f && f.comunidad) || !esMarketing()) return [];
  const q = supabase.from('ingreso_sin_clasificar').select('*').eq('cliente_id', state.clienteId);
  const { data, error } = await aplicarFiltrosDatos(q, f, 'recibido_en', null).order('recibido_en', { ascending:false }).limit(LIMITE_CRUDO);
  if (error) return [];   // si la tabla todavía no existe (db/035), Data_Cruda sigue igual
  return data || [];
}
// Desglose por campaña de lo que cuenta (db/029). Si falla, devuelve null: la tabla de arriba se muestra igual.
async function loadDesgloseCampanas(desde, hasta, comunidad){
  const { data, error } = await supabase.rpc('desglose_campanas', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_comunidad: comunidad });
  if (error) { console.warn('desglose_campanas:', error.message); return null; }
  return data || [];
}
// Rendimiento por anuncio (db/041): Meta por anuncio + entradas del CRM por código. Es plata: solo Marketing. Si falla, el resto de la página sigue igual.
async function loadRendimientoAnuncios(desde, hasta, comunidad){
  const { data, error } = await supabase.rpc('rendimiento_por_anuncio', { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta, p_comunidad: comunidad });
  if (error) { console.warn('rendimiento_por_anuncio:', error.message); return null; }
  return data || [];
}
// CRR: retención de miembros entre dos cargas de lista completa (db/043). Solo conteos: lo ve cualquier usuario del CRM. Si falla, el resto de la página sigue igual.
async function loadCrr(desde, hasta){
  // Con la inversión del período (db/046) para el costo por miembro neto; si esa función todavía no está aplicada, los conteos salen igual (db/043).
  const args = { p_cliente: state.clienteId, p_desde: desde, p_hasta: hasta };
  let r = await supabase.rpc('crr_por_carga_con_inversion', args);
  if (r.error) r = await supabase.rpc('crr_por_carga', args);
  if (r.error) { console.warn('crr_por_carga:', r.error.message); return null; }
  return r.data || [];
}
// Centro de acciones "Para completar" (db/045): lo que el CRM necesita que completes. Solo Marketing; si falla, el resto de la página sigue igual.
async function loadAcciones(){
  if (!esMarketing()) return null;
  const { data, error } = await supabase.rpc('acciones_pendientes', { p_cliente: state.clienteId });
  if (error) { console.warn('acciones_pendientes:', error.message); return null; }
  return data || [];
}
// Frescura de la lista de miembros (db/049): última carga de lista completa de cada comunidad. Si la función todavía no existe, el semáforo de frescura dice que falta aplicarla.
async function loadFrescura(){
  const { data, error } = await supabase.rpc('frescura_miembros', { p_cliente: state.clienteId });
  if (error) { console.warn('frescura_miembros:', error.message); return null; }
  return data || [];
}
async function loadComunidades(){
  const { data, error } = await supabase.from('comunidad').select('*').eq('cliente_id', state.clienteId).order('nombre');
  if (error) throw error;
  return (data || []).filter(c => !c.oculta);   // db/047: las comunidades ocultas (el canal oficial "(general)") no se muestran en ningún lado
}
async function crearComunidad(payload){
  const { error } = await supabase.from('comunidad').insert({ ...payload, cliente_id: state.clienteId });
  if (error) throw error;
}
async function actualizarComunidad(id, payload){
  const { error } = await supabase.from('comunidad').update(payload).eq('id', id);
  if (error) throw error;
}
async function loadMetaAdsMetrica(){
  const { data, error } = await supabase.from('meta_ads_metrica').select('*').eq('cliente_id', state.clienteId).order('fecha', { ascending:false });
  if (error) throw error;
  return data || [];
}
// Estas listas pueden tener más de 1000 filas y la API entrega hasta 1000 por pedido: se pide también el total real (count) para avisar cuando la lista está recortada.
async function loadBaseLimpia(f){
  const q = supabase.from('base_limpia').select('*', { count: 'exact' }).eq('cliente_id', state.clienteId);
  const { data, error, count } = await aplicarFiltrosDatos(q, f, 'fecha_primer_contacto', 'comunidad_atribuida_id').order('fecha_primer_contacto', { ascending:false });
  if (error) throw error;
  return { filas: data || [], total: count ?? (data || []).length };
}
async function loadEventoDeduplicado(f){
  const q = supabase.from('evento_deduplicado').select('*', { count: 'exact' }).eq('cliente_id', state.clienteId);
  const { data, error, count } = await aplicarFiltrosDatos(q, f, 'fecha_primer_contacto', 'comunidad_atribuida_id').order('fecha_primer_contacto', { ascending:false });
  if (error) throw error;
  return { filas: data || [], total: count ?? (data || []).length };
}
async function loadEventoCrudo(f){
  const q = supabase.from('evento_crudo').select('*').eq('cliente_id', state.clienteId);
  const { data, error } = await aplicarFiltrosDatos(q, f, 'recibido_en', 'comunidad_id').order('recibido_en', { ascending:false }).limit(LIMITE_CRUDO);
  if (error) throw error;
  return data || [];
}

// Los rechazados guardan el id de comunidad que mandó el flow (comunidad_recibida): con una comunidad elegida se filtra por ese valor.
async function loadIntentosRechazados(f){
  const q = supabase.from('webhook_intento').select('*').eq('cliente_id', state.clienteId);
  const { data, error } = await aplicarFiltrosDatos(q, f, 'creado_en', 'comunidad_recibida').order('creado_en', { ascending:false }).limit(LIMITE_CRUDO);
  if (error) return []; // si la tabla todavía no existe (db/007), Data_Cruda sigue mostrando los aceptados
  return data || [];
}

/* ---------- barras de filtros ---------- */
// Los datos de personas (Base_Limpia, Data_Deduplicada y Data_Cruda) comparten el mismo filtro de comunidad y fechas.
const filtroDatos = () => state.datosFiltro || (state.datosFiltro = { comunidad: '', desde: '', hasta: '' });
function renderFiltrosDatos(f, comunidades, nota = ''){
  const opc = '<option value="">Todas las comunidades</option>' + comunidades.map(c => `<option value="${c.id}" ${f.comunidad === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
  return `<div class="card"><h3>Filtros</h3>
    <div class="filters" style="margin:8px 0">
      <label>Comunidad<select id="fdCom">${opc}</select></label>
      <label>Desde<input type="date" id="fdDesde" value="${esc(f.desde)}"></label>
      <label>Hasta<input type="date" id="fdHasta" value="${esc(f.hasta)}"></label>
      <button class="btn ${hayFiltroDatos(f) ? '' : 'on'}" id="fdLimpiar" type="button">Todo el histórico</button>
    </div>
    <div class="sub" style="margin:0">Valen para Base_Limpia, Data_Deduplicada y Data_Cruda. Las fechas son de Argentina y el día "hasta" está incluido.${nota ? ' ' + nota : ''}</div>
  </div>`;
}
function wireFiltrosDatos(alCambiar){
  const f = filtroDatos();
  const set = (id, campo) => { const el = document.getElementById(id); if (el) el.onchange = () => { f[campo] = el.value || ''; if (alCambiar) alCambiar(); renderAll(); }; };
  set('fdCom', 'comunidad'); set('fdDesde', 'desde'); set('fdHasta', 'hasta');
  const limpiar = document.getElementById('fdLimpiar');
  if (limpiar) limpiar.onclick = () => { f.comunidad = ''; f.desde = ''; f.hasta = ''; if (alCambiar) alCambiar(); renderAll(); };
}
// Aviso cuando una lista tiene más filas que las que entrega la API por pedido.
const avisoRecorte = (mostradas, total) => total > mostradas
  ? `<div class="sub" style="color:var(--warn)">Se muestran ${fmtInt(mostradas)} de ${fmtInt(total)}: la lista está recortada. Acotá el período o la comunidad para ver el resto.</div>` : '';

// Período rápido (Ayer, últimos 7 días…) usado por Overview y Control_Comunidades.
function selAtajoHtml(desde, hasta){
  const hoy = hoyAR();
  const activo = ATAJOS_FECHAS.find(a => { const r = a.rango(hoy); return desde === r.desde && hasta === r.hasta; });
  const vacio = (desde || hasta) && !activo ? 'Personalizado' : 'Elegir…';
  return `<label>Período rápido<select id="selAtajo" aria-label="Período rápido"><option value="" ${activo ? '' : 'selected'}>${vacio}</option>` +
    ATAJOS_FECHAS.map(a => `<option value="${a.id}" ${activo && activo.id === a.id ? 'selected' : ''}>${a.etiqueta}</option>`).join('') + '</select></label>';
}
// Los controles de comunidad y período que comparten Overview y Control_Comunidades (mismos ids, nunca están los dos en pantalla).
function wireFiltrosPeriodo(){
  const sel = document.getElementById('selFiltroComunidad');
  if (sel) sel.onchange = () => { state.filtroComunidad = sel.value || null; renderAll({ soloFiltro: true }); };
  const desde = document.getElementById('inpFechaDesde');
  const hasta = document.getElementById('inpFechaHasta');
  if (desde) desde.onchange = () => { state.fechaDesde = desde.value || null; renderAll({ soloFiltro: true }); };
  if (hasta) hasta.onchange = () => { state.fechaHasta = hasta.value || null; renderAll({ soloFiltro: true }); };
  const selAtajo = document.getElementById('selAtajo');
  if (selAtajo) selAtajo.onchange = () => {
    const a = ATAJOS_FECHAS.find(x => x.id === selAtajo.value);
    if (!a) { renderAll({ soloFiltro: true }); return; }   // volvió a "Elegir…": se vuelve a mostrar el período que sigue vigente
    const r = a.rango(hoyAR());
    state.fechaDesde = r.desde; state.fechaHasta = r.hasta;
    renderAll({ soloFiltro: true });
  };
  const limpiar = document.getElementById('btnFechasLimpiar');
  if (limpiar) limpiar.onclick = () => { state.fechaDesde = null; state.fechaHasta = null; renderAll({ soloFiltro: true }); };
}
function renderFiltrosPeriodo(comunidades, filtroComunidad, desde, hasta){
  const opc = '<option value="">Todas las comunidades</option>' + comunidades.map(c => `<option value="${c.id}" ${filtroComunidad === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
  const sinFiltro = !desde && !hasta;
  return `<div class="filters">
      <label>Comunidad<select id="selFiltroComunidad">${opc}</select></label>
      <label>Desde<input type="date" id="inpFechaDesde" value="${esc(desde)}"></label>
      <label>Hasta<input type="date" id="inpFechaHasta" value="${esc(hasta)}"></label>
      ${selAtajoHtml(desde, hasta)}
      <button class="btn ${sinFiltro ? 'on' : ''}" id="btnFechasLimpiar" type="button" aria-pressed="${sinFiltro ? 'true' : 'false'}">Todo el histórico</button>
    </div>
    <div class="sub" style="margin:0 0 10px">El período y la comunidad valen también para Control_Comunidades. Las fechas son de Argentina.${(desde || hasta) && (!hasta || hasta >= hoyAR()) ? ' <span style="color:var(--warn)">El período incluye hoy: las entradas del CRM están al día, pero la inversión y las conversaciones de Meta llegan a la mañana siguiente.</span>' : ''}</div>`;
}

/* ================= TAB 1: Overview ================= */
/* AYUDAS-OVERVIEW:INICIO */
// Qué significa cada sigla y cada métrica de Overview. Se muestran con el botón "i". Pensado para personas que no vienen de marketing.
const AYUDAS_OVERVIEW = {
  inversion: 'Lo gastado en publicidad de Meta (Facebook e Instagram) en las campañas que cuentan, las que se definen en Control_Comunidades → Campañas.',
  conversaciones: 'Conversaciones iniciadas desde los anuncios de Meta: personas que tocaron el anuncio y escribieron por WhatsApp. Es el dato que informa Meta; no es lo mismo que entrar al flow.',
  cpmi: 'CPMI = costo por mensaje iniciado. Inversión ÷ conversaciones iniciadas en Meta: cuánto costó cada vez que alguien empezó una conversación.',
  entradas: 'Personas únicas que entraron al flow, contadas por su primer contacto, sumadas de todas las comunidades. Incluye pruebas del equipo y personas que llegan sin pasar por la pauta.',
  entradas_totales: 'Toda persona que entró al flow o le escribió al número: las que eligieron su comunidad (entradas únicas) más las que le escribieron y todavía no eligieron. Es el total de ingresantes de ManyChat.',
  consultas_generales: 'Consultas generales: personas distintas que le escribieron al número oficial sin elegir comunidad (por ejemplo "¡Hola! Quiero más información") en el período, estén o no registradas todavía. Son las consultas sin registrar más las que después eligieron una comunidad.',
  consultas_sin_registrar: 'Consultas generales sin registrar: escribieron al número oficial y todavía no eligieron comunidad, así que no figuran como entrada de ninguna comunidad. Si después eligen, pasan a registradas y este número baja.',
  consultas_registradas: 'Consultas generales registradas: escribieron primero una consulta general y después eligieron una comunidad. Ya están contadas como entradas de su comunidad (no se cuentan dos veces en el total).',
  sin_clasificar: 'Personas que le escribieron al número con otro texto (por ejemplo "¡Hola! Quiero más información") y todavía no eligieron comunidad. Si después eligen, pasan a las entradas por comunidad y este número baja.',
  tasa_clasificacion: 'Tasa de clasificación = entradas únicas ÷ entradas totales: de todas las personas que escribieron, cuántas llegaron a elegir su comunidad. Cuanto más alta, menos gente se pierde antes de entrar a un grupo.',
  miembros_efectivos: 'Personas que hoy están en los grupos: suma de los miembros finales (Mf) de todas las comunidades. Es una carga manual.',
  cpme: 'CPME = costo por miembro efectivo. Inversión ÷ (miembros finales − miembros iniciales): cuánto costó cada persona que sumó el grupo. Necesita Mi y Mf cargados.',
  fuga: 'Tasa de fuga = bajas ÷ (bajas + miembros finales): de todas las personas que estuvieron en el grupo, cuántas se fueron. Se calcula desde la segunda carga de la lista completa de cada comunidad, porque antes no hay con qué comparar.',
  mi: 'Miembros iniciales (Mi): cuántas personas había en el grupo al empezar. Hoy es una carga manual.',
  entradas_tabla: 'Personas nuevas que entraron al flow, contadas por su primer contacto. Es un tope: entrar al flow no es lo mismo que unirse al grupo.',
  bajas: 'Bajas (B): personas que quedaron como salidas al cargar la lista completa del grupo. Se puede calcular desde la segunda carga.',
  mf: 'Miembros efectivos finales (Mf): cuántas personas hay hoy en el grupo. Carga manual.',
  participacion: 'Qué parte del total de miembros finales tiene cada comunidad.',
};
/* AYUDAS-OVERVIEW:FIN */
const thAyuda = (texto, ayuda) => `<th>${texto} <button type="button" class="info-btn" data-info="${esc(ayuda)}" aria-label="Qué significa: ${esc(texto)}">i</button></th>`;
// filtros: { todas, comunidad, desde, hasta } — `comunidades` ya viene filtrada por período y comunidad; `todas` alimenta el selector y el formulario de Mi/Mf.
function renderOverview(kpis, comunidades, filtros = null, acciones = null){
  const k = kpis || {};
  const kpiCards = kpiGrid([
    [fmtMoney(k.inversion_total), 'Inversión total Meta', true, AYUDAS_OVERVIEW.inversion],
    [fmtInt(k.conversaciones_totales), 'Conversaciones totales (Meta)', false, AYUDAS_OVERVIEW.conversaciones],
    [fmtMoney(k.cpl_global), 'CPMI global', true, AYUDAS_OVERVIEW.cpmi],
    [fmtInt(k.clics_unicos_totales), 'Entradas únicas al flow (todas las comunidades)', false, AYUDAS_OVERVIEW.entradas],
    [fmtInt(k.miembros_efectivos_totales), 'Miembros efectivos totales', false, AYUDAS_OVERVIEW.miembros_efectivos],
    [fmtMoney(k.cpme_global), 'CPME global', true, AYUDAS_OVERVIEW.cpme],
    [fmtPct(k.tasa_fuga_global_pct), k.tasa_fuga_global_pct == null ? 'Tasa de fuga global (se calcula desde la segunda carga de la lista completa)' : 'Tasa de fuga global', false, AYUDAS_OVERVIEW.fuga],
  ].filter(([, , plata]) => esMarketing() || !plata));
  // Entradas con las que le escribieron al número y no eligieron comunidad (db/035). Solo cuando hay datos y sin comunidad elegida.
  const ef = k.entradas_flow;
  const entradasFlowCards = ef ? kpiGrid([
    [fmtInt(ef.total), 'Entradas totales al flow (con y sin comunidad)', false, AYUDAS_OVERVIEW.entradas_totales],
    ...(ef.consultas_generales != null ? [
      [fmtInt(ef.consultas_generales), 'Entradas totales al flow (sin comunidad): consultas generales', false, AYUDAS_OVERVIEW.consultas_generales],
      [fmtInt(ef.sin_clasificar), 'Entradas de consultas generales sin registrar', false, AYUDAS_OVERVIEW.consultas_sin_registrar],
      [fmtInt(ef.consultas_registradas), 'Entradas de consultas generales registradas', false, AYUDAS_OVERVIEW.consultas_registradas],
    ] : [
      [fmtInt(ef.sin_clasificar), 'Escribieron y no eligieron comunidad', false, AYUDAS_OVERVIEW.sin_clasificar],
    ]),
    [fmtPct(ef.tasa_clasificacion_pct), 'Tasa de clasificación', false, AYUDAS_OVERVIEW.tasa_clasificacion],
  ]) : '';

  const totalMf = comunidades.reduce((s,c) => s + (c.miembros_finales||0), 0);
  const rows = comunidades.length
    ? comunidades.map(c => {
        const pct = totalMf ? (c.miembros_finales/totalMf*100) : 0;
        return `<tr>
          <td>${esc(c.nombre)}</td>
          <td class="mono">${fmtInt(c.miembros_iniciales)}</td>
          <td class="mono">${fmtInt(c.clics_unicos)}</td>
          <td class="mono">${c.bajas_estimadas == null ? '<span class="na" title="Se calcula desde la segunda carga de la lista completa del grupo">No calculable</span>' : fmtInt(c.bajas_estimadas)}</td>
          <td class="mono">${fmtInt(c.miembros_finales)}</td>
          <td class="mono">${fmtPct(pct)}</td>
        </tr>`;
      }).join('') + `<tr class="totales">
          <td>Totales</td>
          <td class="mono">${fmtInt(comunidades.reduce((s,c)=>s+(c.miembros_iniciales||0),0))}</td>
          <td class="mono">${fmtInt(comunidades.reduce((s,c)=>s+(c.clics_unicos||0),0))}</td>
          <td class="mono">${comunidades.some(c => c.bajas_estimadas != null) ? fmtInt(comunidades.reduce((s,c)=>s+(c.bajas_estimadas||0),0)) : '<span class="na" title="Se calcula desde la segunda carga de la lista completa del grupo">No calculable</span>'}</td>
          <td class="mono">${fmtInt(totalMf)}</td>
          <td class="mono">100%</td>
        </tr>`
    : `<tr class="empty-row"><td colspan="6">Sin comunidades cargadas todavía — agregá una abajo.</td></tr>`;

  return renderAcciones(acciones) + (filtros ? renderFiltrosPeriodo(filtros.todas, filtros.comunidad, filtros.desde, filtros.hasta) : '') + kpiCards + entradasFlowCards +
    `<div class="card"><h3>Distribución de comunidad</h3><div class="sub">Miembros iniciales/finales son snapshots manuales; las entradas al flow se calculan solas (First-Contact Attribution) y las bajas salen de las cargas de la lista completa de cada grupo (desde la segunda carga).</div>
      <div class="tbl-wrap"><table><thead><tr><th>Comunidad / Barrio</th>${thAyuda('Miembros iniciales (Mi)', AYUDAS_OVERVIEW.mi)}${thAyuda('Entradas al flow (CRM)', AYUDAS_OVERVIEW.entradas_tabla)}${thAyuda('Bajas (B)', AYUDAS_OVERVIEW.bajas)}${thAyuda('Miembros efectivos finales (Mf)', AYUDAS_OVERVIEW.mf)}${thAyuda('% Participación', AYUDAS_OVERVIEW.participacion)}</tr></thead><tbody>${rows}</tbody></table></div>
    </div>` +
    (esMarketing() ? renderComunidadesForm(filtros ? filtros.todas : comunidades) : '');
}

function renderComunidadesForm(comunidades){
  const rows = comunidades.map(c => `<tr>
      <td>${esc(c.nombre)}</td>
      <td class="mono">${esc(c.adset_name || '—')}</td>
      <td><input type="number" class="mi-input" data-id="${c.id}" data-field="miembros_iniciales" value="${c.miembros_iniciales}" style="width:80px; background:var(--panel-sunken); border:1px solid var(--border-strong); color:#fff; padding:5px 7px; border-radius:var(--r-in)"></td>
      <td><input type="number" class="mi-input" data-id="${c.id}" data-field="miembros_finales" value="${c.miembros_finales}" style="width:80px; background:var(--panel-sunken); border:1px solid var(--border-strong); color:#fff; padding:5px 7px; border-radius:var(--r-in)"></td>
      <td><button class="btn btn-guardar-comunidad" data-id="${c.id}" style="padding:5px 10px; font-size:11px">Guardar</button></td>
    </tr>`).join('');

  return `<div class="card" id="comunidadesFormWrap"><div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px"><h3>Comunidades</h3><button class="btn" id="btnCargarMiembros" type="button" title="Subir la lista de números de un grupo de WhatsApp">Cargar miembros</button></div><div class="sub">Alta de comunidad + carga manual de miembros iniciales/finales (Mi/Mf) y el adset_name para el mapeo de Windsor.ai.</div>
    <div class="tbl-wrap" style="margin-bottom:14px"><table><thead><tr><th>Nombre</th><th>adset_name</th><th>Mi</th><th>Mf</th><th></th></tr></thead><tbody>${rows || '<tr class="empty-row"><td colspan="5">Ninguna todavía</td></tr>'}</tbody></table></div>
    <form id="formNuevaComunidad" class="form-row">
      <label>Nombre<input type="text" name="nombre" required placeholder="San Luis"></label>
      <label>adset_name<input type="text" name="adset_name" placeholder="AdSet — San Luis"></label>
      <label>Miembros iniciales<input type="number" name="miembros_iniciales" value="0" style="width:110px"></label>
      <label>Miembros finales<input type="number" name="miembros_finales" value="0" style="width:110px"></label>
      <button type="submit" class="btn" style="background:var(--accent); border-color:var(--accent); color:#fff">+ Agregar comunidad</button>
    </form>
    <div id="comunidadResultado" style="margin-top:10px; font-size:12px"></div>
  </div>`;
}

function wireComunidadesForm(){
  const wrap = document.getElementById('comunidadesFormWrap');
  if (!wrap) return;
  const resultado = document.getElementById('comunidadResultado');

  wrap.querySelectorAll('.btn-guardar-comunidad').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.id;
      const fila = btn.closest('tr');
      const payload = {};
      fila.querySelectorAll('.mi-input').forEach(inp => { payload[inp.dataset.field] = Number(inp.value); });
      btn.disabled = true; btn.textContent = 'Guardando…';
      try { await actualizarComunidad(id, payload); await refrescarOverview(); }
      catch (err) { resultado.innerHTML = `<span style="color:var(--danger)">Error: ${esc(err.message)}</span>`; }
    };
  });

  const btnCargar = document.getElementById('btnCargarMiembros');
  if (btnCargar) btnCargar.onclick = abrirCargaMiembros;

  const form = document.getElementById('formNuevaComunidad');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    try {
      await crearComunidad({
        nombre: fd.get('nombre'),
        adset_name: fd.get('adset_name') || null,
        miembros_iniciales: Number(fd.get('miembros_iniciales')) || 0,
        miembros_finales: Number(fd.get('miembros_finales')) || 0,
      });
      form.reset();
      await refrescarOverview();
    } catch (err) {
      resultado.innerHTML = `<span style="color:var(--danger)">Error: ${esc(err.message)}</span>`;
    }
  };
}

async function refrescarOverview(){
  const [kpis, comunidades] = await Promise.all([loadKpisMacro(), loadComunidadesPerformance()]);
  document.getElementById('content').innerHTML = renderOverview(kpis, comunidades);
  wireComunidadesForm();
}

/* ================= TAB 2: Control_Comunidades ================= */
// Columnas de la matriz. Cada una dice cómo se pinta en una fila de comunidad y en la fila "Total del cliente".
// El usuario puede ocultarlas y reordenarlas (como "Columnas" en el Administrador de anuncios de Meta): la
// preferencia se guarda en este navegador (localStorage), sin tocar la base. "Comunidad" siempre va primera.
/* TABLA-METRICAS:INICIO */
// Presentación de la tabla "Métricas por comunidad". Funciones puras (se prueban en tests/panel-tabla.test.mjs).
const ICONO = (trazos) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trazos}</svg>`;
const GRUPOS_TABLA = {
  'Estado':               { k: 'estado',      color: '#9AA3B5', icono: ICONO('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>') },
  'Alcanzar':             { k: 'alcanzar',    color: '#6E9BFF', icono: ICONO('<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>') },
  'Intención':            { k: 'intencion',   color: '#4DC3E8', icono: ICONO('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>') },
  'Control del tracking': { k: 'tracking',    color: '#4FD39A', icono: ICONO('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.2a5 5 0 0 1 4.5 4.8"/>') },
  'Activación':           { k: 'activacion',  color: '#FFB35C', icono: ICONO('<path d="M5 3l14 7-6 2-2 6z"/>') },
  'Ingreso':              { k: 'ingreso',     color: '#B79CFF', icono: ICONO('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>') },
  'Permanencia':          { k: 'permanencia', color: '#F58FB8', icono: ICONO('<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>') },
};
const esNumero = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
// Dinero con siempre dos decimales y separadores argentinos: $5.401,40 · $7.844.266,43
const fmtMonedaTabla = (v) => '$' + Number(v).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtPctTabla = (v) => Number(v).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
const fmtEnteroTabla = (v) => Number(v).toLocaleString('es-AR', { maximumFractionDigits: 0 });

// Estados de una celda sin valor: cada uno dice POR QUÉ no hay número.
const ESTADOS_VACIO = {
  sin_dato:   { texto: 'Sin dato',      ayuda: 'No hay base para calcularlo en este período (por ejemplo, no hubo conversaciones).' },
  sin_fuente: { texto: 'Sin fuente',    ayuda: 'Este dato todavía no llega al CRM: la integración aún no lo envía.' },
  no_canal:   { texto: 'No se divide', ayuda: 'Este dato no se puede separar por canal: viene de Meta, del conteo del grupo de WhatsApp o usa la inversión de Meta. Se muestra el total.' },
  no_calc:    { texto: 'No calculable', ayuda: 'Las bajas se calculan desde la segunda carga de la lista completa del grupo (Overview → Cargar miembros → "La lista completa del grupo").' },
  no_disp:    { texto: 'No disponible', ayuda: 'Depende de los miembros iniciales y finales (MI y MF), que todavía no están cargados.' },
  sin_comunidad: { texto: 'Sin comunidad', ayuda: 'Quienes escriben sin elegir comunidad no pertenecen a ninguna: se cuentan en el total del cliente.' },
};
const vacio = (clave, ayuda) => `<span class="vacio" tabindex="0" data-ayuda="${esc(ayuda || ESTADOS_VACIO[clave].ayuda)}">${ESTADOS_VACIO[clave].texto}</span>`;
const vMoneda = (v) => esNumero(v) ? `<span class="moneda">${fmtMonedaTabla(v)}</span>` : vacio('sin_dato');
const vPct    = (v) => esNumero(v) ? `<span class="pct">${fmtPctTabla(v)}</span>` : vacio('sin_dato');
const vEntero = (v) => esNumero(v) ? `<span class="entero">${fmtEnteroTabla(v)}</span>` : vacio('sin_dato');
// MI y MF sin cargar (ambos en 0): todo lo que depende de ellos no se puede calcular.
const sinMembresia = (mi, mf) => Number(mi) === 0 && Number(mf) === 0;

// Tramos consecutivos de un mismo grupo, para el encabezado de grupos. Respeta el orden elegido por la persona:
// si dos columnas de un grupo quedan separadas, el grupo aparece dos veces.
function tramosDeGrupos(columnas){
  const tramos = [];
  for (const col of columnas) {
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.grupo === col.grupo) ultimo.n++;
    else tramos.push({ grupo: col.grupo, n: 1 });
  }
  return tramos;
}
// Para cada columna: ¿es la primera de su tramo? (se usa para dibujar la separación entre grupos)
const iniciosDeTramo = (columnas) => columnas.map((col, i) => i === 0 || columnas[i - 1].grupo !== col.grupo);
/* TABLA-METRICAS:FIN */

// De dónde sale cada métrica (el detalle que antes daba el encabezado de grupo). Se muestra chico arriba del nombre de cada columna.
const FUENTES_TABLA = {
  'Meta Ads':         { color: '#6E9BFF', detalle: 'Meta Ads, vía Windsor (un día de retraso)' },
  'ManyChat':         { color: '#FFB35C', detalle: 'ManyChat, por los avisos del flow al CRM' },
  'CRM':              { color: '#4FD39A', detalle: 'CRM: contactos que entran al flow (primer contacto)' },
  'Meta Ads + CRM':   { color: '#8FD3C4', detalle: 'Cruce de Meta Ads con las entradas del CRM' },
  'WhatsApp & Salud': { color: '#B79CFF', detalle: 'Listas de miembros del grupo de WhatsApp (carga manual)' },
  'Financiera':       { color: '#F58FB8', detalle: 'Calculada: inversión de Meta ÷ resultado, o bajas ÷ miembros' },
};
const NA_TRIGGER = 'Todavía no llegó ningún aviso de inicio de flow en este período. Puede ser que nadie haya entrado al flow o que falte el paso "Solicitud externa" al empezar el flow en ManyChat (ver SOP-001). Para saberlo, entrá vos al flow y mirá si el contador sube.';
const NA_CLIC = 'Todavía no llegó ningún aviso de clic en este período. Puede ser que nadie haya tocado "Me sumo" o que falte la acción de salida del botón en el flow de ManyChat. Para saberlo, tocá el botón vos y mirá si el contador sube.';
const NO_MIEMBROS = 'Faltan los miembros iniciales y finales (MI y MF). Se cargan en la sección Overview, tabla "Comunidades".';
const NA_ENLACE = 'Todavía no llegaron los clics en el enlace para este período. Hay que agregar el campo "actions_link_click" a la tarea de Windsor y volver a traer esos días (guía: docs/how-to/agregar-clics-en-el-enlace-a-windsor.md).';
const NA_ENLACE_PARCIAL = 'Esta cuenta mezclaría días que ya traen los clics en el enlace con días que todavía no. Se calcula cuando todos los días del período lo traen.';
const NA_GLOBAL = 'Las campañas globales no pertenecen a una comunidad: sus entradas se reparten entre las comunidades, así que no se pueden comparar con las conversaciones de esta fila.';
const NA_SIN_CLASIFICAR = 'Todavía no llegó ningún aviso de "sin clasificar" en este período. Mientras ManyChat no avise de quienes escriben sin elegir comunidad, no se puede medir (ver Overview).';
// Las columnas van en el orden del recorrido de la persona: Alcanzar → Intención → Control del tracking → Activación → Ingreso → Permanencia.
// Una etapa de "Valor" (K-Factor, prescriptores) queda para más adelante.
const COLUMNAS_CONTROL = [
  // ---- 0. Estado: el semáforo general de cada comunidad (el peor de sus indicadores con color)
  { id:'estado', grupo:'Estado', fuente:'CRM', etiqueta:'Estado',
    info:'El peor de los semáforos de la comunidad: cobertura del tracking (entradas al flow ÷ conversaciones de Meta) y frescura de la lista de miembros (días desde la última carga de lista completa). Pasá el mouse para ver el detalle. Gris = todavía no hay datos suficientes. El CRR y el triaje no tienen color: sus umbrales se fijan después de 3 o 4 semanas de fotos semanales.',
    celda:(c)=>celdaEstado(c), total:(t)=>celdaEstadoTotal(t) },
  // ---- 1. Alcanzar: la pauta llega y se hace clic
  { id:'inversion', grupo:'Alcanzar', fuente:'Meta Ads', etiqueta:'Inversión', plata:true,
    info:'Gasto de Meta Ads asignado a la comunidad en el período. Viene de Windsor y se actualiza una vez al día, con un día de retraso. Se asigna por el nombre de la campaña y del conjunto de anuncios.',
    celda:(c)=>vMoneda(c.inversion), total:(t)=>vMoneda(t.inv) },
  { id:'clics_enlace', grupo:'Alcanzar', fuente:'Meta Ads', etiqueta:'Clics en el enlace',
    info:'Clics en el enlace del anuncio, como los informa Ads Manager: el toque que lleva a WhatsApp o al destino del anuncio (no suma reacciones ni otros toques). Viene de Windsor (campo actions_link_click) con un día de retraso. Los días anteriores a agregar el campo figuran "Sin fuente" hasta que se vuelvan a traer.',
    celda:(c)=>c.clics_enlace == null ? vacio('sin_fuente', NA_ENLACE) : vEntero(c.clics_enlace),
    total:(t)=>t.clicsEnlace == null ? vacio('sin_fuente', NA_ENLACE) : vEntero(t.clicsEnlace) },
  { id:'ctr_enlace', grupo:'Alcanzar', fuente:'Meta Ads', etiqueta:'CTR del enlace',
    info:'Clics en el enlace ÷ Impresiones: de cada 100 veces que se mostró el anuncio, cuántas se hizo clic en el enlace. Es el "CTR (porcentaje de clics en el enlace)" de Ads Manager. Se calcula solo con los días que ya traen los clics en el enlace.',
    celda:(c)=>c.clics_enlace == null ? vacio('sin_fuente', NA_ENLACE) : vPct(c.ctr_enlace_pct),
    total:(t)=>t.clicsEnlace == null ? vacio('sin_fuente', NA_ENLACE) : vPct(t.razon(t.clicsEnlace, t.impEnlace, 100)) },
  { id:'cpc_enlace', grupo:'Alcanzar', fuente:'Meta Ads', etiqueta:'Costo por clic en el enlace', plata:true,
    info:'Inversión ÷ Clics en el enlace (Ads Manager lo llama "CPC (costo por clic en el enlace)"). Se calcula solo con los días que ya traen los clics en el enlace.',
    celda:(c)=>c.clics_enlace == null ? vacio('sin_fuente', NA_ENLACE) : vMoneda(c.cpc_enlace),
    total:(t)=>t.clicsEnlace == null ? vacio('sin_fuente', NA_ENLACE) : vMoneda(t.razon(t.invEnlace, t.clicsEnlace)) },

  // ---- 2. Intención: la persona abre el chat
  { id:'conversaciones', grupo:'Intención', fuente:'Meta Ads', etiqueta:'Conversaciones',
    info:'Conversaciones de mensajería iniciadas desde los anuncios, con la ventana de atribución de 7 días de Meta. No es lo mismo que las entradas al flow.',
    celda:(c)=>vEntero(c.conversaciones_meta), total:(t)=>vEntero(t.conv) },
  { id:'cpl', grupo:'Intención', fuente:'Meta Ads', etiqueta:'CPMI', plata:true,
    info:'Costo por mensaje iniciado (antes "CPL"): Inversión ÷ Conversaciones iniciadas en Meta. Sin dato si no hubo conversaciones en el período.',
    celda:(c)=>vMoneda(c.cpl), total:(t)=>vMoneda(t.razon(t.inv, t.conv)) },
  { id:'clic_conv', grupo:'Intención', fuente:'Meta Ads', etiqueta:'Clic → conversación',
    info:'Conversaciones iniciadas ÷ Clics en el enlace: de cada 100 clics, cuántos terminan abriendo un chat. Un número bajo indica clics sin intención real (por ejemplo, ubicaciones o públicos que hacen clic sin querer). Solo se calcula cuando todos los días del período traen los clics en el enlace.',
    celda:(c)=>c.clics_enlace == null ? vacio('sin_fuente', NA_ENLACE) : (c.dias_sin_clics_enlace > 0 ? vacio('sin_dato', NA_ENLACE_PARCIAL) : vPct(c.clics_enlace > 0 ? c.conversaciones_meta / c.clics_enlace * 100 : null)),
    total:(t)=>t.clicsEnlace == null ? vacio('sin_fuente', NA_ENLACE) : (t.diasSinEnlace > 0 ? vacio('sin_dato', NA_ENLACE_PARCIAL) : vPct(t.razon(t.conv, t.clicsEnlace, 100))) },
  { id:'leads', grupo:'Intención', fuente:'Meta Ads', etiqueta:'Clientes potenciales (Meta)',
    info:'Clientes potenciales que Meta informa para la campaña. Es otra métrica distinta de las conversaciones y no todas las campañas la informan.',
    celda:(c)=>vEntero(c.leads_meta), total:(t)=>vEntero(t.leads) },
  { id:'costo_lead', grupo:'Intención', fuente:'Meta Ads', etiqueta:'Costo por cliente potencial', plata:true,
    info:'Inversión ÷ Clientes potenciales de Meta. Sin dato si no hubo clientes potenciales.',
    celda:(c)=>vMoneda(c.costo_por_lead), total:(t)=>vMoneda(t.razon(t.inv, t.leads)) },

  // ---- 3. Control del tracking: cuánto de lo que Meta cuenta llega a verse en el CRM
  { id:'entradas', porCanal:true, grupo:'Control del tracking', fuente:'CRM', etiqueta:'Entradas al flow',
    info:'Personas nuevas que entraron al flow en el período, contadas por su primer contacto. Es el KPI principal de entrada. Incluye pruebas del equipo y personas que llegan sin pasar por la pauta: no distingue el origen.',
    celda:(c)=>vEntero(c.clics_unicos), total:(t)=>vEntero(t.ent) },
  { id:'desfasaje', grupo:'Control del tracking', fuente:'Meta Ads + CRM', etiqueta:'Desfasaje conversaciones → flow',
    info:'(Conversaciones − Entradas al flow) ÷ Conversaciones: de cada 100 conversaciones que Meta cuenta, cuántas NO figuran como entrada al flow. 0 % = el CRM ve todo lo que Meta cuenta; cuanto más alto, más personas escriben y el CRM no las ve. Puede dar negativo cuando hay más entradas que conversaciones (entran personas que no vinieron de la pauta, o Meta atribuye con ventana de 7 días). Mide la cobertura del tracking: no es la tasa de triaje. El total no incluye las campañas globales.',
    celda:(c)=>c.es_global ? vacio('sin_dato', NA_GLOBAL) : vPct(c.conversaciones_meta > 0 ? (c.conversaciones_meta - c.clics_unicos) / c.conversaciones_meta * 100 : null),
    total:(t)=>vPct(t.razon(t.convCom - t.ent, t.convCom, 100)) },
  { id:'chats_sin_registrar', grupo:'Control del tracking', fuente:'Meta Ads + CRM', etiqueta:'Chats sin registrar',
    info:'Conversaciones de Meta − Entradas al flow, en cantidad de personas. Es el mismo desfasaje pero en números absolutos, para no leer mal un porcentaje con pocos casos. Negativo = hay más entradas que conversaciones. El total no incluye las campañas globales.',
    celda:(c)=>c.es_global ? vacio('sin_dato', NA_GLOBAL) : vEntero(c.conversaciones_meta - c.clics_unicos),
    total:(t)=>vEntero(t.convCom - t.ent) },
  { id:'sin_clasificar', porCanal:true, grupo:'Control del tracking', fuente:'ManyChat', etiqueta:'Sin clasificar',
    info:'Personas que le escribieron al número con otro texto (por ejemplo "¡Hola! Quiero más información") y todavía no eligieron comunidad. No pertenecen a ninguna comunidad: se cuentan en el total del cliente. Si después eligen, pasan a las entradas de su comunidad y este número baja.',
    celda:(c)=>vacio('sin_comunidad'), total:(t)=>t.sinClas == null ? vacio('sin_fuente', NA_SIN_CLASIFICAR) : vEntero(t.sinClas) },
  { id:'costo_entrada', grupo:'Control del tracking', fuente:'Financiera', etiqueta:'Costo por entrada al flow', plata:true,
    info:'Inversión ÷ Entradas al flow. La inversión es la de Meta; las entradas incluyen a quienes llegan sin pasar por la pauta.',
    celda:(c)=>vMoneda(c.cpcu), total:(t)=>vMoneda(t.razon(t.inv, t.ent)) },
  { id:'cobertura', grupo:'Control del tracking', fuente:'Meta Ads + CRM', etiqueta:'Cobertura del tracking',
    info:'Entradas al flow ÷ Conversaciones de Meta, con semáforo: verde más de 60 %, amarillo de 35 a 60 %, rojo menos de 35 %, "revisar" si pasa de 100 % (hay más entradas que chats) y gris con menos de 20 chats. Es 100 % − desfasaje. Umbrales de arranque, en revisión con la PO. Meta atribuye con ventana de 7 días y el CRM cuenta el primer contacto: es un indicador.',
    celda:(c)=>c.es_global ? vacio('sin_dato', NA_GLOBAL) : celdaCobertura(c.conversaciones_meta, c.clics_unicos), total:(t)=>celdaCobertura(t.convCom, t.ent) },

  // ---- 4. Activación: la persona recibe el flow y toca "Me sumo"
  { id:'trigger', porCanal:true, grupo:'Activación', fuente:'ManyChat', etiqueta:'Trigger entregados',
    info:'Personas distintas que recibieron el primer mensaje del flow. Lo informa ManyChat con un aviso al empezar el flow.',
    celda:(c)=>c.triggers_entregados > 0 ? vEntero(c.triggers_entregados) : vacio('sin_fuente', NA_TRIGGER), total:(t)=>t.trig > 0 ? vEntero(t.trig) : vacio('sin_fuente', NA_TRIGGER) },
  { id:'clics_me_sumo', porCanal:true, grupo:'Activación', fuente:'ManyChat', etiqueta:'Clics en "Me sumo"',
    info:'Personas distintas que tocaron el botón "Me sumo". Se registra desde la salida propia del botón en ManyChat, desde el 09/10.',
    celda:(c)=>c.clics_me_sumo > 0 ? vEntero(c.clics_me_sumo) : vacio('sin_fuente', NA_CLIC), total:(t)=>t.clicsms > 0 ? vEntero(t.clicsms) : vacio('sin_fuente', NA_CLIC) },
  { id:'ctr_boton', porCanal:true, grupo:'Activación', fuente:'ManyChat', etiqueta:'CTR del botón "Me sumo"',
    info:'Clics en "Me sumo" ÷ Trigger entregados: de cada 100 personas que recibieron el primer mensaje del flow, cuántas tocaron el botón. Los clics se registran desde el 09/10: si el período empieza antes, el valor sale más bajo que el real.',
    celda:(c)=>!(c.triggers_entregados > 0) ? vacio('sin_fuente', NA_TRIGGER) : !(c.clics_me_sumo > 0) ? vacio('sin_fuente', NA_CLIC) : vPct(c.clics_me_sumo / c.triggers_entregados * 100),
    total:(t)=>!(t.trig > 0) ? vacio('sin_fuente', NA_TRIGGER) : !(t.clicsms > 0) ? vacio('sin_fuente', NA_CLIC) : vPct(t.razon(t.clicsms, t.trig, 100)) },
  { id:'tasa_me_sumo', porCanal:true, grupo:'Activación', fuente:'CRM', etiqueta:'Clic en "Me sumo" / entradas',
    info:'Clics en "Me sumo" ÷ Entradas al flow: de cada 100 personas que entran, cuántas tocan el botón.',
    celda:(c)=>c.clics_me_sumo > 0 ? vPct(c.clics_unicos > 0 ? c.clics_me_sumo / c.clics_unicos * 100 : null) : vacio('sin_fuente', NA_CLIC), total:(t)=>t.clicsms > 0 ? vPct(t.razon(t.clicsms, t.ent, 100)) : vacio('sin_fuente', NA_CLIC) },
  { id:'costo_clic', grupo:'Activación', fuente:'Financiera', etiqueta:'Costo por clic en "Me sumo"', plata:true,
    info:'Inversión ÷ Clics en "Me sumo".',
    celda:(c)=>c.clics_me_sumo > 0 ? vMoneda(c.costo_por_clic_me_sumo) : vacio('sin_fuente', NA_CLIC), total:(t)=>t.clicsms > 0 ? vMoneda(t.razon(t.inv, t.clicsms)) : vacio('sin_fuente', NA_CLIC) },

  // ---- 5. Ingreso: la persona entra al grupo
  { id:'mi', grupo:'Ingreso', fuente:'WhatsApp & Salud', etiqueta:'Miembros iniciales (MI)',
    info:'Miembros del grupo al empezar. Hoy es una carga manual en la sección Overview.',
    celda:(c)=>sinMembresia(c.miembros_iniciales, c.miembros_finales) ? vacio('no_disp', NO_MIEMBROS) : vEntero(c.miembros_iniciales), total:(t)=>sinMembresia(t.mi, t.mf) ? vacio('no_disp', NO_MIEMBROS) : vEntero(t.mi) },
  { id:'mf', grupo:'Ingreso', fuente:'WhatsApp & Salud', etiqueta:'Miembros finales (MF)',
    info:'Miembros del grupo hoy. Carga manual en la sección Overview: sin MI y MF no se pueden calcular las métricas de crecimiento, bajas y fuga.',
    celda:(c)=>sinMembresia(c.miembros_iniciales, c.miembros_finales) ? vacio('no_disp', NO_MIEMBROS) : vEntero(c.miembros_finales), total:(t)=>sinMembresia(t.mi, t.mf) ? vacio('no_disp', NO_MIEMBROS) : vEntero(t.mf) },
  { id:'crecimiento', grupo:'Ingreso', fuente:'WhatsApp & Salud', etiqueta:'Crecimiento neto',
    info:'MF − MI: cuánto creció el grupo. Requiere MI y MF cargados.',
    celda:(c)=>sinMembresia(c.miembros_iniciales, c.miembros_finales) ? vacio('no_disp', NO_MIEMBROS) : vEntero(c.crecimiento_neto), total:(t)=>sinMembresia(t.mi, t.mf) ? vacio('no_disp', NO_MIEMBROS) : vEntero(t.mf - t.mi) },
  { id:'cpmn', grupo:'Ingreso', fuente:'Financiera', etiqueta:'Costo por miembro neto', plata:true,
    info:'Inversión de Meta del período entre cargas ÷ (miembros al final − miembros al inicio): cuánto costó cada miembro que sumó el grupo entre las dos últimas cargas de lista completa (las mismas del CRR; ver "Período entre cargas"). La inversión es la de ese período exacto, no la de las fechas elegidas. Sin crecimiento neto (el grupo no sumó miembros) no se calcula.',
    celda:(c)=>costoMiembroNeto(c._crr), total:(t)=>costoMiembroNeto(t.crrTotal) },
  { id:'cpm_nuevo', grupo:'Ingreso', fuente:'Financiera', etiqueta:'Costo por miembro nuevo', plata:true,
    info:'Inversión de Meta del período entre cargas ÷ ingresos nuevos de ese mismo período (ver "Período entre cargas"). A diferencia del costo por miembro neto, no se rompe cuando el grupo pierde gente: cuenta a cada persona que entró, aunque otras hayan salido. Sin ingresos nuevos no se calcula.',
    celda:(c)=>costoMiembroNuevo(c._crr), total:(t)=>costoMiembroNuevo(t.crrTotal) },

  // ---- 6. Permanencia: la persona se queda en el grupo
  { id:'frescura', grupo:'Permanencia', fuente:'WhatsApp & Salud', etiqueta:'Frescura de la lista',
    info:'Días desde la última carga de lista completa del grupo, con semáforo: verde hasta 7 días, amarillo de 8 a 14, rojo más de 14 y gris si nunca se cargó. Sin una lista al día, el CRR y el churn quedan viejos. En el total, la comunidad con la lista más vieja.',
    celda:(c)=>celdaFrescura(c._frescura), total:(t)=>celdaFrescura(t.frescuraPeor) },
  { id:'bajas', grupo:'Permanencia', fuente:'WhatsApp & Salud', etiqueta:'Bajas (salidas cargadas)',
    info:'Personas que quedaron como salidas al cargar la lista completa del grupo, con fecha de salida dentro del período. Se puede calcular desde la segunda carga de lista completa de la comunidad; antes no hay con qué comparar.',
    celda:(c)=>c.bajas_estimadas == null ? vacio('no_calc') : vEntero(c.bajas_estimadas), total:(t)=>t.bajasMed > 0 ? vEntero(t.bajas) : vacio('no_calc') },
  { id:'fuga', grupo:'Permanencia', fuente:'Financiera', etiqueta:'Tasa de fuga',
    info:'Bajas ÷ (bajas + miembros finales): de todas las personas que estuvieron en el grupo, cuántas se fueron. Se puede calcular desde la segunda carga de lista completa de la comunidad.',
    celda:(c)=>c.tasa_fuga_pct == null ? vacio('no_calc') : vPct(c.tasa_fuga_pct), total:(t)=>t.bajasMed > 0 ? vPct(t.razon(t.bajas, t.bajas + t.mfMed, 100)) : vacio('no_calc') },

  // ---- Retención entre cargas de lista completa (CRR y churn, db/043): el último período cerrado hasta el "Hasta" elegido
  { id:'crr_periodo', grupo:'Permanencia', fuente:'WhatsApp & Salud', etiqueta:'Período entre cargas (CRR)',
    info:'Entre qué dos cargas de la lista completa se miden el CRR y el churn: la última carga hasta el "Hasta" elegido y la anterior (el "Desde" no lo recorta: si no hay una carga justo en tus fechas, ves el último período cerrado). En el total del cliente va desde la carga más antigua hasta la más reciente de las comunidades. Si una comunidad tiene un período distinto, se ve acá.',
    celda:(c)=>filaCrr(c._crr, (x)=>`<span class="entero" title="${esc(x.dias ? x.dias + ' días entre cargas' : '')}">${esc(periodoCorto(x))}</span>`), total:(t)=>filaCrr(t.crrTotal, (x)=>`<span class="entero">${esc(periodoCorto(x))}</span>`) },
  { id:'crr_inicio', grupo:'Permanencia', fuente:'WhatsApp & Salud', etiqueta:'Miembros al inicio (CRR)',
    info:'Cuántos miembros había en la carga de lista completa anterior (el inicio del período de CRR).',
    celda:(c)=>filaCrr(c._crr, (x)=>vEntero(x.inicio)), total:(t)=>filaCrr(t.crrTotal, (x)=>vEntero(x.inicio)) },
  { id:'crr_nuevos', grupo:'Permanencia', fuente:'WhatsApp & Salud', etiqueta:'Ingresos nuevos (CRR)',
    info:'Personas que aparecen en la carga nueva y no estaban en la anterior (período de CRR).',
    celda:(c)=>filaCrr(c._crr, (x)=>vEntero(x.nuevos)), total:(t)=>filaCrr(t.crrTotal, (x)=>vEntero(x.nuevos)) },
  { id:'crr_bajas', grupo:'Permanencia', fuente:'WhatsApp & Salud', etiqueta:'Bajas entre cargas (CRR)',
    info:'Personas que estaban en la carga anterior y ya no están en la nueva (período de CRR).',
    celda:(c)=>filaCrr(c._crr, (x)=>vEntero(x.bajas)), total:(t)=>filaCrr(t.crrTotal, (x)=>vEntero(x.bajas)) },
  { id:'crr_fin', grupo:'Permanencia', fuente:'WhatsApp & Salud', etiqueta:'Miembros al final (CRR)',
    info:'Cuántos miembros hay en la carga de lista completa que cierra el período de CRR.',
    celda:(c)=>filaCrr(c._crr, (x)=>vEntero(x.fin)), total:(t)=>filaCrr(t.crrTotal, (x)=>vEntero(x.fin)) },
  { id:'crr', grupo:'Permanencia', fuente:'Financiera', etiqueta:'Retención (CRR)',
    info:'(Miembros al final − ingresos nuevos) ÷ miembros al inicio × 100: de los que ya estaban, qué porcentaje sigue. Cuanto más alto, mejor. La flechita compara con el período anterior de la misma comunidad: verde = mejoró, roja = empeoró. El total recalcula con los totales, no promedia porcentajes.',
    celda:(c)=>filaCrr(c._crr, (x)=>x.crr == null ? vacio('sin_dato') : `${vPct(x.crr)} ${flechaCrr(x.crr, x.anterior && x.anterior.crr, true)}`),
    total:(t)=>filaCrr(t.crrTotal, (x)=>x.crr == null ? vacio('sin_dato') : `${vPct(x.crr)} ${x.comparacion ? flechaCrr(x.comparacion.crr, x.comparacion.crrAntes, true) : ''}`) },
  { id:'churn', grupo:'Permanencia', fuente:'Financiera', etiqueta:'Churn',
    info:'100 − CRR: de cada 100 miembros del inicio, cuántos ya no están. Cuanto más bajo, mejor. La flechita compara con el período anterior: verde = mejoró (bajó), roja = empeoró (subió). No es la "tasa de fuga" (esa usa otra base: bajas ÷ (bajas + miembros finales)).',
    celda:(c)=>filaCrr(c._crr, (x)=>x.churn == null ? vacio('sin_dato') : `${vPct(x.churn)} ${flechaCrr(x.churn, x.anterior && x.anterior.churn, false)}`),
    total:(t)=>filaCrr(t.crrTotal, (x)=>x.churn == null ? vacio('sin_dato') : `${vPct(x.churn)} ${x.comparacion ? flechaCrr(x.comparacion.churn, x.comparacion.churnAntes, false) : ''}`) },
];
const NA_CRR = 'Todavía no hay dos cargas de lista completa de esta comunidad que cierren hasta el "Hasta" elegido (Overview → Cargar miembros → "lista completa"). Probá con "Todo el histórico".';
const filaCrr = (x, f) => x ? f(x) : vacio('sin_dato', NA_CRR);
// Costo por miembro neto = inversión del período entre cargas ÷ (miembros al final − miembros al inicio).
const NA_CMN_SIN_CRECIMIENTO = 'El grupo no sumó miembros netos entre las dos cargas (los que entraron no superan a los que salieron): no hay a quién repartirle el costo.';
const NA_CMN_SIN_INVERSION = 'Falta la inversión de ese período (aplicar db/046 en Supabase) o tu rol no ve plata.';
const NA_CMNUEVO_SIN_INGRESOS = 'No hubo ingresos nuevos entre las dos cargas: no hay a quién repartirle el costo.';
function costoMiembroNuevo(x){
  if (!x) return vacio('sin_dato', NA_CRR);
  if (x.inversion == null) return vacio('sin_dato', NA_CMN_SIN_INVERSION);
  return Number(x.nuevos) > 0 ? vMoneda(x.inversion / Number(x.nuevos)) : vacio('sin_dato', NA_CMNUEVO_SIN_INGRESOS);
}
function costoMiembroNeto(x){
  if (!x) return vacio('sin_dato', NA_CRR);
  if (x.inversion == null) return vacio('sin_dato', NA_CMN_SIN_INVERSION);
  const neto = (Number(x.fin) || 0) - (Number(x.inicio) || 0);
  return neto > 0 ? vMoneda(x.inversion / neto) : vacio('sin_dato', NA_CMN_SIN_CRECIMIENTO);
}
// ---- Semáforos en columna (PR #89): cobertura, frescura de la lista y estado general. Todo con punto de color + explicación al pasar el mouse.
const UMBRALES_FRESCURA = { verdeHasta: 7, amarilloHasta: 14 };
const SEMAFORO_ETIQUETA = { verde: 'Verde', amarillo: 'Amarillo', rojo: 'Rojo', revisar: 'Revisar', pocos: 'Sin datos' };
const SEMAFORO_GRAVEDAD = { rojo: 4, revisar: 3, amarillo: 2, verde: 1, pocos: 0 };
function semaforoFrescura(dias){
  if (dias == null || dias === '') return { estado: 'pocos', dias: null };
  const d = Number(dias);
  return { estado: d <= UMBRALES_FRESCURA.verdeHasta ? 'verde' : d <= UMBRALES_FRESCURA.amarilloHasta ? 'amarillo' : 'rojo', dias: d };
}
// El peor de varios semáforos; los grises (sin datos) no cuentan salvo que todos lo sean.
function peorSemaforo(estados){
  const con = (estados || []).filter(e => e && e !== 'pocos');
  return con.length ? con.reduce((a, b) => (SEMAFORO_GRAVEDAD[b] > SEMAFORO_GRAVEDAD[a] ? b : a)) : 'pocos';
}
const puntoSemaforo = (estado, texto, ayuda) => `<span class="sem-item" title="${esc(ayuda)}"><i class="sem-dot sem-${estado}" aria-hidden="true"></i><span>${esc(texto)}</span><span class="sr-only"> (${esc(SEMAFORO_ETIQUETA[estado])})</span></span>`;
function explicacionCobertura(s, conv, ent){
  const u = UMBRALES_COBERTURA, p = s.cobertura == null ? '' : fmtPctTabla(s.cobertura);
  if (s.estado === 'pocos') return `Menos de ${u.minChats} chats de Meta (${fmtEnteroTabla(conv)}): pocos datos para interpretar la cobertura.`;
  if (s.estado === 'revisar') return `Cobertura ${p}: hay más entradas que chats de Meta. Revisar (entran personas que no vinieron de la pauta, o Meta atribuye con ventana de 7 días).`;
  const rango = s.estado === 'verde' ? `más de ${u.verdeMas} %` : s.estado === 'amarillo' ? `entre ${u.amarilloDesde} y ${u.verdeMas} %` : `menos de ${u.amarilloDesde} %`;
  return `Cobertura ${p}: ${rango} (${fmtEnteroTabla(ent)} entradas de ${fmtEnteroTabla(conv)} chats).`;
}
function celdaCobertura(conv, ent){
  const s = semaforoCobertura(conv, ent);
  const txt = s.cobertura == null ? `${fmtEnteroTabla(conv)} chats` : fmtPctTabla(s.cobertura);
  return puntoSemaforo(s.estado, txt, explicacionCobertura(s, conv, ent));
}
function explicacionFrescura(f){
  const u = UMBRALES_FRESCURA;
  if (f.dias == null) return 'Todavía no hay ninguna carga de lista completa de esta comunidad.';
  const rango = f.estado === 'verde' ? `hasta ${u.verdeHasta} días` : f.estado === 'amarillo' ? `de ${u.verdeHasta + 1} a ${u.amarilloHasta} días` : `más de ${u.amarilloHasta} días`;
  return `Última carga de lista completa hace ${f.dias} ${f.dias === 1 ? 'día' : 'días'}: ${rango}.`;
}
function celdaFrescura(fila){
  if (fila === undefined) return vacio('sin_dato', 'Falta aplicar db/049 en Supabase (frescura de la lista de miembros).');
  const f = semaforoFrescura(fila && fila.dias);
  return puntoSemaforo(f.estado, f.dias == null ? 'Sin cargas' : `${f.dias} ${f.dias === 1 ? 'día' : 'días'}`, explicacionFrescura(f));
}
function celdaEstadoDe(cob, fres, esGlobal){
  if (esGlobal) return vacio('sin_comunidad');
  const estado = peorSemaforo([cob.estado, fres ? fres.estado : 'pocos']);
  const detalle = [explicacionCobertura(cob, cob.conv, cob.ent), fres ? explicacionFrescura(fres) : 'Frescura de la lista: sin dato.'].join(' ');
  return puntoSemaforo(estado, SEMAFORO_ETIQUETA[estado], detalle);
}
function celdaEstado(c){
  const cob = { ...semaforoCobertura(c.conversaciones_meta, c.clics_unicos), conv: c.conversaciones_meta, ent: c.clics_unicos };
  return celdaEstadoDe(cob, c._frescura === undefined ? null : semaforoFrescura(c._frescura && c._frescura.dias), c.es_global);
}
function celdaEstadoTotal(t){
  const cob = { ...semaforoCobertura(t.convCom, t.ent), conv: t.convCom, ent: t.ent };
  return celdaEstadoDe(cob, t.frescuraPeor === undefined ? null : semaforoFrescura(t.frescuraPeor && t.frescuraPeor.dias), false);
}
const periodoCorto = (x) => { const d = (v) => { const p = fmtDia(v); return p === '—' ? p : p.slice(0, 5); }; return `${d(x.desde)} → ${d(x.hasta)}`; };
// Fuente de una columna, chica y discreta: punto de color + nombre. Sin fuente conocida no se pinta nada.
function htmlFuente(col){
  const f = FUENTES_TABLA[col.fuente];
  return f ? `<span class="th-fuente" title="${esc(f.detalle)}"><i style="background:${f.color}"></i>${esc(col.fuente)}</span>` : '';
}
// Texto del botón "i": primero de dónde sale el dato, después qué significa.
function textoAyudaColumna(col){
  const f = FUENTES_TABLA[col.fuente];
  return (f ? `Fuente: ${f.detalle}. ` : '') + (col.info || '');
}
const COLOR_GRUPO = Object.fromEntries(Object.entries(GRUPOS_TABLA).map(([nombre, g]) => [nombre, g.color]));
// _v2: el orden por etapas (PR #65) reemplaza al orden por fuente; el orden y las columnas ocultas que cada persona tenía guardado se reinician.
const CLAVE_COLUMNAS_CONTROL = 'crm_v2_control_comunidades_columnas_v2';

// Orden y ocultas guardados. Ignora ids que ya no existen y agrega al final las columnas nuevas.
// Columnas ocultas de fábrica (revisión de columnas del 17/11/2026, uso interno): lo que se repite o es de detalle. Se pueden activar desde "Columnas".
// Solo vale para quien no guardó su propia elección; "Restablecer" vuelve a esto. Quien ya eligió sus columnas conserva su elección.
const COLUMNAS_OCULTAS_DE_FABRICA = ['cpc_enlace', 'leads', 'costo_lead', 'chats_sin_registrar', 'sin_clasificar', 'tasa_me_sumo', 'costo_clic',
  'mi', 'mf', 'crecimiento', 'bajas', 'fuga', 'crr_inicio', 'crr_nuevos', 'crr_bajas', 'crr_fin'];
function leerColumnasControl(){
  let g = {}, guardado = false;
  try { const crudo = localStorage.getItem(CLAVE_COLUMNAS_CONTROL); guardado = crudo != null; g = JSON.parse(crudo || '{}') || {}; } catch (_) { g = {}; }
  const ids = COLUMNAS_CONTROL.map(c => c.id);
  const orden = (Array.isArray(g.orden) ? g.orden : []).filter((id, i, a) => ids.includes(id) && a.indexOf(id) === i);
  // Una columna nueva (que esta persona no tenía guardada) se inserta en su lugar natural, detrás de la que la precede en la tabla.
  for (const id of ids) {
    if (orden.includes(id)) continue;
    let k = ids.indexOf(id) - 1;
    while (k >= 0 && !orden.includes(ids[k])) k--;
    orden.splice(k >= 0 ? orden.indexOf(ids[k]) + 1 : 0, 0, id);
  }
  const ocultas = (guardado && Array.isArray(g.ocultas) ? g.ocultas : COLUMNAS_OCULTAS_DE_FABRICA).filter(id => ids.includes(id));
  return { orden, ocultas };
}
function guardarColumnasControl(cfg){
  state.columnasControl = cfg;
  try { localStorage.setItem(CLAVE_COLUMNAS_CONTROL, JSON.stringify(cfg)); } catch (_) { /* sin almacenamiento: vale solo para esta sesión */ }
}
// Mueve la columna `id` justo antes de `antesDe` (o al final si es null).
function moverColumnaControl(orden, id, antesDe){
  const sin = orden.filter(x => x !== id);
  const i = antesDe == null ? sin.length : sin.indexOf(antesDe);
  sin.splice(i < 0 ? sin.length : i, 0, id);
  return sin;
}

/* ATAJOS-FECHAS:INICIO */
// Atajos de período de Control_Comunidades. Siempre en hora de Buenos Aires (la misma zona con que el CRM fecha las entradas).
// "Últimos N días" incluye HOY y los N-1 anteriores. "Ayer" es un solo día.
const ZONA_AR = 'America/Argentina/Buenos_Aires';
function hoyAR(ahora = new Date()){ return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_AR }).format(ahora); }
function sumarDias(fecha, n){
  const [a, m, d] = fecha.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
const ATAJOS_FECHAS = [
  { id: 'ayer', etiqueta: 'Ayer',           rango: (hoy) => ({ desde: sumarDias(hoy, -1),  hasta: sumarDias(hoy, -1) }) },
  { id: '7',    etiqueta: 'Últimos 7 días',  rango: (hoy) => ({ desde: sumarDias(hoy, -6),  hasta: hoy }) },
  { id: '10',   etiqueta: 'Últimos 10 días', rango: (hoy) => ({ desde: sumarDias(hoy, -9),  hasta: hoy }) },
  { id: '15',   etiqueta: 'Últimos 15 días', rango: (hoy) => ({ desde: sumarDias(hoy, -14), hasta: hoy }) },
  { id: '30',   etiqueta: 'Últimos 30 días', rango: (hoy) => ({ desde: sumarDias(hoy, -29), hasta: hoy }) },
];
/* ATAJOS-FECHAS:FIN */

/* META-VIVO:INICIO */
// "Traer de Meta ahora" (db/027, función meta-en-vivo): valida el rango elegido antes de pedirlo. Sin fechas, se piden los últimos 7 días hasta ayer.
// Mismas reglas que la función del servidor (supabase/functions/meta-en-vivo/ventanas.mjs): hasta 31 días y sin fechas futuras.
const MAX_DIAS_META_VIVO = 31;
function validarRangoMetaVivo(desde, hasta, hoy){
  const FECHA = /^\d{4}-\d{2}-\d{2}$/;
  const aMs = (f) => Date.parse(f + 'T00:00:00Z');
  const aTexto = (ms) => new Date(ms).toISOString().slice(0, 10);
  const mas = (f, n) => aTexto(aMs(f) + n * 86400000);
  let d = desde || '', h = hasta || '', porDefecto = false;
  if (!d && !h) { h = mas(hoy, -1); d = mas(hoy, -7); porDefecto = true; }
  else if (!d || !h) return { ok: false, error: 'Elegí las dos fechas (desde y hasta), o dejá las dos vacías para traer los últimos 7 días.' };
  if (!FECHA.test(d) || !FECHA.test(h) || aTexto(aMs(d)) !== d || aTexto(aMs(h)) !== h) return { ok: false, error: 'Las fechas no son válidas.' };
  if (d > h) return { ok: false, error: 'La fecha desde no puede ser posterior a la fecha hasta.' };
  if (h > hoy) return { ok: false, error: 'No se pueden pedir fechas futuras: elegí como máximo hoy.' };
  const dias = (aMs(h) - aMs(d)) / 86400000 + 1;
  if (dias > MAX_DIAS_META_VIVO) return { ok: false, error: `El máximo es de ${MAX_DIAS_META_VIVO} días por vez (elegiste ${dias}). Traelo en tramos.` };
  return { ok: true, desde: d, hasta: h, dias, porDefecto };
}
/* META-VIVO:FIN */

/* DESGLOSE:INICIO */
// Desglose de campañas contempladas (db/029) debajo de la tabla de Control_Comunidades. Solo lo que cuenta, igual que la tabla de arriba.
// Filas de la base: una por medio · campaña · conjunto · comunidad. Se agrupa por medio → campaña, con los conjuntos adentro.
function agruparDesglose(filas){
  const n = (v) => Number(v) || 0;
  // clicsEnlace: suma de los clics en el enlace; impEnlace: impresiones de los días que traen ese dato (base del CTR del enlace);
  // conEnlace = false si ningún día del grupo trae el dato (se muestra "—", no 0).
  const suma = (a, f) => ({ inversion: a.inversion + n(f.inversion), conversaciones: a.conversaciones + n(f.conversaciones), clics: a.clics + n(f.clics), impresiones: a.impresiones + n(f.impresiones),
    impEnlace: a.impEnlace + n(f.impresiones_enlace ?? f.impEnlace),
    clicsEnlace: a.clicsEnlace + n(f.clics_enlace ?? f.clicsEnlace), conEnlace: a.conEnlace || f.clics_enlace != null || f.conEnlace === true });
  const cero = () => ({ inversion: 0, conversaciones: 0, clics: 0, impresiones: 0, impEnlace: 0, clicsEnlace: 0, conEnlace: false });
  const medios = new Map();
  for (const f of filas || []) {
    const medio = f.medio || 'Sin medio';
    if (!medios.has(medio)) medios.set(medio, { medio, ...cero(), campanas: new Map() });
    const m = medios.get(medio);
    Object.assign(m, suma(m, f));
    if (!m.campanas.has(f.campana)) m.campanas.set(f.campana, { campana: f.campana, ...cero(), conjuntos: [] });
    const c = m.campanas.get(f.campana);
    Object.assign(c, suma(c, f));
    c.conjuntos.push({ adset: f.adset || '', comunidad: f.comunidad_nombre || '', ...suma(cero(), f) });
  }
  const porGasto = (a, b) => b.inversion - a.inversion;
  const lista = [...medios.values()].map(m => ({ ...m, campanas: [...m.campanas.values()].map(c => ({ ...c, conjuntos: c.conjuntos.sort(porGasto) })).sort(porGasto) })).sort(porGasto);
  return { medios: lista, total: lista.reduce((a, m) => suma(a, m), cero()) };
}
// ¿El detalle alcanza para explicar la inversión de la tabla? Diferencia de hasta $1 por redondeos. Sin detalle y con inversión: faltan días por traer.
function cubreDesglose(totalDetalle, inversionTabla){
  const dif = Math.round(((Number(inversionTabla) || 0) - (Number(totalDetalle) || 0)) * 100) / 100;
  return { completo: Math.abs(dif) <= 1, falta: dif };
}
/* DESGLOSE:FIN */

/* SEMAFORO:INICIO */
// Semáforo de cobertura del tracking (PR #69): de cada 100 chats que Meta cuenta, cuántos figuran como entrada al flow.
// Umbrales "realista de arranque" (propuesta para la PO, se suben cuando Boedo y Palermo mejoren). Es un indicador, no una igualdad:
// Meta atribuye con ventana de 7 días y el CRM cuenta el primer contacto.
const UMBRALES_COBERTURA = { verdeMas: 60, amarilloDesde: 35, minChats: 20 };
function semaforoCobertura(conversaciones, entradas){
  const conv = Number(conversaciones) || 0, ent = Number(entradas) || 0;
  if (conv < UMBRALES_COBERTURA.minChats) return { estado: 'pocos', cobertura: null };
  const cobertura = ent / conv * 100;
  if (cobertura > 100) return { estado: 'revisar', cobertura };
  if (cobertura > UMBRALES_COBERTURA.verdeMas) return { estado: 'verde', cobertura };
  if (cobertura >= UMBRALES_COBERTURA.amarilloDesde) return { estado: 'amarillo', cobertura };
  return { estado: 'rojo', cobertura };
}
const ETIQUETA_SEMAFORO = { verde: 'Verde', amarillo: 'Amarillo', rojo: 'Rojo', revisar: 'Revisar', pocos: 'Pocos datos' };
/* SEMAFORO:FIN */

/* RENDIMIENTO:INICIO */
// Bloque "Rendimiento por anuncio" (PR #72) al final de Control_Comunidades. Funciones puras (se prueban en tests/panel-rendimiento.test.mjs).
// Filas de la base (db/041): una por anuncio de Meta, más una por comunidad "sin código" con las entradas que no traían código.
// Un anuncio SIN código todavía no se puede atribuir: sus entradas valen null y se muestran "—" (no 0).
// "Etiqueta" corta del anuncio: los dos últimos tramos del nombre de Meta ("..._WHATSAPP_PALERMO_01" → "PALERMO_01"); el nombre completo va en el título.
function etiquetaAnuncio(nombre){
  const partes = String(nombre == null ? '' : nombre).split('_').filter(Boolean);
  return partes.length > 2 ? partes.slice(-2).join('_') : String(nombre == null ? '' : nombre);
}
function agruparRendimiento(filas){
  const n = (v) => Number(v) || 0;
  const cero = () => ({ inversion: 0, impresiones: 0, clicsEnlace: 0, impEnlace: 0, conEnlace: false, conversaciones: 0, entradas: 0, sinClasificar: 0 });
  const suma = (a, x) => ({ inversion: a.inversion + x.inversion, impresiones: a.impresiones + x.impresiones, clicsEnlace: a.clicsEnlace + x.clicsEnlace, impEnlace: a.impEnlace + x.impEnlace,
    conEnlace: a.conEnlace || x.conEnlace, conversaciones: a.conversaciones + x.conversaciones, entradas: a.entradas + x.entradas, sinClasificar: a.sinClasificar + x.sinClasificar });
  const zonas = new Map();
  let ultimoDia = null;
  for (const f of filas || []) {
    const id = f.comunidad_id || f.comunidad;
    if (!zonas.has(id)) zonas.set(id, { id, comunidad: f.comunidad || '', anuncios: [], sinCodigo: 0, tiene: false });
    const z = zonas.get(id);
    if (f.ad_nombre == null && f.codigo == null) { z.sinCodigo += n(f.entradas); continue; }   // fila "entradas sin código" de la comunidad
    const instrumentado = !!f.instrumentado;
    z.tiene = z.tiene || instrumentado;
    if (f.ultimo_dia && (!ultimoDia || String(f.ultimo_dia).slice(0, 10) > ultimoDia)) ultimoDia = String(f.ultimo_dia).slice(0, 10);
    z.anuncios.push({
      codigo: f.codigo || null, adId: f.ad_id ? String(f.ad_id) : '', nombre: f.ad_nombre || '', etiqueta: etiquetaAnuncio(f.ad_nombre), campana: f.campana_nombre || '', adset: f.adset_nombre || '', instrumentado,
      dias: n(f.dias), inversion: n(f.inversion), impresiones: n(f.impresiones),
      clicsEnlace: f.clics_enlace == null ? 0 : n(f.clics_enlace), conEnlace: f.clics_enlace != null, impEnlace: n(f.impresiones_enlace),
      conversaciones: n(f.conversaciones),
      entradas: instrumentado ? n(f.entradas) : null, sinClasificar: instrumentado ? n(f.sin_clasificar) : null,
    });
  }
  const lista = [...zonas.values()].map(z => {
    const anuncios = z.anuncios.sort((a, b) => b.inversion - a.inversion);
    const tot = anuncios.reduce((a, x) => suma(a, { ...x, entradas: x.entradas || 0, sinClasificar: x.sinClasificar || 0 }), cero());
    tot.entradas += z.sinCodigo;   // la suma de la zona coincide con "Entradas únicas" de la tabla de arriba
    return { id: z.id, comunidad: z.comunidad, anuncios, sinCodigo: z.sinCodigo, tiene: z.tiene, total: tot };
  }).sort((a, b) => a.comunidad.localeCompare(b.comunidad, 'es'));
  const total = lista.reduce((a, z) => suma(a, z.total), cero());
  // Cuántas de las entradas de las zonas con códigos traen código (criterio de éxito del piloto).
  const piloto = lista.filter(z => z.tiene);
  const conCodigo = piloto.reduce((s, z) => s + z.anuncios.reduce((m, a) => m + (a.entradas || 0), 0), 0);
  const sinCodigo = piloto.reduce((s, z) => s + z.sinCodigo, 0);
  return { zonas: lista, total, ultimoDia, codigo: { zonas: piloto.map(z => z.comunidad), conCodigo, sinCodigo, pct: conCodigo + sinCodigo > 0 ? conCodigo / (conCodigo + sinCodigo) * 100 : null } };
}
/* RENDIMIENTO:FIN */

/* CRR:INICIO */
// CRR (PR #74, db/043): tasa de retención de miembros = (miembros al final − miembros nuevos) ÷ miembros al inicio × 100. Churn = 100 − CRR.
// Se mide entre dos cargas de lista completa de cada comunidad. Funciones puras (se prueban en tests/panel-crr.test.mjs).
function calcularCrr(inicio, nuevos, fin){
  const s = Number(inicio) || 0, n = Number(nuevos) || 0, e = Number(fin) || 0;
  if (s <= 0) return { crr: null, churn: null };
  const crr = Math.round((e - n) / s * 10000) / 100;
  return { crr, churn: Math.round((100 - crr) * 100) / 100 };
}
function agruparCrr(filas){
  const dia = (d) => String(d == null ? '' : d).slice(0, 10);
  const grupos = new Map();
  for (const f of filas || []) {
    const it = { comunidadId: f.comunidad_id, comunidad: f.comunidad || '', desde: dia(f.desde), hasta: dia(f.hasta), dias: Number(f.dias) || 0,
      inicio: Number(f.miembros_inicio) || 0, nuevos: Number(f.nuevos) || 0, bajas: Number(f.bajas) || 0, fin: Number(f.miembros_fin) || 0,
      crr: f.crr_pct == null ? null : Number(f.crr_pct), churn: f.churn_pct == null ? null : Number(f.churn_pct), cuadra: f.cuadra !== false,
      inversion: f.inversion_periodo == null ? null : Number(f.inversion_periodo) };
    const k = it.desde + '|' + it.hasta;
    if (!grupos.has(k)) grupos.set(k, { desde: it.desde, hasta: it.hasta, dias: it.dias, filas: [] });
    grupos.get(k).filas.push(it);
  }
  const lista = [...grupos.values()].map(g => {
    g.filas.sort((a, b) => a.comunidad.localeCompare(b.comunidad, 'es'));
    let total = null;
    if (g.filas.length > 1) {
      const t = g.filas.reduce((a, x) => ({ inicio: a.inicio + x.inicio, nuevos: a.nuevos + x.nuevos, bajas: a.bajas + x.bajas, fin: a.fin + x.fin }), { inicio: 0, nuevos: 0, bajas: 0, fin: 0 });
      total = { ...t, ...calcularCrr(t.inicio, t.nuevos, t.fin), cuadra: g.filas.every(x => x.cuadra) };
    }
    return { ...g, total };
  }).sort((a, b) => b.hasta.localeCompare(a.hasta) || b.desde.localeCompare(a.desde));
  return { periodos: lista, comunidadesConCrr: new Set((filas || []).map(f => f.comunidad_id)) };
}
// Períodos cuya carga de cierre cae dentro de las fechas elegidas (mismo criterio que la base: fecha de cierre entre desde y hasta, inclusive).
// El panel trae todos los períodos y los filtra acá, para poder avisar cuando hay cargas más recientes fuera de las fechas elegidas.
function filtrarCrr(filas, desde, hasta, comunidadId){
  const dia = (d) => String(d == null ? '' : d).slice(0, 10);
  return (filas || []).filter(f => (!comunidadId || f.comunidad_id === comunidadId) && (!desde || dia(f.hasta) >= desde) && (!hasta || dia(f.hasta) <= hasta));
}
// Flechita de tendencia: compara con el período anterior de la misma comunidad (o del total). Sube/baja = hacia dónde se movió el número;
// verde = mejoró, rojo = empeoró (en CRR sube es mejor; en churn, bajar es mejor). Sin período anterior o sin cambio: no muestra nada.
function periodoAnteriorCrr(periodos, p, comunidadId){
  const q = (periodos || []).filter(x => x.hasta < p.hasta && (comunidadId ? x.filas.some(f => f.comunidadId === comunidadId) : x.total)).sort((a, b) => b.hasta.localeCompare(a.hasta))[0];
  if (!q) return null;
  return comunidadId ? q.filas.find(f => f.comunidadId === comunidadId) : q.total;
}
function flechaCrr(actual, anterior, mejorSiSube){
  if (actual == null || anterior == null || Math.round(actual * 100) === Math.round(anterior * 100)) return '';
  const sube = actual > anterior, bueno = sube === mejorSiSube;
  const fmt = (v) => Number(v).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
  const txt = (bueno ? 'Mejoró' : 'Empeoró') + ' respecto del período anterior (' + fmt(anterior) + ')';
  return `<span class="crr-flecha ${bueno ? 'bien' : 'mal'}" title="${txt}" aria-label="${txt}">${sube ? '▲' : '▼'}</span>`;
}
// CRR para la tabla principal "Métricas por comunidad": de cada comunidad, el último período cerrado (carga de cierre) hasta el "Hasta" elegido,
// con el período anterior (de todo el histórico) para la flechita. El total del cliente suma esos períodos y recalcula el CRR con los totales.
function crrVigente(filas, desde, hasta, comunidadId){
  const todos = agruparCrr(filas).periodos;
  // El "Desde" no recorta: si las cargas no caen justo en las fechas elegidas, se muestra el último período cerrado hasta el "Hasta" (la columna "Período entre cargas" dice cuál es).
  for (const p of agruparCrr(filtrarCrr(filas, '', hasta, null)).periodos) {
    const x = p.filas.find(f => f.comunidadId === comunidadId);
    if (x) return { ...x, anterior: periodoAnteriorCrr(todos, p, comunidadId) };
  }
  return null;
}
function crrTotalVigente(filas, desde, hasta, comunidades){
  const act = (comunidades || []).filter(c => !c.es_global).map(c => crrVigente(filas, desde, hasta, c.id)).filter(Boolean);
  if (!act.length) return null;
  const suma = (arr, k) => arr.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const juntar = (arr) => { const t = { inicio: suma(arr, 'inicio'), nuevos: suma(arr, 'nuevos'), bajas: suma(arr, 'bajas'), fin: suma(arr, 'fin') }; return { ...t, ...calcularCrr(t.inicio, t.nuevos, t.fin) }; };
  const total = { ...juntar(act), desde: act.reduce((m, x) => (x.desde < m ? x.desde : m), act[0].desde), hasta: act.reduce((m, x) => (x.hasta > m ? x.hasta : m), act[0].hasta), dias: null, anterior: null,
    inversion: act.every(x => x.inversion != null) ? suma(act, 'inversion') : null };
  const conAnt = act.filter(x => x.anterior);
  if (conAnt.length) {
    const ahora = juntar(conAnt);
    const antes = (() => { const t = { inicio: suma(conAnt.map(x => x.anterior), 'inicio'), nuevos: suma(conAnt.map(x => x.anterior), 'nuevos'), fin: suma(conAnt.map(x => x.anterior), 'fin') }; return calcularCrr(t.inicio, t.nuevos, t.fin); })();
    total.comparacion = { crr: ahora.crr, churn: ahora.churn, crrAntes: antes.crr, churnAntes: antes.churn };
  }
  return total;
}
// CSV de la tabla "Métricas por comunidad": lo que se ve en pantalla (columnas visibles), en texto. Mismo formato que el de CRR (Excel en español).
function textoDeCelda(html){
  return String(html == null ? '' : html)
    .replace(/<span class="vacio"[^>]*>[\s\S]*?<\/span>/g, '').replace(/<span class="crr-flecha[^>]*>[\s\S]*?<\/span>/g, '').replace(/<span class="sr-only">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
}
function csvTabla(encabezados, filas, cliente){
  const texto = (v) => { let s = String(v == null ? '' : v); if (/^[=+@\t\r]/.test(s) || /^-(?![\d$])/.test(s)) s = "'" + s; return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lineas = [['Cliente', 'Comunidad', ...encabezados].map(texto).join(';')];
  for (const f of filas || []) lineas.push([cliente, f.nombre, ...f.celdas.map(textoDeCelda)].map(texto).join(';'));
  return '﻿' + lineas.join('\r\n') + '\r\n';
}
function nombreArchivoTabla(cliente, desde, hasta, ext = 'csv'){
  const f = (d) => { const [a, m, x] = String(d).slice(0, 10).split('-'); return `${x}-${m}-${a}`; };
  const limpio = String(cliente || 'cliente').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
  return `Métricas por comunidad - ${limpio} - ${desde || hasta ? `${desde ? f(desde) : 'inicio'} a ${hasta ? f(hasta) : 'hoy'}` : 'todo el histórico'}.${ext}`;
}
// Excel con formato de la tabla "Métricas por comunidad" (PR #94). Parte de las mismas celdas que se ven en pantalla: cada una se lee como número, moneda,
// porcentaje o texto (formato argentino: $1.234,50 · 12,5 % · 1.234) y conserva su semáforo y su flechita. ExcelJS llega por parámetro (se carga solo al exportar).
function celdaParaExcel(html){
  const h = String(html == null ? '' : html);
  const estado = (h.match(/sem-dot sem-([a-z]+)/) || [])[1] || null;
  const fl = h.match(/crr-flecha (bien|mal)[^>]*>(▲|▼)/);
  const texto = textoDeCelda(h);
  const flecha = fl ? { bueno: fl[1] === 'bien', sube: fl[2] === '▲' } : null;
  if (texto === '') return { tipo: 'vacio', estado, flecha };
  const m = texto.match(/^(-?)(\$?)(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(%?)$/);
  if (!m) return { tipo: 'texto', valor: texto, estado, flecha };
  const neg = m[1] === '-' || m[3] === '-';
  let v = Number(m[4].replace(/\./g, '') + (m[5] ? '.' + m[5] : ''));
  if (neg) v = -v;
  if (m[6]) return { tipo: 'pct', valor: Number((v / 100).toFixed(8)), decimales: m[5] ? m[5].length : 0, estado, flecha };
  if (m[2]) return { tipo: 'moneda', valor: v, estado, flecha };
  return { tipo: 'num', valor: v, decimales: m[5] ? m[5].length : 0, estado, flecha };
}
const EXCEL_SEMAFORO = {
  verde: { fondo: 'FFD6F5E6', letra: 'FF157A4B' }, amarillo: { fondo: 'FFFFF0D0', letra: 'FF8A5A00' }, rojo: { fondo: 'FFFBD9DE', letra: 'FFB0243C' },
  revisar: { fondo: 'FFDCE7FF', letra: 'FF234BAF' }, pocos: { fondo: 'FFEDEFF3', letra: 'FF5B6678' },
};
function mezclarColor(hex, k, con){   // k de 0 a 1 hacia `con` (255 = blanco, 0 = negro); devuelve ARGB para Excel
  const n = String(hex).replace('#', '');
  const c = [0, 2, 4].map(i => Math.round(parseInt(n.slice(i, i + 2), 16) * (1 - k) + con * k));
  return 'FF' + c.map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}
function armarLibroTabla(ExcelJS, d){
  const columnas = d.columnas || [], filas = d.filas || [];
  const n = columnas.length + 1;
  const libro = new ExcelJS.Workbook();
  libro.creator = 'CRM de Comunidades · Taquión'; libro.created = new Date();
  const hoja = libro.addWorksheet('Métricas por comunidad', {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  });
  const borde = { style: 'thin', color: { argb: 'FFD5DBE7' } };
  const bordes = { top: borde, left: borde, bottom: borde, right: borde };
  const TINTA = 'FF1B2330', AZUL = 'FF2B59C3';
  const fecha = (v) => { const [a, m, x] = String(v).slice(0, 10).split('-'); return `${x}/${m}/${a}`; };
  const periodo = d.desde || d.hasta ? `Período: ${d.desde ? fecha(d.desde) : 'inicio'} a ${d.hasta ? fecha(d.hasta) : 'hoy'}` : 'Período: todo el histórico';
  const sub = [periodo, d.comunidad ? `Comunidad: ${d.comunidad}` : null, d.canal && d.canal !== 'todos' ? `Canal: ${d.canal === 'instagram' ? 'Instagram' : 'WhatsApp'}` : null, `Generado el ${d.generado || ''}`].filter(Boolean).join('  ·  ');

  // Con logo (PNG blanco de la marca), el título va a partir de la columna B y el logo queda en la A, que está congelada: se ve siempre.
  const conLogo = !!(d.logo && d.logo.buffer);
  const colTitulo = conLogo ? 2 : 1;
  hoja.mergeCells(1, colTitulo, 1, n);
  Object.assign(hoja.getCell(1, colTitulo), { value: `Métricas por comunidad · ${d.cliente || ''}` });
  Object.assign(hoja.getCell(1, colTitulo), { font: { name: 'Arial', bold: true, size: 16, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: TINTA } }, alignment: { vertical: 'middle', horizontal: 'left', indent: 1 } });
  if (conLogo) {
    hoja.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TINTA } };
    const imagen = libro.addImage({ buffer: d.logo.buffer, extension: 'png' });
    const ancho = 150, alto = Math.round(ancho * (d.logo.alto || 168) / (d.logo.ancho || 640));
    hoja.addImage(imagen, { tl: { col: 0.1, row: 0.1 }, ext: { width: ancho, height: alto } });
  }
  hoja.getRow(1).height = conLogo ? 40 : 32;
  hoja.mergeCells(2, 1, 2, n);
  Object.assign(hoja.getCell(2, 1), { value: sub, font: { name: 'Arial', size: 10, italic: true, color: { argb: 'FF5B6678' } }, alignment: { vertical: 'middle', horizontal: 'left', indent: 1 } });
  hoja.getRow(2).height = 20;
  hoja.getRow(3).height = 6;

  // Fila 4: etapa (una celda combinada por tramo). Fila 5: nombre de la columna.
  const cabeceraComunidad = hoja.getCell(4, 1);
  hoja.mergeCells(4, 1, 5, 1);
  Object.assign(cabeceraComunidad, { value: 'Comunidad', font: { name: 'Arial', bold: true, size: 11, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } }, alignment: { vertical: 'middle', horizontal: 'left', indent: 1 }, border: bordes });
  let ini = 0;
  while (ini < columnas.length) {
    let fin = ini;
    while (fin + 1 < columnas.length && columnas[fin + 1].grupo === columnas[ini].grupo) fin++;
    const color = columnas[ini].color || '#6E9BFF';
    if (fin > ini) hoja.mergeCells(4, ini + 2, 4, fin + 2);
    Object.assign(hoja.getCell(4, ini + 2), { value: columnas[ini].grupo, font: { name: 'Arial', bold: true, size: 11, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: mezclarColor(color, 0.45, 0) } }, alignment: { vertical: 'middle', horizontal: 'center' }, border: bordes });
    for (let k = ini; k <= fin; k++) hoja.getCell(4, k + 2).border = bordes;
    ini = fin + 1;
  }
  columnas.forEach((c, k) => Object.assign(hoja.getCell(5, k + 2), { value: c.etiqueta, font: { name: 'Arial', bold: true, size: 10, color: { argb: TINTA } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: mezclarColor(c.color || '#6E9BFF', 0.82, 255) } }, alignment: { vertical: 'middle', horizontal: 'center', wrapText: true }, border: bordes }));
  hoja.getRow(4).height = 22; hoja.getRow(5).height = 44;

  // Datos
  const tipos = columnas.map(() => null);
  filas.forEach((f, r) => {
    const fila = 6 + r;
    const esTotal = !!f.total;
    const rellenoFila = esTotal ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE3EAF8' } } : null;
    Object.assign(hoja.getCell(fila, 1), { value: f.nombre, font: { name: 'Arial', bold: true, size: 11, color: { argb: TINTA } }, alignment: { vertical: 'middle', horizontal: 'left', indent: 1 }, border: esTotal ? { ...bordes, top: { style: 'medium', color: { argb: AZUL } } } : bordes });
    if (rellenoFila) hoja.getCell(fila, 1).fill = rellenoFila;
    f.celdas.forEach((html, k) => {
      const x = celdaParaExcel(html);
      const cel = hoja.getCell(fila, k + 2);
      const base = { name: 'Arial', size: 10, bold: esTotal, color: { argb: TINTA } };
      cel.border = esTotal ? { ...bordes, top: { style: 'medium', color: { argb: AZUL } } } : bordes;
      if (rellenoFila) cel.fill = rellenoFila;
      if (x.tipo === 'vacio') {
        cel.value = '—'; cel.font = { ...base, bold: false, color: { argb: 'FF9AA3B5' } }; cel.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (x.tipo === 'texto') {
        cel.value = x.valor; cel.font = base; cel.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cel.value = x.valor; cel.font = base; cel.alignment = { vertical: 'middle', horizontal: 'right' };
        const dec = x.decimales ? '.' + '0'.repeat(x.decimales) : '';
        const flecha = x.flecha ? (x.flecha.sube ? ' ▲' : ' ▼') : '';
        cel.numFmt = x.tipo === 'moneda' ? '"$"#,##0.00' : x.tipo === 'pct' ? `0${dec || '.0'}%${flecha ? '"' + flecha + '"' : ''}` : `#,##0${dec}${flecha ? '"' + flecha + '"' : ''}`;
        if (x.flecha) cel.font = { ...base, color: { argb: x.flecha.bueno ? 'FF157A4B' : 'FFB0243C' } };
      }
      if (x.estado && EXCEL_SEMAFORO[x.estado]) {
        const sem = EXCEL_SEMAFORO[x.estado];
        cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: sem.fondo } };
        cel.font = { ...base, bold: true, color: { argb: sem.letra } };
        cel.alignment = { vertical: 'middle', horizontal: 'center' };
      }
      if (x.tipo !== 'vacio' && tipos[k] == null) tipos[k] = x.estado ? 'sem' : x.tipo;
    });
    hoja.getRow(fila).height = 22;
  });

  // Anchos, filtros y nota al pie
  hoja.getColumn(1).width = 30;
  columnas.forEach((c, k) => { hoja.getColumn(k + 2).width = tipos[k] === 'moneda' ? 17 : tipos[k] === 'sem' ? 17 : tipos[k] === 'texto' ? 18 : 14; });
  hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: n } };
  const pie = 6 + filas.length + 1;
  hoja.mergeCells(pie, 1, pie, n);
  Object.assign(hoja.getCell(pie, 1), { value: 'Fuente: CRM de Comunidades (Taquión). Las celdas con «—» no tienen dato para ese período. El CRR y el churn se miden entre cargas de lista completa de cada grupo.', font: { name: 'Arial', size: 9, italic: true, color: { argb: 'FF5B6678' } }, alignment: { vertical: 'middle', horizontal: 'left', indent: 1, wrapText: true } });
  hoja.getRow(pie).height = 28;
  return libro;
}
// Flyer visual de una página (PDF) del reporte (PR #95): los números clave del cliente, el semáforo de cada comunidad y cómo leerlo.
// Lee las mismas celdas de la tabla, pero de TODAS las columnas (también las ocultas): lo que ocultes en pantalla no le saca contenido al flyer.
// La plata (inversión, costo por miembro) solo sale si el rol es Marketing.
const FLYER_KPIS = [
  { id: 'inversion', titulo: 'Inversión en pauta', plata: true }, { id: 'conversaciones', titulo: 'Conversaciones iniciadas' }, { id: 'entradas', titulo: 'Entradas al flow' },
  { id: 'crr', titulo: 'Retención de miembros (CRR)' }, { id: 'churn', titulo: 'Churn' }, { id: 'cpm_nuevo', titulo: 'Costo por miembro nuevo', plata: true }, { id: 'cobertura', titulo: 'Cobertura del tracking' },
];
function datosFlyer(d){
  const idx = Object.fromEntries((d.columnas || []).map((c, i) => [c.id, i]));
  const celda = (fila, id) => (fila && idx[id] != null ? { ...celdaParaExcel(fila.celdas[idx[id]]), texto: textoDeCelda(fila.celdas[idx[id]]) } : null);
  const util = (c) => (c && c.tipo !== 'vacio' ? c : null);
  const total = (d.filas || []).find(f => f.total) || null;
  const filas = (d.filas || []).filter(f => !f.total);
  const kpis = FLYER_KPIS.filter(k => !k.plata || d.marketing).map(k => ({ id: k.id, titulo: k.titulo, celda: util(celda(total, k.id)) })).filter(k => k.celda).slice(0, 6);
  const comunidades = filas.map(f => ({ nombre: f.nombre, estado: celda(f, 'estado'), entradas: util(celda(f, 'entradas')), cobertura: util(celda(f, 'cobertura')), crr: util(celda(f, 'crr')), churn: util(celda(f, 'churn')), miembros: util(celda(f, 'crr_fin')) }));
  const totalFila = total ? { nombre: 'Total del cliente', estado: celda(total, 'estado'), entradas: util(celda(total, 'entradas')), cobertura: util(celda(total, 'cobertura')), crr: util(celda(total, 'crr')), churn: util(celda(total, 'churn')), miembros: util(celda(total, 'crr_fin')) } : null;
  return { cliente: d.cliente, desde: d.desde, hasta: d.hasta, generado: d.generado, kpis, comunidades, total: totalFila, logo: d.logo || null };
}
const FLYER_SEMAFORO = { verde: '#1E9E63', amarillo: '#E8A317', rojo: '#D93A58', revisar: '#3C6AE0', pocos: '#9AA3B5' };
function armarFlyerPdf(jsPDF, d){
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const rgb = (hex) => [1, 3, 5].map(i => parseInt(String(hex).replace('#', '').slice(i - 1, i + 1), 16));
  const relleno = (hex) => doc.setFillColor(...rgb(hex)), trazo = (hex) => doc.setDrawColor(...rgb(hex)), tinta = (hex) => doc.setTextColor(...rgb(hex));
  const INK = '#1B2330', AZUL = '#2B59C3', SOFT = '#EEF2FA', LINEA = '#D5DBE7', GRIS = '#5B6678', BUENO = '#1E9E63', MALO = '#D93A58';
  const M = 14, W = 210, ANCHO = W - 2 * M;
  const f = (v) => { const [a, m, x] = String(v).slice(0, 10).split('-'); return `${x}/${m}/${a}`; };
  const periodo = d.desde || d.hasta ? `${d.desde ? f(d.desde) : 'inicio'} al ${d.hasta ? f(d.hasta) : 'hoy'}` : 'Todo el histórico';
  const triangulo = (x, y, sube, color) => { relleno(color); sube ? doc.triangle(x, y + 2.4, x + 2.8, y + 2.4, x + 1.4, y, 'F') : doc.triangle(x, y, x + 2.8, y, x + 1.4, y + 2.4, 'F'); };
  const punto = (x, y, estado) => { relleno(FLYER_SEMAFORO[estado] || FLYER_SEMAFORO.pocos); doc.circle(x, y, 1.6, 'F'); };

  // Encabezado
  const conLogo = !!(d.logo && d.logo.buffer);
  const altoCab = conLogo ? 46 : 40, dy = conLogo ? 6 : 0;
  relleno(INK); doc.rect(0, 0, W, altoCab, 'F'); relleno(AZUL); doc.rect(0, altoCab, W, 1.6, 'F');
  if (conLogo) { const lw = 34; doc.addImage(d.logo.buffer, 'PNG', M, 7, lw, lw * (d.logo.alto || 168) / (d.logo.ancho || 640)); }
  tinta('#FFFFFF'); doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text('Reporte de comunidades', M, 18 + dy);
  doc.setFontSize(13); tinta('#9DB8FF'); doc.text(String(d.cliente || ''), M, 28 + dy);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); tinta('#C7CBD4');
  doc.text('Período', W - M, 15 + dy, { align: 'right' }); doc.setFont('helvetica', 'bold'); doc.setFontSize(11); tinta('#FFFFFF'); doc.text(periodo, W - M, 21 + dy, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); tinta('#C7CBD4'); doc.text(`Generado el ${d.generado || ''}`, W - M, 30 + dy, { align: 'right' });

  // Números clave (hasta 6 tarjetas, 3 por fila)
  let y = 50 + dy;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); tinta(AZUL); doc.text('Números clave', M, y);
  y += 4;
  const gap = 5, tw = (ANCHO - 2 * gap) / 3, th = 29;
  (d.kpis || []).forEach((k, i) => {
    const x = M + (i % 3) * (tw + gap), yy = y + Math.floor(i / 3) * (th + gap);
    relleno(SOFT); trazo(LINEA); doc.setLineWidth(0.3); doc.roundedRect(x, yy, tw, th, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); tinta(GRIS); doc.text(doc.splitTextToSize(k.titulo, tw - 8)[0], x + 4, yy + 7);
    const texto = k.celda.texto || '';
    doc.setFont('helvetica', 'bold'); doc.setFontSize(texto.length > 11 ? 16 : 20); tinta(INK); doc.text(texto, x + 4, yy + 19);
    const ancho = doc.getTextWidth(texto);
    if (k.celda.flecha) triangulo(x + 4 + ancho + 2.5, yy + 15.5, k.celda.flecha.sube, k.celda.flecha.bueno ? BUENO : MALO);
    if (k.celda.estado) punto(x + tw - 6, yy + 15, k.celda.estado);
    if (k.celda.flecha) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); tinta(k.celda.flecha.bueno ? BUENO : MALO); doc.text(k.celda.flecha.bueno ? 'Mejoró contra el período anterior' : 'Empeoró contra el período anterior', x + 4, yy + 25); }
  });
  y += Math.ceil((d.kpis || []).length / 3) * (th + gap) + 4;

  // Tabla por comunidad
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); tinta(AZUL); doc.text('Por comunidad', M, y);
  y += 4;
  const cols = [{ t: 'Comunidad', x: M + 3, a: 'left' }, { t: 'Estado', x: 66, a: 'left' }, { t: 'Entradas', x: 106, a: 'right' }, { t: 'Cobertura', x: 129, a: 'right' }, { t: 'Retención', x: 153, a: 'right' }, { t: 'Churn', x: 171, a: 'right' }, { t: 'Miembros', x: W - M - 3, a: 'right' }];
  relleno(AZUL); doc.rect(M, y, ANCHO, 9, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); tinta('#FFFFFF');
  cols.forEach(c => doc.text(c.t, c.x, y + 6, { align: c.a }));
  y += 9;
  const filas = [...(d.comunidades || []), ...(d.total ? [d.total] : [])];
  const alto = Math.min(11, Math.max(7.5, 92 / Math.max(1, filas.length)));
  filas.forEach((r, i) => {
    const esTotal = r === d.total;
    relleno(esTotal ? '#E3EAF8' : (i % 2 ? '#F7F9FD' : '#FFFFFF')); doc.rect(M, y, ANCHO, alto, 'F');
    trazo(esTotal ? AZUL : LINEA); doc.setLineWidth(esTotal ? 0.5 : 0.2); doc.line(M, esTotal ? y : y + alto, M + ANCHO, esTotal ? y : y + alto);
    const base = y + alto / 2 + 1.4;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); tinta(INK); doc.text(String(r.nombre), cols[0].x, base);
    doc.setFont('helvetica', esTotal ? 'bold' : 'normal'); doc.setFontSize(9);
    if (r.estado && r.estado.estado) { punto(cols[1].x + 1.6, base - 1.2, r.estado.estado); tinta(INK); doc.text(r.estado.texto || '', cols[1].x + 5, base); }
    else { tinta('#9AA3B5'); doc.text('—', cols[1].x, base); }
    const dato = (c, col) => {
      if (!c) { tinta('#9AA3B5'); doc.text('—', col.x, base, { align: 'right' }); return; }
      tinta(INK); doc.text(c.texto || '', col.x, base, { align: 'right' });
      if (c.estado) punto(col.x - doc.getTextWidth(c.texto || '') - 3, base - 1.2, c.estado);
      if (c.flecha) triangulo(col.x + 1.2, base - 2.4, c.flecha.sube, c.flecha.bueno ? BUENO : MALO);
    };
    dato(r.entradas, cols[2]); dato(r.cobertura, cols[3]); dato(r.crr, { ...cols[4], x: cols[4].x - 2.5 }); dato(r.churn, { ...cols[5], x: cols[5].x - 2.5 }); dato(r.miembros, cols[6]);
    y += alto;
  });
  y += 8;

  // Cómo leerlo
  relleno(SOFT); trazo(LINEA); doc.setLineWidth(0.3);
  const notas = [
    ['Retención (CRR)', 'de los miembros que ya estaban, qué porcentaje sigue en el grupo. Más alto es mejor. El churn es 100 menos el CRR: más bajo es mejor.'],
    ['Cobertura del tracking', 'entradas al flow ÷ conversaciones de Meta. Verde más de 60 %, amarillo de 35 a 60 %, rojo menos de 35 %.'],
    ['Estado', 'el peor semáforo entre la cobertura y la frescura de la lista de miembros (verde hasta 7 días, amarillo hasta 14, rojo más de 14).'],
    ['Flechitas', 'comparan con el período anterior: verde mejoró, roja empeoró.'],
  ];
  const lineas = notas.map(([t, x]) => doc.splitTextToSize(`${t}: ${x}`, ANCHO - 10));
  const altoNotas = 12 + lineas.reduce((a, l) => a + l.length * 4.2 + 2, 0);
  doc.roundedRect(M, y, ANCHO, altoNotas, 2.5, 2.5, 'FD');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); tinta(INK); doc.text('Cómo leer este reporte', M + 5, y + 7);
  let yy = y + 12;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); tinta(GRIS);
  lineas.forEach((l) => { doc.text(l, M + 5, yy + 2); yy += l.length * 4.2 + 2; });

  // Pie
  trazo(LINEA); doc.setLineWidth(0.3); doc.line(M, 284, W - M, 284);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); tinta(GRIS);
  doc.text('Fuente: CRM de Comunidades · Taquión', M, 290); doc.text('Las celdas con — no tienen dato para ese período.', W - M, 290, { align: 'right' });
  return doc;
}
function nombreArchivoFlyer(cliente, desde, hasta){
  const f = (d) => { const [a, m, x] = String(d).slice(0, 10).split('-'); return `${x}-${m}-${a}`; };
  const limpio = String(cliente || 'cliente').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
  return `Reporte visual - ${limpio} - ${desde || hasta ? `${desde ? f(desde) : 'inicio'} a ${hasta ? f(hasta) : 'hoy'}` : 'todo el histórico'}.pdf`;
}
/* CRR:FIN */

/* ACCIONES:INICIO */
// Centro de acciones "Para completar" (PR #77, db/045): el CRM te pide lo que le falta, directo y con el botón que lo resuelve.
// El CRM calcula las acciones y escribe el mensaje; el panel las muestra. Funciones puras (se prueban en tests/panel-acciones.test.mjs).
const MAX_ACCIONES = 5;
const MOTIVOS_POSPONER = ['Ya lo estoy haciendo', 'Campañas apagadas a propósito', 'No aplica por ahora'];
function acotarAcciones(filas, max = MAX_ACCIONES){
  const lista = (filas || []).slice().sort((a, b) => (Number(a.prioridad) || 9) - (Number(b.prioridad) || 9));
  return { visibles: lista.slice(0, max), ocultas: Math.max(0, lista.length - max) };
}
// A la carga de miembros se va con la comunidad ya elegida; si son varias, con "Todas las comunidades" ('' = todas).
function comunidadParaCarga(ids){ return Array.isArray(ids) && ids.length === 1 ? ids[0] : ''; }
/* ACCIONES:FIN */

// Sección chica al final de Control_Comunidades: una fila por comunidad (sin las campañas globales, que no tienen entradas propias) y el total.
function renderSemaforoCobertura(comunidades, totalConv, totalEnt, canalActivo){
  const u = UMBRALES_COBERTURA;
  const titulo = `<h3 style="font-size:13px; margin:0 0 4px">Semáforo de cobertura del tracking</h3>`;
  if (canalActivo) return `<div class="card semaforo">${titulo}<div class="sub">Compara las conversaciones de Meta con las entradas de todos los canales: elegí Canal "Todos" para verlo.</div></div>`;
  const item = (nombre, conv, ent, fuerte) => {
    const s = semaforoCobertura(conv, ent);
    const txt = s.cobertura == null ? `${fmtInt(conv)} chats` : `${fmtPct(s.cobertura)} · ${fmtInt(ent)} de ${fmtInt(conv)}`;
    return `<span class="sem-item${fuerte ? ' sem-total' : ''}" title="${esc(ETIQUETA_SEMAFORO[s.estado])}"><i class="sem-dot sem-${s.estado}" aria-hidden="true"></i><b>${esc(nombre)}</b> <span>${esc(txt)}</span><span class="sr-only"> (${esc(ETIQUETA_SEMAFORO[s.estado])})</span></span>`;
  };
  const filas = comunidades.filter(c => !c.es_global).map(c => item(c.nombre, c.conversaciones_meta, c.clics_unicos, false)).join('');
  return `<div class="card semaforo">${titulo}
    <div class="sem-lista">${filas}${item('Total del cliente', totalConv, totalEnt, true)}</div>
    <div class="sub sem-leyenda"><span><i class="sem-dot sem-verde"></i>más de ${u.verdeMas} %</span> <span><i class="sem-dot sem-amarillo"></i>${u.amarilloDesde} a ${u.verdeMas} %</span> <span><i class="sem-dot sem-rojo"></i>menos de ${u.amarilloDesde} %</span> <span><i class="sem-dot sem-revisar"></i>más de 100 %: revisar</span> <span><i class="sem-dot sem-pocos"></i>menos de ${u.minChats} chats: pocos datos</span></div>
    <div class="sub">Cobertura = entradas al flow ÷ conversaciones de Meta del período. Umbrales de arranque, en revisión con la PO. Meta atribuye con ventana de 7 días y el CRM cuenta el primer contacto: es un indicador, no una igualdad.</div>
  </div>`;
}

// Franja "Para completar" (PR #77): arriba de Overview y de Control_Comunidades. Sin acciones dice que está todo al día; sin respuesta de la base, no muestra nada.
function renderAcciones(filas){
  if (filas == null) return '';
  if (!filas.length) return `<div class="card acciones acciones-ok" role="status"><b>Todo al día.</b> <span style="color:var(--text-muted)">El CRM no necesita que completes nada ahora.</span></div>`;
  const { visibles, ocultas } = acotarAcciones(filas);
  const item = (a) => {
    const ids = (a.comunidad_ids || []).join(',');
    return `<li class="acc-p${esc(String(a.prioridad || 3))}">
      <div class="accion-texto">${esc(a.mensaje)}</div>
      <div class="accion-botones">
        <button type="button" class="btn" data-accion-destino="${esc(a.destino)}" data-accion-ids="${esc(ids)}">${esc(a.boton)}</button>
        <details class="accion-posponer"><summary>Posponer</summary>
          <select class="sel-motivo" aria-label="Motivo">${MOTIVOS_POSPONER.map(m => `<option>${esc(m)}</option>`).join('')}</select>
          <button type="button" class="btn btn-mini" data-posponer="${esc(a.codigo)}">Posponer 7 días</button>
        </details>
      </div></li>`;
  };
  return `<div class="card acciones" role="region" aria-label="Para completar"><h3 style="margin:0">Para completar <span style="color:var(--text-muted); font-weight:400">(${fmtInt(filas.length)})</span></h3>
    <ul>${visibles.map(item).join('')}</ul>
    ${ocultas ? `<div class="sub" style="margin-top:6px">Hay ${fmtInt(ocultas)} más: aparecen cuando resuelvas estas.</div>` : ''}
  </div>`;
}
async function ejecutarAccion(destino, ids){
  if (destino === 'cargar_miembros') return abrirCargaMiembros({ comunidadId: comunidadParaCarga(ids) });
  if (destino === 'consultas') return abrirConsultasWindsor();
  if (destino === 'campanas') return abrirCampanas();
  if (destino === 'data_cruda') { state.tab = 'crudo'; return renderAll(); }
  if (destino === 'traer_meta') { state.tab = 'control'; await renderAll(); return traerMetaEnVivo(); }
}
function wireAcciones(){
  document.querySelectorAll('[data-accion-destino]').forEach((b) => {
    b.onclick = () => ejecutarAccion(b.dataset.accionDestino, (b.dataset.accionIds || '').split(',').filter(Boolean));
  });
  document.querySelectorAll('[data-posponer]').forEach((b) => {
    b.onclick = async () => {
      const motivo = (b.closest('details').querySelector('.sel-motivo') || {}).value || null;
      b.disabled = true;
      const { error } = await supabase.rpc('posponer_accion', { p_cliente: state.clienteId, p_codigo: b.dataset.posponer, p_dias: 7, p_motivo: motivo });
      if (error) { alert('No se pudo posponer: ' + error.message); b.disabled = false; return; }
      renderAll();
    };
  });
}

// Bloque "Rendimiento por anuncio" (PR #72, db/041): al final de Control_Comunidades, solo Marketing (lleva gasto). Una fila por anuncio de Meta;
// las entradas del CRM solo se pueden atribuir a un anuncio cuya plantilla lleve el código (piloto: Palermo, P1 a P4).
function renderRendimiento(filas, inversionTabla, filtroNombre, canalActivo){
  const boton = `<button class="btn" id="btnAnuncios" type="button" title="Consulta a Windsor ahora, para el rango de fechas elegido, el gasto, los clics y las conversaciones de cada anuncio">Traer anuncios de Meta</button>`;
  const am = state.anunciosMeta;
  const estado = `<div class="sub" id="anunciosEstado" role="status" style="margin:6px 0 0; ${am && am.tipo === 'error' ? 'color:var(--danger)' : am && am.tipo === 'ok' ? 'color:#5fd39a' : ''}">${esc((am && am.texto) || '')}</div>`;
  const cabecera = `<div class="rend-cab"><h3 style="margin:0">Rendimiento por anuncio</h3>${boton}</div>${estado}`;
  if (filas == null) return `<div class="card rendimiento">${cabecera}<div class="sub">No se pudo cargar el rendimiento por anuncio (¿está aplicada la migración db/041?). La tabla de arriba no cambia.</div></div>`;
  const g = agruparRendimiento(filas);
  const cub = cubreDesglose(g.total.inversion, inversionTabla);
  const conAnuncios = g.zonas.some(z => z.anuncios.length);
  const ctr = (x) => x.conEnlace && x.impEnlace > 0 ? fmtPct(x.clicsEnlace / x.impEnlace * 100) : '—';
  const cpc = (inv, conv) => conv > 0 ? fmtMoney(inv / conv) : '—';
  const sem = (conv, ent) => {
    const s = semaforoCobertura(conv, ent);
    const txt = s.cobertura == null ? 'pocos datos' : fmtPct(s.cobertura);
    return `<span class="sem-item" title="${esc(ETIQUETA_SEMAFORO[s.estado])}"><i class="sem-dot sem-${s.estado}" aria-hidden="true"></i><span>${esc(txt)}</span><span class="sr-only"> (${esc(ETIQUETA_SEMAFORO[s.estado])})</span></span>`;
  };
  const sinCod = `<span class="vacio-tenue" title="Este anuncio todavía no tiene código en el catálogo (se crea al traer los anuncios de Meta)">sin código</span>`;
  const guion = `<span class="vacio-tenue" title="Todavía no llegó ninguna entrada con el código de este anuncio: no se puede saber si ya está en su mensaje">—</span>`;
  const sinUsar = `<span class="vacio-tenue" title="Todavía no llegó ninguna entrada con este código: ¿ya está en el mensaje del anuncio?">aún no se vio</span>`;
  const codigoCelda = (a) => !a.codigo ? sinCod : `<b>${esc(a.codigo)}</b>${a.instrumentado ? '' : ' ' + sinUsar}`;
  const fila = (a) => `<tr><th scope="row" class="td-com rend-nombre" title="${esc(a.nombre)}">${esc(a.nombre || a.etiqueta)}</th>
      <td class="rend-id">${a.adId ? esc(a.adId) : '—'}</td>
      <td>${codigoCelda(a)}</td>
      <td class="num">${fmtMoney(a.inversion)}</td><td class="num">${a.conEnlace ? fmtInt(a.clicsEnlace) : '—'}</td><td class="num">${ctr(a)}</td>
      <td class="num">${fmtInt(a.conversaciones)}</td><td class="num">${cpc(a.inversion, a.conversaciones)}</td>
      <td class="num">${a.instrumentado ? fmtInt(a.entradas) : guion}</td><td class="num">${a.instrumentado ? fmtInt(a.sinClasificar) : guion}</td>
      <td class="num">${a.instrumentado && a.entradas > 0 ? fmtMoney(a.inversion / a.entradas) : (a.instrumentado ? '—' : guion)}</td>
      <td class="num">${a.instrumentado ? sem(a.conversaciones, a.entradas) : guion}</td></tr>`;
  const totales = (nombre, x) => `<tr class="totales"><th scope="row" class="td-com">${esc(nombre)}</th><td></td><td></td>
      <td class="num">${fmtMoney(x.inversion)}</td><td class="num">${x.conEnlace ? fmtInt(x.clicsEnlace) : '—'}</td><td class="num">${ctr(x)}</td>
      <td class="num">${fmtInt(x.conversaciones)}</td><td class="num">${cpc(x.inversion, x.conversaciones)}</td>
      <td class="num">${fmtInt(x.entradas)}</td><td class="num">—</td><td class="num">${x.entradas > 0 ? fmtMoney(x.inversion / x.entradas) : '—'}</td>
      <td class="num">${sem(x.conversaciones, x.entradas)}</td></tr>`;
  const cuerpo = g.zonas.map(z => `<tr class="rend-zona"><th colspan="12" scope="colgroup">${esc(z.comunidad)}</th></tr>
      ${z.anuncios.map(fila).join('')}
      ${z.sinCodigo > 0 || z.tiene ? `<tr class="rend-sin"><th scope="row" class="td-com">Entradas sin código</th><td></td><td></td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">—</td><td class="num">${fmtInt(z.sinCodigo)}</td><td class="num">—</td><td class="num">—</td><td class="num">—</td></tr>` : ''}
      ${totales('Total ' + z.comunidad, z.total)}`).join('');
  const avisoCubre = !conAnuncios ? '' : cub.completo ? '' : `<div class="sub" style="color:var(--warn)">${g.total.inversion > 0
    ? `Los anuncios suman ${fmtMoney(g.total.inversion)} y la tabla de arriba ${fmtMoney(inversionTabla)}: faltan ${fmtMoney(cub.falta)} de días sin detalle por anuncio.`
    : `Hay inversión en la tabla de arriba (${fmtMoney(inversionTabla)}) pero todavía no hay detalle por anuncio en este período.`} Se completa con "Traer anuncios de Meta" sobre esas fechas.</div>`;
  const piloto = g.codigo.zonas.length
    ? `<div class="sub"><b>Piloto del código por anuncio</b> (${esc(g.codigo.zonas.join(', '))}): ${g.codigo.pct == null ? 'todavía no hay entradas en este período.' : `${fmtInt(g.codigo.conCodigo)} de ${fmtInt(g.codigo.conCodigo + g.codigo.sinCodigo)} entradas traen código (${fmtPct(g.codigo.pct)}). Las demás no se pueden atribuir a un anuncio.`}</div>`
    : `<div class="sub">Todavía no llegó ninguna entrada con código de anuncio: las columnas del CRM por anuncio quedan en "—". Cada anuncio ya tiene su código (columna Código); se atribuye cuando ese código viaja en el mensaje de la persona (ver docs/how-to/codigo-por-anuncio-palermo.md).</div>`;
  return `<div class="card rendimiento">${cabecera}
    <div class="sub">Cada fila es un anuncio de Meta${filtroNombre ? ` · comunidad: ${esc(filtroNombre)}` : ''}. Inversión, clics, CTR y chats vienen de Meta por anuncio; las entradas y los "sin clasificar" son del CRM y solo se asignan a un anuncio si su plantilla lleva el código. Respeta el período y la comunidad elegidos.${canalActivo ? ' Las entradas cuentan todos los canales (este bloque no se divide por canal).' : ''}${g.ultimoDia ? ` Datos de anuncios hasta el ${esc(fmtDia(g.ultimoDia))}.` : ''}</div>
    ${piloto}${avisoCubre}
    ${conAnuncios ? `<div class="tbl-wrap"><table class="tabla-metricas rend-tabla"><caption class="sr-only">Rendimiento por anuncio, agrupado por comunidad</caption><thead><tr><th scope="col" class="th-com" title="Nombre del anuncio en Meta, completo">Nombre</th><th scope="col" title="ID del anuncio en Meta (viene de Windsor)">ID</th><th scope="col" title="Código del CRM de este anuncio (se crea solo)">Código</th><th scope="col" class="num">Inversión</th><th scope="col" class="num" title="Clics en el enlace del anuncio (— si ese período todavía no trae el dato)">Clics enlace</th><th scope="col" class="num" title="Clics en el enlace ÷ impresiones, solo con los días que ya traen los clics en el enlace">CTR del enlace</th><th scope="col" class="num" title="Conversaciones iniciadas que cuenta Meta (ventana de 7 días)">Chats Meta</th><th scope="col" class="num" title="Inversión ÷ chats de Meta">Costo por chat</th><th scope="col" class="num" title="Personas cuyo primer contacto trajo el código de este anuncio">Entradas CRM</th><th scope="col" class="num" title="Escribieron con el código y todavía no eligieron comunidad">Sin clasificar</th><th scope="col" class="num" title="Inversión ÷ entradas del CRM con este código">Costo por entrada</th><th scope="col" class="num" title="Entradas con código ÷ chats de Meta de este anuncio. Indicador, no igualdad: Meta atribuye con ventana de 7 días">Cobertura</th></tr></thead><tbody>${cuerpo}</tbody></table></div>`
      : `<div class="sub">Todavía no hay datos por anuncio en este período. Usá "Traer anuncios de Meta" (trae el rango de fechas elegido, o los últimos 7 días si no elegiste).</div>`}
  </div>`;
}

function renderDesglose(filas, inversionTabla, filtroNombre){
  if (filas == null) return `<div class="card"><h3>Desglose de campañas contempladas</h3><div class="sub">No se pudo cargar el desglose. La tabla de arriba no cambia.</div></div>`;
  const g = agruparDesglose(filas);
  const cub = cubreDesglose(g.total.inversion, inversionTabla);
  const ctr = (x) => x.conEnlace && x.impEnlace > 0 ? fmtPct(x.clicsEnlace / x.impEnlace * 100) : '—';
  const cpc = (x) => x.conversaciones > 0 ? fmtMoney(x.inversion / x.conversaciones) : '—';
  const nums = (x) => `<td class="num">${fmtMoney(x.inversion)}</td><td class="num">${fmtInt(x.conversaciones)}</td><td class="num">${cpc(x)}</td><td class="num">${x.conEnlace ? fmtInt(x.clicsEnlace) : '—'}</td><td class="num">${ctr(x)}</td>`;
  const cabecera = (primera) => `<thead><tr><th scope="col">${primera}</th><th scope="col" class="num">Inversión</th><th scope="col" class="num">Conversaciones</th><th scope="col" class="num" title="Costo por mensaje iniciado: inversión ÷ conversaciones">CPMI</th><th scope="col" class="num" title="Clics en el enlace del anuncio (— si ese período todavía no trae el dato)">Clics enlace</th><th scope="col" class="num" title="Clics en el enlace ÷ impresiones, solo con los días que ya traen los clics en el enlace">CTR del enlace</th></tr></thead>`;
  const aviso = cub.completo ? '' : `<div class="sub" style="color:var(--warn)">${g.total.inversion > 0
    ? `El detalle suma ${fmtMoney(g.total.inversion)} y la tabla de arriba ${fmtMoney(inversionTabla)}: faltan ${fmtMoney(cub.falta)} de días que todavía no tienen detalle por campaña.`
    : `Hay inversión en la tabla de arriba (${fmtMoney(inversionTabla)}) pero todavía no hay detalle por campaña en este período.`} Se completa con el próximo traído de Windsor o con "Traer de Meta ahora" sobre esas fechas.</div>`;
  const cuerpo = g.medios.length ? g.medios.map(m => `<div class="desglose-medio">
      <div class="sub" style="margin:12px 0 6px"><b>${esc(m.medio)}</b> · ${fmtMoney(m.inversion)} · ${fmtInt(m.conversaciones)} conversaciones</div>
      ${m.campanas.map(c => `<details class="desglose-campana" style="margin:0 0 8px">
        <summary style="cursor:pointer"><b>${esc(c.campana)}</b> — ${fmtMoney(c.inversion)} · ${fmtInt(c.conversaciones)} conversaciones · ${c.conjuntos.length} ${c.conjuntos.length === 1 ? 'conjunto' : 'conjuntos'}</summary>
        <div class="tbl-wrap"><table class="tabla-metricas">${cabecera('Conjunto · comunidad')}<tbody>
          ${c.conjuntos.map(j => `<tr><th scope="row" class="td-com">${esc(j.adset || 'Toda la campaña')} <small style="color:var(--text-faint)">· ${esc(j.comunidad)}</small></th>${nums(j)}</tr>`).join('')}
          <tr class="totales"><th scope="row" class="td-com">Total de la campaña</th>${nums(c)}</tr>
        </tbody></table></div></details>`).join('')}
    </div>`).join('') : `<div class="sub">Sin campañas contempladas con detalle en este período.</div>`;
  return `<div class="card"><h3>Desglose de campañas contempladas</h3>
      <div class="sub">Solo las campañas que suman en la tabla de arriba, agrupadas por medio${filtroNombre ? ` · comunidad: ${esc(filtroNombre)}` : ''}. Hoy: Meta Ads; si se suman otros medios (por ejemplo Google Ads) aparecen acá. Respeta el período elegido.</div>
      ${aviso}${cuerpo}
      ${g.medios.length ? `<div class="sub" style="margin-top:8px"><b>Total del desglose</b>: ${fmtMoney(g.total.inversion)} · ${fmtInt(g.total.conversaciones)} conversaciones · ${g.total.conEnlace ? fmtInt(g.total.clicsEnlace) : '—'} clics en el enlace</div>` : ''}
    </div>`;
}

function renderControl(comunidades, filtroComunidad, desde, hasta, canal = 'todos', desglose = null, entradasFlow = null, rendimiento = null, crr = null, acciones = null, frescura = null){
  const opciones = `<option value="">Todas las comunidades</option>` + comunidades.filter(c => !c.es_global).map(c => `<option value="${c.id}" ${filtroComunidad===c.id?'selected':''}>${esc(c.nombre)}</option>`).join('');
  const porComunidad = filtroComunidad ? comunidades.filter(c => c.id === filtroComunidad) : comunidades;

  const cfg = state.columnasControl || (state.columnasControl = leerColumnasControl());
  // Las columnas de plata (plata:true) solo existen para Marketing: para el rol General la base las devuelve vacías.
  const porId = Object.fromEntries(COLUMNAS_CONTROL.filter(c => esMarketing() || !c.plata).map(c => [c.id, c]));
  const visibles = cfg.orden.filter(id => porId[id] && !cfg.ocultas.includes(id)).map(id => porId[id]);

  // Total del cliente: suma de TODAS las comunidades (aunque haya una elegida en el filtro) y razones recalculadas
  // con esos totales, no promediando las filas. Las entradas no se duplican: la atribución es por primer contacto.
  const suma = (campo) => comunidades.reduce((s, c) => s + (Number(c[campo]) || 0), 0);
  const conEnlace = comunidades.filter(c => c.clics_enlace != null);   // filas que ya traen los clics en el enlace (db/036)
  const sumaDe = (filas, campo) => filas.reduce((s, c) => s + (Number(c[campo]) || 0), 0);
  const t = {
    razon: (num, den, factor = 1) => (den > 0 ? (num / den) * factor : null),
    inv: suma('inversion'), conv: suma('conversaciones_meta'), ent: suma('clics_unicos'), leads: suma('leads_meta'),
    mi: suma('miembros_iniciales'), mf: suma('miembros_finales'), bajas: suma('bajas_estimadas'), bajasMed: comunidades.filter(c => c.bajas_estimadas != null).length,
    mfMed: comunidades.filter(c => c.bajas_estimadas != null).reduce((s, c) => s + (Number(c.miembros_finales) || 0), 0), trig: suma('triggers_entregados'),
    clics: suma('clics'), impresiones: suma('impresiones'), clicsms: suma('clics_me_sumo'),
    // Clics en el enlace: null si ninguna fila lo trae ("Sin fuente"). CTR y costo por clic usan solo los días que lo traen.
    clicsEnlace: conEnlace.length ? sumaDe(conEnlace, 'clics_enlace') : null, impEnlace: sumaDe(conEnlace, 'impresiones_enlace'), invEnlace: sumaDe(conEnlace, 'inversion_enlace'),
    diasSinEnlace: suma('dias_sin_clics_enlace'),
    // Conversaciones de las comunidades (sin las campañas globales, que no tienen entradas propias): base del desfasaje y de los chats sin registrar.
    convCom: sumaDe(comunidades.filter(c => !c.es_global), 'conversaciones_meta'),
    sinClas: entradasFlow ? entradasFlow.sin_clasificar : null,
    // CRR y churn entre cargas de lista completa: último período cerrado hasta el "Hasta" elegido (null si el CRM no mandó los datos o no hay dos cargas).
    crrTotal: crr ? crrTotalVigente(crr, desde, hasta, comunidades) : null,
  };
  // Frescura de la lista (db/049): de cada comunidad, cuántos días pasaron desde su última carga de lista completa. undefined = la función todavía no está aplicada.
  const filaFrescura = (c) => (frescura ? (frescura.find(r => r.comunidad_id === c.id) || { dias: null }) : undefined);
  const conCrr = (c) => ({ ...c, _crr: crr ? crrVigente(crr, desde, hasta, c.id) : null, _frescura: filaFrescura(c) });
  t.frescuraPeor = frescura ? frescura.reduce((p, r) => (r.dias != null && (!p || r.dias > p.dias) ? r : p), null) || { dias: null } : undefined;

  const inicios = iniciosDeTramo(visibles);
  const claseGrupo = (col, k) => 'g-' + (GRUPOS_TABLA[col.grupo] ? GRUPOS_TABLA[col.grupo].k : 'otro') + (inicios[k] ? ' g-ini' : '');
  const tramos = tramosDeGrupos(visibles);
  const encabezadoGrupos = tramos.map(tr => { const g = GRUPOS_TABLA[tr.grupo] || { k:'otro', color:'#8B90A0', icono:'' };
    return `<th colspan="${tr.n}" scope="colgroup" class="th-gr g-${g.k} g-ini" style="--gc:${g.color}"><span class="th-gr-in">${g.icono}${esc(tr.grupo)}</span></th>`; }).join('');
  const encabezados = visibles.map((col, k) => { const g = GRUPOS_TABLA[col.grupo] || { color:'#8B90A0' };
    return `<th scope="col" class="th-col ${claseGrupo(col, k)}" style="--gc:${g.color}">${htmlFuente(col)}<span class="th-txt">${esc(col.etiqueta)}</span><button type="button" class="info-btn" data-info="${esc(textoAyudaColumna(col))}" aria-label="Qué significa: ${esc(col.etiqueta)}">i</button></th>`; }).join('');
  const canalActivo = canal === 'instagram' || canal === 'whatsapp';
  const celdas = (fn) => visibles.map((col, k) => { const g = GRUPOS_TABLA[col.grupo] || { color:'#8B90A0' };
    return `<td class="num ${claseGrupo(col, k)}" style="--gc:${g.color}">${canalActivo && !col.porCanal ? vacio('no_canal') : fn(col)}</td>`; }).join('');

  const filas = porComunidad.length
    ? porComunidad.map(c => { const cc = conCrr(c); return `<tr><th scope="row" class="td-com">${esc(c.nombre)}</th>${celdas(col => col.celda(cc))}</tr>`; }).join('')
    : `<tr class="empty-row"><td colspan="${visibles.length + 1}">Sin datos todavía.</td></tr>`;
  const filaTotal = comunidades.length
    ? `<tr class="totales"><th scope="row" class="td-com">Total del cliente</th>${celdas(col => col.total(t))}</tr>`
    : '';

  // Lo que se ve, para el botón "Exportar CSV": mismas columnas visibles, mismas celdas (el CSV las pasa a texto).
  const valores = (fn) => visibles.map(col => (canalActivo && !col.porCanal ? vacio('no_canal') : fn(col)));
  state.tablaControl = {
    encabezados: visibles.map(col => `${col.grupo} - ${col.etiqueta}`),
    columnas: visibles.map(col => ({ grupo: col.grupo, etiqueta: col.etiqueta, color: (GRUPOS_TABLA[col.grupo] || {}).color })),
    filas: [...porComunidad.map(c => { const cc = conCrr(c); return { nombre: c.nombre, celdas: valores(col => col.celda(cc)) }; }),
            ...(comunidades.length ? [{ nombre: 'Total del cliente', total: true, celdas: valores(col => col.total(t)) }] : [])],
    comunidad: filtroComunidad && porComunidad[0] ? porComunidad[0].nombre : '', canal, desde, hasta,
  };
  // Para el flyer: TODAS las columnas del rol (también las que ocultaste), con su id, en las mismas filas.
  const todasCols = cfg.orden.map(id => porId[id]).filter(Boolean);
  const valoresTodas = (fn) => todasCols.map(col => (canalActivo && !col.porCanal ? vacio('no_canal') : fn(col)));
  state.flyerControl = {
    columnas: todasCols.map(col => ({ id: col.id, etiqueta: col.etiqueta })),
    filas: [...porComunidad.map(c => { const cc = conCrr(c); return { nombre: c.nombre, celdas: valoresTodas(col => col.celda(cc)) }; }),
            ...(comunidades.length ? [{ nombre: 'Total del cliente', total: true, celdas: valoresTodas(col => col.total(t)) }] : [])],
    desde, hasta,
  };

  const panelColumnas = state.columnasAbierto ? `<div class="col-panel" id="panelColumnas">
      <div class="col-panel-head"><b>Columnas</b><span>${visibles.length} de ${Object.keys(porId).length} visibles · arrastrá para reordenar</span>
        <button class="btn btn-mini" id="btnColumnasReset" type="button">Restablecer</button></div>
      <ul>${cfg.orden.filter(id => porId[id]).map((id, i, lista) => {
        const col = porId[id];
        return `<li draggable="true" data-col-id="${id}">
          <span class="grip" title="Arrastrar">⋮⋮</span>
          <label><input type="checkbox" data-col-vis="${id}" ${cfg.ocultas.includes(id) ? '' : 'checked'}> ${esc(col.etiqueta)}</label>
          <small style="color:${COLOR_GRUPO[col.grupo] || 'var(--text-faint)'}">${esc(col.grupo)}</small><small style="color:var(--text-faint)">· ${esc(col.fuente || '')}</small>
          <button class="btn btn-mini" type="button" data-col-mover="${id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
          <button class="btn btn-mini" type="button" data-col-mover="${id}" data-dir="1" ${i === lista.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button>
        </li>`;
      }).join('')}</ul>
    </div>` : '';

  return `${renderAcciones(acciones)}<div class="filters">
      <label>Comunidad<select id="selFiltroComunidad">${opciones}</select></label>
      <label>Canal<select id="selCanal" aria-label="Canal"><option value="todos" ${canal === 'todos' ? 'selected' : ''}>Todos</option><option value="instagram" ${canal === 'instagram' ? 'selected' : ''}>Instagram</option><option value="whatsapp" ${canal === 'whatsapp' ? 'selected' : ''}>WhatsApp</option></select></label>
      <label>Desde<input type="date" id="inpFechaDesde" value="${esc(desde)}"></label>
      <label>Hasta<input type="date" id="inpFechaHasta" value="${esc(hasta)}"></label>
      ${selAtajoHtml(desde, hasta)}
      <button class="btn ${!desde && !hasta ? 'on' : ''}" id="btnFechasLimpiar" type="button" aria-pressed="${!desde && !hasta ? 'true' : 'false'}">Todo el histórico</button>
      <div class="col-wrap"><button class="btn" id="btnColumnas" type="button" aria-expanded="${state.columnasAbierto ? 'true' : 'false'}">Columnas${cfg.ocultas.length ? ` (${cfg.ocultas.length} ocultas)` : ''}</button>${panelColumnas}</div>
      ${esMarketing() ? `<button class="btn" id="btnCampanas" type="button" title="Elegir qué campañas de Meta cuentan para las métricas">Campañas</button>
      <button class="btn" id="btnConsultas" type="button" title="Ver todo lo que pasó entre Windsor y el CRM">Consultas</button>
      <button class="btn" id="btnMetaVivo" type="button" title="Consulta a Windsor ahora, para el rango de fechas elegido, y actualiza el gasto y las conversaciones de Meta">Traer de Meta ahora</button>
      <button class="btn" id="btnReporteSemanal" type="button" title="Descarga el reporte semanal en Excel (V + número de semana) con el período elegido, o con la última semana completa si no elegiste fechas. Los números los calcula el CRM">Reporte semanal (Excel)</button>` : ''}
    </div>
    <div class="sub" id="metaVivoEstado" role="status" style="margin:0 0 10px; ${state.metaVivo && state.metaVivo.tipo === 'error' ? 'color:var(--danger)' : state.metaVivo && state.metaVivo.tipo === 'ok' ? 'color:#5fd39a' : ''}">${esc((state.metaVivo && state.metaVivo.texto) || '')}</div>
    <div class="sub" id="reporteEstado" role="status" style="margin:0 0 10px; ${state.reporteSemanal && state.reporteSemanal.tipo === 'error' ? 'color:var(--danger)' : state.reporteSemanal && state.reporteSemanal.tipo === 'ok' ? 'color:#5fd39a' : ''}">${esc((state.reporteSemanal && state.reporteSemanal.texto) || '')}</div>
    <div class="card"><div class="tabla-cab"><h3 style="margin:0">Métricas por comunidad</h3><span class="tabla-botones"><button class="btn" id="btnTablaFlyer" type="button" ${visibles.length && comunidades.length ? '' : 'disabled'} title="Descarga un PDF de una página con los números clave, el semáforo de cada comunidad y cómo leerlo, listo para mandar al cliente. Usa las fechas y la comunidad elegidas">Flyer del reporte (PDF)</button><button class="btn" id="btnTablaXlsx" type="button" ${visibles.length && comunidades.length ? '' : 'disabled'} title="Descarga un Excel con formato profesional (etapas con color, números y monedas, semáforos, fila del total) de lo que ves en esta tabla: columnas visibles, comunidad, canal y fechas elegidos. Para elegir qué columnas salen, usá el botón Columnas">Exportar Excel</button><button class="btn" id="btnTablaCsv" type="button" ${visibles.length && comunidades.length ? '' : 'disabled'} title="Descarga en CSV lo que ves en esta tabla (columnas visibles, comunidad, canal y fechas elegidos), con formato para presentar a los clientes. Para elegir qué columnas salen, usá el botón Columnas">Exportar CSV</button></span></div>
      <div class="sub" id="tablaXlsxEstado" role="status" style="margin:0 0 6px"></div>
      <div class="sub">Etapas, de izquierda a derecha: Alcanzar · Intención · Control del tracking · Activación · Ingreso · Permanencia (incluye el CRR y el churn entre cargas de lista completa: Retención de miembros)</div>
      <div class="sub">Celdas marcadas "sin fuente" son datos que el webhook/integración actual todavía no captura — no se fabrican. El gasto y las conversaciones de Meta se asignan a cada comunidad por el nombre de la campaña y del conjunto de anuncios; no se atribuyen persona por persona (ver la sección Atribucion). Solo suman las campañas de conversión o tráfico a WhatsApp definidas en el mapeo: el gasto de las demás queda registrado en Consultas, sin sumarse.</div>
      ${canalActivo ? `<div class="sub" style="color:var(--warn)">Mostrando solo el flow de ${canal === 'instagram' ? 'Instagram' : 'WhatsApp'}: se dividen las entradas, los triggers y los clics en "Me sumo". El resto de las columnas (Meta, miembros y costos) no se divide por canal y aparece como "No se divide".</div>` : ''}
      ${(desde || hasta) && (!hasta || hasta >= hoyAR()) ? `<div class="sub" style="color:var(--warn)">El período incluye hoy: las entradas del CRM están al día, pero la inversión y las conversaciones de Meta llegan a la mañana siguiente.</div>` : ''}
      ${t.diasSinEnlace > 0 ? `<div class="sub" style="color:var(--warn)">Clics en el enlace: faltan ${fmtInt(t.diasSinEnlace)} ${t.diasSinEnlace === 1 ? 'día' : 'días'} (comunidad × día) de este período. Se completan al volver a traer esos días de Meta ("Traer de Meta ahora"). El CTR y el costo por clic del enlace usan solo los días que ya lo traen.</div>` : ''}
      <div class="tbl-wrap"><table class="tabla-metricas"><caption class="sr-only">Métricas por comunidad, ordenadas por etapa del recorrido: ${tramosDeGrupos(visibles).map(x => x.grupo).join(', ')}</caption><thead><tr class="fila-grupos"><th rowspan="2" scope="col" class="th-com">Comunidad</th>${encabezadoGrupos}</tr><tr>${encabezados}</tr></thead><tbody>${filas}${filaTotal}</tbody></table></div>
    </div>
    ${!esMarketing() ? '' : renderDesglose(desglose, filtroComunidad ? (porComunidad[0] ? Number(porComunidad[0].inversion) || 0 : 0) : t.inv, filtroComunidad && porComunidad[0] ? porComunidad[0].nombre : '')}
    ${renderSemaforoCobertura(comunidades, t.convCom, t.ent, canalActivo)}
    ${!esMarketing() ? '' : renderRendimiento(rendimiento, filtroComunidad ? (porComunidad[0] ? Number(porComunidad[0].inversion) || 0 : 0) : sumaDe(comunidades.filter(c => !c.es_global), 'inversion'), filtroComunidad && porComunidad[0] ? porComunidad[0].nombre : '', canalActivo)}`;
}

// Panel "Columnas": mostrar/ocultar, reordenar con ↑ ↓ o arrastrando, restablecer.
function wireColumnasControl(){
  const cfgActual = () => state.columnasControl || (state.columnasControl = leerColumnasControl());
  const aplicar = (cfg) => { guardarColumnasControl(cfg); renderAll(); };

  const btn = document.getElementById('btnColumnas');
  if (btn) btn.onclick = (ev) => { ev.stopPropagation(); state.columnasAbierto = !state.columnasAbierto; renderAll(); };

  const panel = document.getElementById('panelColumnas');
  if (!panel) return;
  panel.onclick = (ev) => ev.stopPropagation();

  panel.querySelectorAll('[data-col-vis]').forEach(chk => {
    chk.onchange = () => {
      const cfg = cfgActual(), id = chk.dataset.colVis;
      const ocultas = chk.checked ? cfg.ocultas.filter(x => x !== id) : [...cfg.ocultas.filter(x => x !== id), id];
      aplicar({ orden: cfg.orden, ocultas });
    };
  });
  panel.querySelectorAll('[data-col-mover]').forEach(b => {
    b.onclick = () => {
      const cfg = cfgActual(), id = b.dataset.colMover, dir = Number(b.dataset.dir);
      const i = cfg.orden.indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= cfg.orden.length) return;
      const orden = cfg.orden.slice();
      [orden[i], orden[j]] = [orden[j], orden[i]];
      aplicar({ orden, ocultas: cfg.ocultas });
    };
  });
  const reset = document.getElementById('btnColumnasReset');
  if (reset) reset.onclick = () => { try { localStorage.removeItem(CLAVE_COLUMNAS_CONTROL); } catch (_) {} state.columnasControl = null; renderAll(); };

  let arrastrando = null;
  panel.querySelectorAll('li[data-col-id]').forEach(li => {
    li.ondragstart = (ev) => { arrastrando = li.dataset.colId; li.classList.add('arrastrando'); ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', arrastrando); } catch (_) {} };
    li.ondragend = () => { arrastrando = null; li.classList.remove('arrastrando'); panel.querySelectorAll('li.sobre').forEach(x => x.classList.remove('sobre')); };
    li.ondragover = (ev) => { if (arrastrando) { ev.preventDefault(); li.classList.add('sobre'); } };
    li.ondragleave = () => li.classList.remove('sobre');
    li.ondrop = (ev) => {
      ev.preventDefault();
      const destino = li.dataset.colId;
      if (!arrastrando || arrastrando === destino) return;
      const cfg = cfgActual();
      aplicar({ orden: moverColumnaControl(cfg.orden, arrastrando, destino), ocultas: cfg.ocultas });
    };
  });
}

function wireControl(){
  wireColumnasControl();
  // Cerrar el panel de columnas al hacer clic afuera o con Escape (se registra una sola vez).
  if (!window.__panelColumnasCierre) {
    window.__panelColumnasCierre = true;
    const cerrar = () => { if (state.columnasAbierto) { state.columnasAbierto = false; renderAll(); } };
    document.addEventListener('click', cerrar);
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cerrar(); });
  }
  wireFiltrosPeriodo();
  const selCanal = document.getElementById('selCanal');
  if (selCanal) selCanal.onchange = () => { state.canalControl = selCanal.value || 'todos'; renderAll({ soloFiltro: true }); };
  const consultas = document.getElementById('btnConsultas');
  if (consultas) consultas.onclick = abrirConsultasWindsor;
  const campanasBtn = document.getElementById('btnCampanas');
  if (campanasBtn) campanasBtn.onclick = abrirCampanas;
  const metaVivo = document.getElementById('btnMetaVivo');
  if (metaVivo) metaVivo.onclick = traerMetaEnVivo;
  const anuncios = document.getElementById('btnAnuncios');
  if (anuncios) anuncios.onclick = traerAnunciosMeta;
  const reporte = document.getElementById('btnReporteSemanal');
  if (reporte) reporte.onclick = descargarReporteSemanal;
  const tablaFlyer = document.getElementById('btnTablaFlyer');
  if (tablaFlyer) tablaFlyer.onclick = descargarFlyerPdf;
  const tablaXlsx = document.getElementById('btnTablaXlsx');
  if (tablaXlsx) tablaXlsx.onclick = descargarTablaXlsx;
  const tablaCsv = document.getElementById('btnTablaCsv');
  if (tablaCsv) tablaCsv.onclick = descargarTablaCsv;
  wireAcciones();
}

// Logo de Taquión (PNG blanco, 640 x 168) para los exportes. Si no se puede leer, el archivo sale igual, sin logo.
let logoTaquion;
async function cargarLogoTaquion(){
  if (logoTaquion !== undefined) return logoTaquion;
  try {
    const r = await fetch('assets/logo-taquion-blanco.png');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    logoTaquion = { buffer: new Uint8Array(await r.arrayBuffer()), ancho: 640, alto: 168 };
  } catch (_) { logoTaquion = null; }
  return logoTaquion;
}
// ExcelJS (con estilos) se carga recién al exportar; el resto del CRM no lo necesita.
function cargarExcelJS(){
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return new Promise((ok, mal) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
    sc.onload = () => (window.ExcelJS ? ok(window.ExcelJS) : mal(new Error('la librería de Excel no quedó disponible')));
    sc.onerror = () => mal(new Error('no se pudo cargar la librería de Excel (¿hay conexión?)'));
    document.head.appendChild(sc);
  });
}
function cargarJsPDF(){
  if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  return new Promise((ok, mal) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    sc.onload = () => (window.jspdf && window.jspdf.jsPDF ? ok(window.jspdf.jsPDF) : mal(new Error('la librería de PDF no quedó disponible')));
    sc.onerror = () => mal(new Error('no se pudo cargar la librería de PDF (¿hay conexión?)'));
    document.head.appendChild(sc);
  });
}
async function descargarFlyerPdf(){
  const fc = state.flyerControl;
  if (!fc || !fc.filas.length) return;
  const estado = document.getElementById('tablaXlsxEstado'), boton = document.getElementById('btnTablaFlyer');
  const poner = (tipo, texto) => { if (estado) { estado.textContent = texto; estado.style.color = tipo === 'error' ? 'var(--danger)' : tipo === 'ok' ? '#5fd39a' : ''; } };
  if (boton) boton.disabled = true;
  poner('info', 'Armando el flyer…');
  try {
    const jsPDF = await cargarJsPDF();
    const cliente = (state.clientes.find(c => c.id === state.clienteId) || {}).nombre || '';
    const datos = datosFlyer({ cliente, columnas: fc.columnas, filas: fc.filas, desde: fc.desde, hasta: fc.hasta, generado: fmtDia(hoyAR()), marketing: esMarketing(), logo: await cargarLogoTaquion() });
    const doc = armarFlyerPdf(jsPDF, datos);
    const nombre = nombreArchivoFlyer(cliente, state.fechaDesde || '', state.fechaHasta || '');
    doc.save(nombre);
    poner('ok', `Listo: se descargó "${nombre}".`);
  } catch (err) {
    poner('error', 'No se pudo armar el flyer: ' + err.message);
  }
  if (boton) boton.disabled = false;
}
async function descargarTablaXlsx(){
  const tc = state.tablaControl;
  if (!tc || !tc.filas.length) return;
  const estado = document.getElementById('tablaXlsxEstado'), boton = document.getElementById('btnTablaXlsx');
  const poner = (tipo, texto) => { if (estado) { estado.textContent = texto; estado.style.color = tipo === 'error' ? 'var(--danger)' : tipo === 'ok' ? '#5fd39a' : ''; } };
  if (boton) boton.disabled = true;
  poner('info', 'Armando el Excel…');
  try {
    const ExcelJS = await cargarExcelJS();
    const cliente = (state.clientes.find(c => c.id === state.clienteId) || {}).nombre || '';
    const libro = armarLibroTabla(ExcelJS, { cliente, columnas: tc.columnas, filas: tc.filas, desde: tc.desde, hasta: tc.hasta, comunidad: tc.comunidad, canal: tc.canal, generado: fmtDia(hoyAR()), logo: await cargarLogoTaquion() });
    const buffer = await libro.xlsx.writeBuffer();
    const nombre = nombreArchivoTabla(cliente, state.fechaDesde || '', state.fechaHasta || '', 'xlsx');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    poner('ok', `Listo: se descargó "${nombre}".`);
  } catch (err) {
    poner('error', 'No se pudo armar el Excel: ' + err.message);
  }
  if (boton) boton.disabled = false;
}
function descargarTablaCsv(){
  const tc = state.tablaControl;
  if (!tc || !tc.filas.length) return;
  const cliente = (state.clientes.find(c => c.id === state.clienteId) || {}).nombre || '';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csvTabla(tc.encabezados, tc.filas, cliente)], { type: 'text/csv;charset=utf-8' }));
  a.download = nombreArchivoTabla(cliente, state.fechaDesde || '', state.fechaHasta || '');
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ================= "Traer de Meta ahora": consulta a Windsor en vivo para el rango elegido (db/027) ================= */
async function traerMetaEnVivo(){
  const estado = document.getElementById('metaVivoEstado');
  const boton = document.getElementById('btnMetaVivo');
  const v = validarRangoMetaVivo(state.fechaDesde, state.fechaHasta, hoyAR());
  if (!v.ok) { state.metaVivo = { tipo: 'error', texto: v.error }; if (estado) { estado.textContent = v.error; estado.style.color = 'var(--danger)'; } return; }
  if (boton) boton.disabled = true;
  if (estado) { estado.style.color = ''; estado.textContent = `Consultando Windsor del ${fmtDia(v.desde)} al ${fmtDia(v.hasta)}${v.porDefecto ? ' (últimos 7 días, porque no elegiste fechas)' : ''}… puede tardar hasta 1 minuto.`; }
  try {
    const { data, error } = await supabase.functions.invoke('meta-en-vivo', { body: { desde: v.desde, hasta: v.hasta } });
    if (error) {
      let mensaje = error.message || 'No se pudo consultar a Windsor';
      try { const j = await error.context.json(); if (j && j.error) mensaje = j.error; } catch (_) { /* sin detalle */ }
      throw new Error(mensaje);
    }
    const r = data || {};
    state.metaVivo = { tipo: 'ok', texto: `Listo: Windsor devolvió ${fmtInt(r.filas_windsor)} filas del ${fmtDia(r.desde)} al ${fmtDia(r.hasta)} y se actualizaron ${fmtInt(r.registros_escritos)} registros` +
      (r.filas_excluidas ? ` · no cuenta por regla: ${fmtInt(r.filas_excluidas)} filas, ${fmtMoney(r.gasto_excluido)}` : '') +
      (r.registros_borrados ? ` · se quitaron ${fmtInt(r.registros_borrados)} registros que ya no corresponden` : '') +
      (r.clics_enlace_omitidos ? ' · atención: Windsor no devolvió los clics en el enlace (revisá el nombre del campo actions_link_click); el resto se guardó igual' : '') +
      (r.filas_sin_comunidad ? ` · atención: ${fmtInt(r.filas_sin_comunidad)} filas de una campaña mapeada no tienen comunidad (${fmtMoney(r.gasto_sin_comunidad)})` : '') + '.' };
  } catch (err) {
    state.metaVivo = { tipo: 'error', texto: 'No se pudo traer de Meta: ' + err.message };
  }
  renderAll();
}

/* ================= "Traer anuncios de Meta": consulta a Windsor por anuncio para el rango elegido (db/040, función meta-anuncios) ================= */
async function traerAnunciosMeta(){
  const estado = document.getElementById('anunciosEstado');
  const boton = document.getElementById('btnAnuncios');
  const v = validarRangoMetaVivo(state.fechaDesde, state.fechaHasta, hoyAR());
  if (!v.ok) { state.anunciosMeta = { tipo: 'error', texto: v.error }; if (estado) { estado.textContent = v.error; estado.style.color = 'var(--danger)'; } return; }
  if (boton) boton.disabled = true;
  if (estado) { estado.style.color = ''; estado.textContent = `Consultando Windsor por anuncio, del ${fmtDia(v.desde)} al ${fmtDia(v.hasta)}${v.porDefecto ? ' (últimos 7 días, porque no elegiste fechas)' : ''}… puede tardar hasta 1 minuto.`; }
  try {
    const { data, error } = await supabase.functions.invoke('meta-anuncios', { body: { desde: v.desde, hasta: v.hasta } });
    if (error) {
      let mensaje = error.message || 'No se pudo consultar a Windsor';
      try { const j = await error.context.json(); if (j && j.error) mensaje = j.error; } catch (_) { /* sin detalle */ }
      throw new Error(mensaje);
    }
    const r = data || {};
    state.anunciosMeta = { tipo: 'ok', texto: `Listo: del ${fmtDia(r.desde)} al ${fmtDia(r.hasta)} se guardaron ${fmtInt(r.registros_escritos)} registros por anuncio` +
      (r.clics_enlace_omitidos ? ' · atención: Windsor no devolvió los clics en el enlace; el resto se guardó igual' : '') +
      (r.filas_sin_anuncio ? ` · atención: ${fmtInt(r.filas_sin_anuncio)} filas no traían el identificador del anuncio y no se guardaron` : '') +
      (r.filas_sin_comunidad ? ` · atención: ${fmtInt(r.filas_sin_comunidad)} filas de una campaña mapeada no tienen comunidad (${fmtMoney(r.gasto_sin_comunidad)})` : '') + '.' };
  } catch (err) {
    state.anunciosMeta = { tipo: 'error', texto: 'No se pudo traer los anuncios de Meta: ' + err.message };
  }
  renderAll();
}

/* REPORTE-SEMANAL:INICIO */
// Reporte semanal (PR #75, db/044): los números los calcula el CRM (reporte_semanal); el panel solo los ordena y los baja como Excel.
// Misma lógica que el flujo de n8n del lunes (docs/n8n/reporte-semanal.workflow.json): por defecto la última semana COMPLETA (lunes a domingo, Argentina).
// Funciones puras (se prueban en tests/panel-reporte-semanal.test.mjs).
function semanaReporte(hoy, desdeElegido, hastaElegido){
  const pad = (n) => String(n).padStart(2, '0');
  const f = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  let desde = desdeElegido, hasta = hastaElegido;
  if (!desde || !hasta) {
    const h = new Date(Date.UTC(+hoy.slice(0, 4), +hoy.slice(5, 7) - 1, +hoy.slice(8, 10)));
    const dow = (h.getUTCDay() + 6) % 7;                 // 0 = lunes
    const domingo = new Date(h); domingo.setUTCDate(h.getUTCDate() - dow - 1);
    const lunes = new Date(domingo); lunes.setUTCDate(domingo.getUTCDate() - 6);
    desde = f(lunes); hasta = f(domingo);
  }
  // La versión es el número de semana ISO de la fecha "hasta": un reporte nuevo nunca pisa a uno anterior.
  const t = new Date(Date.UTC(+hasta.slice(0, 4), +hasta.slice(5, 7) - 1, +hasta.slice(8, 10)));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const semana = Math.ceil((((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 86400000) + 1) / 7);
  return { desde, hasta, semana, version: 'V' + semana };
}
function nombreArchivoReporte(cliente, sem){
  const limpio = String(cliente || 'cliente').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
  return `Reporte semanal ${limpio} ${sem.desde} a ${sem.hasta} ${sem.version}.xlsx`;
}
// Semáforos del reporte (PR #92): texto Verde / Amarillo / Rojo / Revisar / Sin datos, para quien solo abre el archivo. Mismos umbrales que las columnas
// de la tabla (cobertura: más de 60 % verde, 35 a 60 amarillo, menos de 35 rojo, más de 100 revisar, menos de 20 chats sin datos;
// frescura: hasta 7 días verde, 8 a 14 amarillo, más de 14 rojo, sin cargas sin datos). CRR y triaje no llevan color hasta tener 3 o 4 semanas de fotos.
// El flujo de n8n usa la misma lógica (docs/n8n/reporte-semanal.workflow.json): una prueba verifica que den igual.
function semaforoCoberturaReporte(conversaciones, entradas){
  const c = Number(conversaciones) || 0, e = Number(entradas) || 0;
  if (c < 20) return 'Sin datos';
  const p = e / c * 100;
  return p > 100 ? 'Revisar' : p > 60 ? 'Verde' : p >= 35 ? 'Amarillo' : 'Rojo';
}
function semaforoFrescuraReporte(dias){
  if (dias === null || dias === undefined || dias === '') return 'Sin datos';
  const d = Number(dias);
  return d <= 7 ? 'Verde' : d <= 14 ? 'Amarillo' : 'Rojo';
}
function estadoGeneralReporte(a, b){
  const grav = { Rojo: 4, Revisar: 3, Amarillo: 2, Verde: 1 };
  const con = [a, b].filter((x) => grav[x]);
  return con.length ? con.reduce((x, y) => (grav[y] > grav[x] ? y : x)) : 'Sin datos';
}
function filasReporte(filas, sem){
  const num = (v) => (v === null || v === undefined || v === '' ? '' : Number(v));
  const dia = (v) => (v ? String(v).slice(0, 10) : '');
  return (filas || []).map((r) => ({
    'Semana': sem.version, 'Desde': sem.desde, 'Hasta': sem.hasta, 'Comunidad': r.comunidad,
    'Inversión': num(r.inversion), 'Chats de Meta': num(r.conversaciones), 'Clics en el enlace': num(r.clics_enlace),
    'Entradas al flow': num(r.entradas), 'Cobertura (%)': num(r.cobertura_pct), 'Costo por entrada': num(r.costo_por_entrada),
    'Última carga de miembros': dia(r.ultima_carga), 'Días sin carga': num(r.dias_sin_carga),
    'Miembros: desde': dia(r.miembros_desde), 'Miembros: hasta': dia(r.miembros_hasta),
    'Miembros al inicio': num(r.miembros_inicio), 'Nuevos': num(r.nuevos), 'Bajas': num(r.bajas), 'Miembros al final': num(r.miembros_fin),
    'CRR (%)': num(r.crr_pct), 'Churn (%)': num(r.churn_pct), 'Las cargas cuadran': r.cuadra === null || r.cuadra === undefined ? '' : (r.cuadra ? 'Sí' : 'No'),
    'Inversión del intervalo': num(r.inversion_intervalo), 'Entradas del intervalo': num(r.entradas_intervalo),
    'Costo por miembro nuevo': num(r.cpmn), 'Tasa de triaje (%)': num(r.triaje_pct),
    'Semáforo cobertura': semaforoCoberturaReporte(r.conversaciones, r.entradas), 'Semáforo frescura': semaforoFrescuraReporte(r.dias_sin_carga),
    'Estado general': estadoGeneralReporte(semaforoCoberturaReporte(r.conversaciones, r.entradas), semaforoFrescuraReporte(r.dias_sin_carga)),
  }));
}
/* REPORTE-SEMANAL:FIN */
async function descargarReporteSemanal(){
  const estado = document.getElementById('reporteEstado');
  const boton = document.getElementById('btnReporteSemanal');
  const sem = semanaReporte(hoyAR(), state.fechaDesde || '', state.fechaHasta || '');
  const poner = (tipo, texto) => { state.reporteSemanal = { tipo, texto }; if (estado) { estado.textContent = texto; estado.style.color = tipo === 'error' ? 'var(--danger)' : tipo === 'ok' ? '#5fd39a' : ''; } };
  if (boton) boton.disabled = true;
  poner('info', `Armando el reporte del ${fmtDia(sem.desde)} al ${fmtDia(sem.hasta)}…`);
  try {
    const { data, error } = await supabase.rpc('reporte_semanal', { p_cliente: state.clienteId, p_desde: sem.desde, p_hasta: sem.hasta });
    if (error) throw new Error(error.message);
    if (!data || !data.length) throw new Error('El CRM no devolvió datos para ese período (¿está aplicada la migración db/044 y tenés rol Marketing?)');
    const mod = await import('https://esm.sh/xlsx@0.18.5');
    const XLSX = mod.default || mod;
    const hoja = XLSX.utils.json_to_sheet(filasReporte(data, sem));
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Resumen');
    const cliente = (state.clientes.find(c => c.id === state.clienteId) || {}).nombre;
    const archivo = nombreArchivoReporte(cliente, sem);
    XLSX.writeFile(libro, archivo);
    poner('ok', `Listo: se descargó "${archivo}". Lo que el CRM no pudo calcular figura vacío.`);
  } catch (err) {
    poner('error', 'No se pudo armar el reporte: ' + err.message);
  }
  if (boton) boton.disabled = false;
}

/* CAMPANAS:INICIO */
// Sección "Campañas" (db/026): todas las campañas y conjuntos que llegan de Windsor, y desde acá se elige cuáles cuentan para las métricas.
// Una campaña nueva aparece "Sin asignar" y NO suma hasta que se la clasifica. Funciones puras (se prueban en tests/panel-campanas.test.mjs).
const estadoCampana = (f) => f.regla_id == null ? 'sin_asignar' : (f.cuenta ? 'cuenta' : 'no_cuenta');
const ETIQUETA_ESTADO_CAMPANA = { cuenta: 'Cuenta', no_cuenta: 'No cuenta', sin_asignar: 'Sin asignar', mixto: 'Mixto' };
const normTexto = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Agrupa las filas (una por campaña y conjunto) por campaña. Un grupo es "mixto" si sus conjuntos no comparten estado y destino.
function agruparCampanas(filas){
  const mapa = new Map();
  for (const f of filas) {
    if (!mapa.has(f.campana)) mapa.set(f.campana, { campana: f.campana, filas: [], gasto: 0, conversaciones: 0, clics: 0, impresiones: 0, desde: f.desde, hasta: f.hasta });
    const g = mapa.get(f.campana);
    g.filas.push(f);
    g.gasto += Number(f.gasto) || 0; g.conversaciones += Number(f.conversaciones) || 0; g.clics += Number(f.clics) || 0; g.impresiones += Number(f.impresiones) || 0;
    if (f.desde && (!g.desde || f.desde < g.desde)) g.desde = f.desde;
    if (f.hasta && (!g.hasta || f.hasta > g.hasta)) g.hasta = f.hasta;
  }
  const grupos = [...mapa.values()];
  for (const g of grupos) {
    const claves = new Set(g.filas.map((f) => estadoCampana(f) + '|' + (f.comunidad_id || '')));
    g.estado = claves.size === 1 ? estadoCampana(g.filas[0]) : 'mixto';
    g.gasto = Math.round(g.gasto * 100) / 100;
  }
  return grupos.sort((a, b) => b.gasto - a.gasto || a.campana.localeCompare(b.campana));
}
// Totales por estado, contados por conjunto (cada fila es un conjunto de anuncios).
function resumenCampanas(filas){
  const r = { cuenta: { n: 0, gasto: 0 }, no_cuenta: { n: 0, gasto: 0 }, sin_asignar: { n: 0, gasto: 0 }, total: { n: 0, gasto: 0 } };
  for (const f of filas) {
    const e = r[estadoCampana(f)]; const g = Number(f.gasto) || 0;
    e.n++; e.gasto += g; r.total.n++; r.total.gasto += g;
  }
  for (const k of Object.keys(r)) r[k].gasto = Math.round(r[k].gasto * 100) / 100;
  return r;
}
// Filtros: estado ('todos' | cuenta | no_cuenta | sin_asignar), cliente ('' | 'sin' | id de cliente) y texto (campaña o conjunto).
function filtrarCampanas(grupos, { estado = 'todos', cliente = '', texto = '' } = {}){
  const q = normTexto(texto);
  const cumple = (f, g) => {
    if (estado !== 'todos' && estadoCampana(f) !== estado) return false;
    if (cliente === 'sin' && f.regla_id != null) return false;
    if (cliente && cliente !== 'sin' && f.cliente_id !== cliente) return false;
    if (q && !normTexto(g.campana).includes(q) && !normTexto(f.adset).includes(q)) return false;
    return true;
  };
  return grupos.map((g) => ({ ...g, filas: g.filas.filter((f) => cumple(f, g)) })).filter((g) => g.filas.length);
}
// Valor del selector de destino de una fila o grupo, y su traducción a la acción que se guarda.
// Una regla "cuenta" sin comunidad es una campaña global del cliente (db/034): el prospecto elige su comunidad dentro del flow.
const valorDestinoCampana = (f) => { const e = estadoCampana(f); return e === 'cuenta' ? (f.comunidad_id ? 'c:' + f.comunidad_id : 'g:' + f.cliente_id) : e === 'no_cuenta' ? 'no' : 'sin'; };
function interpretarDestinoCampana(valor){
  if (valor === 'sin') return { accion: 'sin_asignar', comunidad: null };
  if (valor === 'no') return { accion: 'no_cuenta', comunidad: null };
  if (typeof valor === 'string' && valor.startsWith('c:') && valor.length > 2) return { accion: 'cuenta', comunidad: valor.slice(2) };
  if (typeof valor === 'string' && valor.startsWith('g:') && valor.length > 2) return { accion: 'cuenta_global', comunidad: null, cliente: valor.slice(2) };
  return null;
}
// A qué cliente pertenece una campaña: por el nombre (la campaña nombra al cliente, por ejemplo ..._CORTADO_EN_JARRITO_...) o porque ya tiene una regla de ese cliente.
// Todas las campañas de Windsor llegan juntas (la cuenta publicitaria es una sola y tiene campañas de muchos clientes de Taquion): acá se separan.
const claveTexto = (s) => ' ' + String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const claveCliente = (c) => claveTexto((c && (c.slug || c.nombre)) || '');
function perteneceAlCliente(f, cliente){
  if (!cliente) return true;
  if (f.cliente_id && f.cliente_id === cliente.id) return true;
  const k = claveCliente(cliente);
  return k.trim().length > 0 && claveTexto(f.campana).includes(k);
}
const filasDelCliente = (filas, cliente) => (cliente ? (filas || []).filter((f) => perteneceAlCliente(f, cliente)) : (filas || []));
/* CAMPANAS:FIN */

/* ================= Botón "Campañas": qué campañas de Meta cuentan (pantalla completa) ================= */
// EXCEPCIÓN (decisión del usuario, 2026-10-20): sin clave y antes del SSO (db/026). Cada cambio queda en el historial con el nombre de quien lo hizo.
const CLAVE_NOMBRE_CAMPANAS = 'crm_v2_campanas_nombre';
function cerrarCampanas(){
  const m = document.getElementById('modalCampanas');
  if (m) m.remove();
  document.body.style.overflow = '';
  if (window.__campanasEsc) { document.removeEventListener('keydown', window.__campanasEsc); window.__campanasEsc = null; }
}
async function abrirCampanas(){
  cerrarCampanas();
  const clientes = state.clientes || [];
  let comunidades = [];
  try {
    const { data, error } = await supabase.from('comunidad').select('id,nombre,cliente_id,oculta').order('nombre');
    if (error) throw error;
    comunidades = (data || []).filter(c => !c.oculta);
  } catch (err) { alert('No se pudieron leer las comunidades: ' + err.message); return; }
  let por = '';
  try { por = localStorage.getItem(CLAVE_NOMBRE_CAMPANAS) || ''; } catch (_) { /* sin almacenamiento */ }

  const cont = document.createElement('div');
  cont.id = 'modalCampanas'; cont.className = 'modal-full';
  cont.setAttribute('role', 'dialog'); cont.setAttribute('aria-modal', 'true'); cont.setAttribute('aria-label', 'Campañas de Meta');
  cont.innerHTML = `<div class="modal-full-head">
      <div><h2>Campañas de Meta</h2><div class="sub">Elegí cuáles cuentan para las métricas, por cliente. Una campaña nueva aparece "Sin asignar" y no suma hasta que la clasifiques.</div></div>
      <div class="modal-full-acciones">
        <label style="display:flex; flex-direction:column; gap:2px; font-size:10.5px; color:var(--text-faint)">Cambios hechos por<input type="text" id="cpPor" value="${esc(por)}" placeholder="Tu nombre" style="width:150px; background:var(--panel-raised); border:1px solid var(--border-strong); color:#fff; font-size:12px; padding:6px 8px; border-radius:var(--r-in)"></label>
        <button type="button" class="btn" id="cpRecalcular" title="Recalcula ya las métricas de Meta con lo que elegiste (si no, se recalcula sola con la actualización diaria)">Recalcular ahora</button>
        <button type="button" class="btn" id="cpActualizar">Actualizar</button>
        <button type="button" class="btn" id="btnCampanasCerrar">Cerrar ✕</button>
      </div>
    </div>
    <div class="modal-full-cuerpo" id="cuerpoCampanas">Cargando…</div>`;
  document.body.appendChild(cont);
  document.body.style.overflow = 'hidden';

  const el = (id) => document.getElementById(id);
  let filas = [], dias = 90, estado = 'todos', cliente = state.clienteId || '', texto = '', aviso = '', hayCambios = false;
  const abiertas = new Set();
  const nombrePor = () => { const v = el('cpPor') ? el('cpPor').value.trim() : ''; try { localStorage.setItem(CLAVE_NOMBRE_CAMPANAS, v); } catch (_) { /* sin almacenamiento */ } return v; };

  const opcionesDestino = (valorActual, conMixto) => {
    // Con un cliente elegido solo se ofrecen sus destinos (más el que ya tenga la fila, para no esconderlo).
    const visibles = clientes.filter((c) => !cliente || cliente === 'sin' || c.id === cliente || valorActual === 'g:' + c.id || comunidades.some((x) => x.cliente_id === c.id && valorActual === 'c:' + x.id));
    const grupos = visibles.map((c) => {
      const cs = comunidades.filter((x) => x.cliente_id === c.id);
      return `<optgroup label="Campaña global · ${esc(c.nombre)}"><option value="g:${c.id}" ${valorActual === 'g:' + c.id ? 'selected' : ''}>Global · ${esc(c.nombre)} (sin comunidad)</option></optgroup>` +
        (cs.length ? `<optgroup label="Solo si apunta a una comunidad · ${esc(c.nombre)}">${cs.map((x) => `<option value="c:${x.id}" ${valorActual === 'c:' + x.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</optgroup>` : '');
    }).join('');
    return (conMixto ? '<option value="" selected disabled>Mixto: ver conjuntos</option>' : '') +
      `<option value="sin" ${valorActual === 'sin' ? 'selected' : ''}>Sin asignar (no suma)</option>` +
      `<option value="no" ${valorActual === 'no' ? 'selected' : ''}>No cuenta (no suma)</option>` + grupos;
  };
  const pastilla = (e) => `<span class="est ${e === 'cuenta' ? 'ok' : e === 'no_cuenta' ? 'mal' : 'medio'}">${esc(ETIQUETA_ESTADO_CAMPANA[e])}</span>`;

  const pintar = () => {
    const cuerpo = el('cuerpoCampanas'); if (!cuerpo) return;
    const clienteElegido = clientes.find((c) => c.id === cliente) || null;
    const filasAlcance = filasDelCliente(filas, clienteElegido);
    const ocultas = filas.length - filasAlcance.length;
    const res = resumenCampanas(filasAlcance);
    const grupos = filtrarCampanas(agruparCampanas(filasAlcance), { estado, texto });
    const tarjeta = (t, x) => `<div class="kpi"><div class="v" style="font-size:16px">${fmtMoney(x.gasto)}</div><div class="l">${esc(t)}</div><div class="sub" style="margin-top:4px">${fmtInt(x.n)} conjuntos</div></div>`;
    const chips = [['todos', 'Todas'], ['cuenta', 'Cuentan'], ['no_cuenta', 'No cuentan'], ['sin_asignar', 'Sin asignar']].map(([k, t]) => {
      const n = k === 'todos' ? res.total.n : res[k].n;
      return `<button type="button" class="chip ${estado === k ? 'on' : ''}" data-cp-estado="${k}">${t} <span class="n">${n}</span></button>`;
    }).join('');
    const filasHtml = grupos.map((g) => {
      const conjuntos = g.filas.filter((f) => f.adset);
      const unico = g.filas.length === 1 && !g.filas[0].adset;
      const abierto = abiertas.has(g.campana);
      const valorGrupo = g.estado === 'mixto' ? '' : valorDestinoCampana(g.filas[0]);
      const fila = `<tr style="background:var(--panel-raised)">
        <td>${conjuntos.length ? `<button type="button" class="btn btn-mini" data-cp-abrir="${esc(g.campana)}" aria-expanded="${abierto}">${abierto ? '▾' : '▸'} ${conjuntos.length}</button>` : ''}</td>
        <td style="font-weight:700; word-break:break-word">${esc(g.campana)}<div class="sub" style="margin:2px 0 0; font-weight:400">${conjuntos.length ? conjuntos.length + ' conjuntos' : 'sin conjuntos'} · ${esc(fmtDia(g.desde))} → ${esc(fmtDia(g.hasta))}</div></td>
        <td class="mono">${fmtMoney(g.gasto)}</td><td class="mono">${fmtInt(g.conversaciones)}</td><td class="mono">${fmtInt(g.clics)}</td>
        <td>${pastilla(g.estado)}</td>
        <td><select class="cp-destino" data-campana="${esc(g.campana)}" data-adset="" title="${conjuntos.length ? 'Aplica a toda la campaña; los conjuntos con regla propia la conservan' : ''}">${opcionesDestino(valorGrupo, g.estado === 'mixto')}</select></td>
      </tr>`;
      const hijos = abierto ? conjuntos.map((f) => `<tr>
        <td></td><td style="padding-left:26px; word-break:break-word; color:var(--text-muted)">${esc(f.adset)}</td>
        <td class="mono">${fmtMoney(f.gasto)}</td><td class="mono">${fmtInt(f.conversaciones)}</td><td class="mono">${fmtInt(f.clics)}</td>
        <td>${pastilla(estadoCampana(f))}${f.alcance === 'campana' ? '<div class="sub" style="margin:2px 0 0">por la campaña</div>' : ''}${f.motivo && !f.cuenta ? `<div class="sub" style="margin:2px 0 0" title="${esc(f.motivo)}">${esc(f.motivo.slice(0, 60))}${f.motivo.length > 60 ? '…' : ''}</div>` : ''}</td>
        <td><select class="cp-destino" data-campana="${esc(f.campana)}" data-adset="${esc(f.adset)}">${opcionesDestino(valorDestinoCampana(f), false)}</select></td>
      </tr>`).join('') : '';
      return fila + hijos;
    }).join('');

    cuerpo.innerHTML = `
      <div class="kpi-grid" style="margin-bottom:12px">${tarjeta('Cuentan', res.cuenta)}${tarjeta('No cuentan', res.no_cuenta)}${tarjeta('Sin asignar', res.sin_asignar)}${tarjeta('Total de los últimos ' + dias + ' días', res.total)}</div>
      ${aviso ? `<div class="sub" style="color:${hayCambios ? 'var(--warn)' : '#5fd39a'}; margin-bottom:10px">${esc(aviso)}</div>` : ''}
      <div class="filters" style="align-items:flex-end; margin-bottom:10px">
        <label>Período<select id="cpDias">${[30, 60, 90, 180, 365].map((d) => `<option value="${d}" ${d === dias ? 'selected' : ''}>Últimos ${d} días</option>`).join('')}</select></label>
        <label>Cliente<select id="cpCliente"><option value="">Todos los clientes</option>${clientes.map((c) => `<option value="${c.id}" ${cliente === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>
        <label>Buscar<input type="search" id="cpTexto" value="${esc(texto)}" placeholder="Campaña o conjunto" style="width:240px"></label>
      </div>
      <div class="sub" style="margin:0 0 10px">${clienteElegido
        ? `Se muestran las campañas de <b>${esc(clienteElegido.nombre)}</b>: las que nombran al cliente o ya tienen una regla suya.${ocultas ? ` Hay ${fmtInt(ocultas)} conjuntos de otros clientes de Taquion ocultos: elegí "Todos los clientes" para verlos.` : ''}`
        : 'Se muestran las campañas de todos los clientes de la cuenta de Windsor, incluidas las que no son de ningún cliente del CRM.'}</div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px">${chips}</div>
      <div class="tbl-wrap"><table><thead><tr><th></th><th>Campaña / conjunto</th><th>Gasto</th><th>Conversaciones</th><th>Clics</th><th>Estado</th><th>Destino</th></tr></thead>
        <tbody>${filasHtml || '<tr class="empty-row"><td colspan="7">No hay campañas para este filtro.</td></tr>'}</tbody></table></div>
      <div class="sub" style="margin-top:10px">Lo que no tiene regla (Sin asignar) no suma. "No cuenta" conserva la regla y su gasto se registra en Consultas. Cada cambio queda en el historial con tu nombre.</div>
      <div class="sub" style="margin-top:6px"><b>Campañas globales</b> (el prospecto elige su comunidad dentro del flow): asignalas a <b>Global · cliente</b>. Su gasto queda a nivel cliente, en la fila "Campañas globales (sin comunidad)" de Control_Comunidades, y cuenta en los totales, pero no se suma a ninguna comunidad. <b>No las asignes a "(general)"</b>: esa es una comunidad real (el grupo y el bot que dispara los triggers). "Solo si apunta a una comunidad" es para anuncios dirigidos a un barrio concreto.</div>`;

    cuerpo.querySelectorAll('[data-cp-estado]').forEach((b) => { b.onclick = () => { estado = b.dataset.cpEstado; pintar(); }; });
    cuerpo.querySelectorAll('[data-cp-abrir]').forEach((b) => { b.onclick = () => { const k = b.dataset.cpAbrir; if (abiertas.has(k)) abiertas.delete(k); else abiertas.add(k); pintar(); }; });
    el('cpDias').onchange = () => { dias = Number(el('cpDias').value); cargar(); };
    el('cpCliente').onchange = () => { cliente = el('cpCliente').value; pintar(); };
    el('cpTexto').oninput = () => { texto = el('cpTexto').value; const pos = el('cpTexto').selectionStart; pintar(); const t = el('cpTexto'); t.focus(); t.setSelectionRange(pos, pos); };
    cuerpo.querySelectorAll('.cp-destino').forEach((s) => { s.onchange = () => guardar(s); });
  };

  const cargar = async () => {
    const cuerpo = el('cuerpoCampanas'); if (!cuerpo) return;
    try {
      const { data, error } = await supabase.rpc('campanas_windsor', { p_dias: dias });
      if (error) throw error;
      filas = data || []; pintar();
    } catch (err) { cuerpo.innerHTML = `<span style="color:var(--danger)">No se pudieron cargar las campañas: ${esc(err.message)}</span>`; }
  };
  const guardar = async (sel) => {
    const accion = interpretarDestinoCampana(sel.value);
    if (!accion) return;
    sel.disabled = true;
    const { error } = await supabase.rpc('guardar_regla_campana', {
      p_campana: sel.dataset.campana, p_adset: sel.dataset.adset || null, p_accion: accion.accion, p_comunidad: accion.comunidad, p_motivo: null, p_por: nombrePor() || null, p_cliente: accion.cliente || null,
    });
    if (error) { aviso = 'No se pudo guardar: ' + error.message; hayCambios = false; await cargar(); return; }
    hayCambios = true; aviso = 'Guardado. Tocá "Recalcular ahora" para ver el efecto en las métricas, o se aplica solo con la actualización diaria.';
    await cargar();
  };

  el('btnCampanasCerrar').onclick = cerrarCampanas;
  el('cpActualizar').onclick = cargar;
  el('cpRecalcular').onclick = async () => {
    el('cpRecalcular').disabled = true; aviso = 'Recalculando…'; hayCambios = false; pintar();
    const { data, error } = await supabase.rpc('recalcular_meta_windsor', { p_por: nombrePor() || null });
    el('cpRecalcular').disabled = false;
    if (error) { aviso = 'No se pudo recalcular: ' + error.message; hayCambios = true; return pintar(); }
    const r = (data && data[0]) || {};
    aviso = `Listo: se recalcularon las métricas de Meta (${fmtInt(r.registros_escritos)} registros). Los cambios ya se ven en Control_Comunidades y Overview.`;
    hayCambios = false; await cargar();
  };
  window.__campanasEsc = (ev) => { if (ev.key === 'Escape') cerrarCampanas(); };
  document.addEventListener('keydown', window.__campanasEsc);
  await cargar();
}

/* ================= Botón "Consultas": trazabilidad de Windsor (pantalla completa) ================= */
const TIPOS_CONSULTA = {
  entrega:    { etiqueta: 'Entrega de Windsor', ayuda: 'Windsor escribió o reemplazó filas en la base' },
  conversion: { etiqueta: 'Conversión',         ayuda: 'Se pasó lo recibido a las métricas por comunidad' },
  programada: { etiqueta: 'Programada',         ayuda: 'Trabajo diario automático (pg_cron)' },
  csv:        { etiqueta: 'CSV manual',         ayuda: 'Importación manual desde un archivo' },
  campanas:   { etiqueta: 'Campañas',          ayuda: 'Cambios al mapeo de campañas hechos desde el panel' },
  carga_miembros: { etiqueta: 'Carga de miembros', ayuda: 'Se cargó la lista de miembros de un grupo' },
};
const fmtFechaAR = (d) => d ? new Date(d).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
function haceCuantoConsulta(d){
  if (!d) return 'nunca';
  const min = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (min < 1) return 'hace instantes';
  if (min < 60) return `hace ${min} min`;
  if (min < 48 * 60) return `hace ${Math.round(min / 60)} h`;
  return `hace ${Math.round(min / 1440)} días`;
}
const claseEstado = (e) => (e === 'ok' || e === 'succeeded') ? 'ok' : (e === 'error' || e === 'failed') ? 'mal' : 'medio';
const textoEstado = (e) => ({ ok: 'Correcto', succeeded: 'Correcto', error: 'Con error', failed: 'Con error', running: 'En curso', starting: 'Iniciando' }[e] || e);

// Contenido del modal. Función pura: recibe las filas de consultas_windsor y el filtro elegido.
function renderConsultasWindsor(filas, filtro){
  const ultimo = (tipo) => filas.find(f => f.tipo === tipo);
  const errores = filas.filter(f => claseEstado(f.estado) === 'mal').length;
  const tarjeta = (titulo, f, extra) => `<div class="kpi"><div class="v" style="font-size:15px">${f ? esc(haceCuantoConsulta(f.ocurrio_en)) : 'sin registros'}</div>
      <div class="l">${esc(titulo)}</div><div class="sub" style="margin-top:4px">${f ? esc(fmtFechaAR(f.ocurrio_en)) : ''}${extra ? ' · ' + esc(extra) : ''}</div></div>`;
  const resumen = `<div class="kpi-grid" style="margin-bottom:14px">
      ${tarjeta('Última entrega de Windsor', ultimo('entrega'), ultimo('entrega') ? fmtInt(ultimo('entrega').filas_origen) + ' filas' : '')}
      ${tarjeta('Última conversión a métricas', ultimo('conversion'), ultimo('conversion') ? fmtInt(ultimo('conversion').registros_escritos) + ' registros' : '')}
      ${tarjeta('Último trabajo programado', ultimo('programada'), ultimo('programada') ? textoEstado(ultimo('programada').estado) : '')}
      <div class="kpi"><div class="v" style="font-size:15px;${errores ? 'color:var(--danger)' : ''}">${errores}</div><div class="l">Corridas con error</div><div class="sub" style="margin-top:4px">en este listado</div></div>
    </div>`;

  const chips = [['todas', 'Todas']].concat(Object.entries(TIPOS_CONSULTA).map(([k, v]) => [k, v.etiqueta])).map(([k, t]) => {
    const n = k === 'todas' ? filas.length : filas.filter(f => f.tipo === k).length;
    return `<button type="button" class="chip ${filtro === k ? 'on' : ''}" data-filtro-consulta="${k}">${esc(t)} <span class="n">${n}</span></button>`;
  }).join('');

  const visibles = filtro === 'todas' ? filas : filas.filter(f => f.tipo === filtro);
  const cuerpo = visibles.length ? visibles.map(f => {
    const t = TIPOS_CONSULTA[f.tipo] || { etiqueta: f.tipo, ayuda: '' };
    const sin = (f.filas_sin_comunidad > 0) ? `${fmtInt(f.filas_sin_comunidad)} filas · ${fmtMoney(f.gasto_sin_comunidad)}` : (f.filas_sin_comunidad === 0 ? '0' : '—');
    return `<tr>
      <td class="mono" style="white-space:nowrap">${esc(fmtFechaAR(f.ocurrio_en))}<div style="color:var(--text-faint);font-size:10px">${esc(haceCuantoConsulta(f.ocurrio_en))}</div></td>
      <td><span class="pill" title="${esc(t.ayuda)}">${esc(t.etiqueta)}</span></td>
      <td><span class="est ${claseEstado(f.estado)}">${esc(textoEstado(f.estado))}</span></td>
      <td>${esc(f.titulo)}</td>
      <td class="mono">${f.filas_origen == null ? '—' : fmtInt(f.filas_origen)}</td>
      <td class="mono">${f.filas_asignadas == null ? '—' : fmtInt(f.filas_asignadas)}</td>
      <td class="mono">${f.registros_escritos == null ? '—' : fmtInt(f.registros_escritos)}</td>
      <td class="mono">${esc(sin)}</td>
      <td style="max-width:420px;word-break:break-word;color:var(--text-muted)">${esc(f.detalle || '')}</td>
    </tr>`;
  }).join('') : `<tr class="empty-row"><td colspan="9">Sin registros para este filtro.</td></tr>`;

  return `${resumen}
    <div class="chips" style="margin-bottom:10px">${chips}</div>
    <div class="tbl-wrap"><table><thead><tr>
      <th>Fecha y hora (Argentina)</th><th>Tipo</th><th>Estado</th><th>Qué pasó</th>
      <th>Filas</th><th>Asignadas a comunidad</th><th>Registros escritos</th><th>Sin comunidad</th><th>Detalle</th>
    </tr></thead><tbody>${cuerpo}</tbody></table></div>
    <div class="sub" style="margin-top:12px">Se muestran las últimas ${fmtInt(filas.length)} líneas. Esta vista registra lo que llega a la base: lo que Windsor escribe, las conversiones, el trabajo programado y las importaciones por CSV.
      No incluye las llamadas internas de Windsor a Meta ni los intentos que no llegan a escribir en la base: esos se ven en el panel de Windsor.</div>`;
}

function cerrarConsultasWindsor(){
  const m = document.getElementById('modalConsultas');
  if (m) m.remove();
  document.body.style.overflow = '';
  if (window.__consultasEsc) { document.removeEventListener('keydown', window.__consultasEsc); window.__consultasEsc = null; }
}

async function abrirConsultasWindsor(){
  cerrarConsultasWindsor();
  const cont = document.createElement('div');
  cont.id = 'modalConsultas';
  cont.className = 'modal-full';
  cont.setAttribute('role', 'dialog');
  cont.setAttribute('aria-modal', 'true');
  cont.setAttribute('aria-label', 'Consultas a Windsor');
  cont.innerHTML = `<div class="modal-full-head">
      <div><h2>Consultas a Windsor</h2><div class="sub">Trazabilidad de los datos de Meta Ads: qué llegó, cuándo y qué se hizo con eso</div></div>
      <div class="modal-full-acciones">
        <button type="button" class="btn" id="btnConsultasActualizar">Actualizar</button>
        <button type="button" class="btn" id="btnConsultasCerrar">Cerrar ✕</button>
      </div>
    </div>
    <div class="modal-full-cuerpo" id="cuerpoConsultas">Cargando…</div>`;
  document.body.appendChild(cont);
  document.body.style.overflow = 'hidden';

  let filas = [], filtro = 'todas';
  const pintar = () => {
    const cuerpo = document.getElementById('cuerpoConsultas');
    if (!cuerpo) return;
    cuerpo.innerHTML = renderConsultasWindsor(filas, filtro);
    cuerpo.querySelectorAll('[data-filtro-consulta]').forEach(b => { b.onclick = () => { filtro = b.dataset.filtroConsulta; pintar(); }; });
  };
  const cargar = async () => {
    const cuerpo = document.getElementById('cuerpoConsultas');
    if (!cuerpo) return;
    try {
      const { data, error } = await supabase.rpc('consultas_windsor', { p_limite: 500 });
      if (error) throw error;
      filas = data || [];
      pintar();
    } catch (err) {
      cuerpo.innerHTML = `<span style="color:var(--danger)">No se pudieron cargar las consultas: ${esc(err.message)}</span>`;
    }
  };
  document.getElementById('btnConsultasCerrar').onclick = cerrarConsultasWindsor;
  document.getElementById('btnConsultasActualizar').onclick = cargar;
  window.__consultasEsc = (ev) => { if (ev.key === 'Escape') cerrarConsultasWindsor(); };
  document.addEventListener('keydown', window.__consultasEsc);
  await cargar();
}


/* CARGA-MIEMBROS:INICIO */
// Lector de la lista de miembros de un grupo: cada fila trae FECHA y TELÉFONO (y, para cargar varias comunidades de una vez, COMUNIDAD).
// La fecha es la de ingreso al grupo si se conoce, o la del registro; si falta, el servidor usa la de hoy. Acepta CSV o texto pegado,
// con o sin encabezado, en cualquier orden de columnas.
// Teléfonos: con o sin "+", espacios o guiones. Si falta el código de país se asume Argentina (11 5555-1234 → 5491155551234).
// Fechas: AAAA-MM-DD, DD/MM/AAAA, DD-MM-AAAA o DD/MM/AA (día primero), con hora opcional.
function normalizarTelefono(texto){
  let d = String(texto ?? '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  let completado = false;
  if (d.length === 10) { d = '549' + d; completado = true; }
  else if (d.length === 12 && d.startsWith('54') && d[2] !== '9') { d = '549' + d.slice(2); completado = true; }
  if (d.length < 10 || d.length > 15) return null;
  return { numero: d, completado };
}
function normalizarFecha(texto){
  const s = String(texto ?? '').trim();
  let a, m, d;
  let r = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/);
  if (r) { a = +r[1]; m = +r[2]; d = +r[3]; }
  else {
    r = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})(?!\d)/);
    if (!r) return null;
    d = +r[1]; m = +r[2]; a = +r[3]; if (r[3].length === 2) a += 2000;
  }
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  return f.toISOString().slice(0, 10);
}
function partirLineaCsv(linea, sep){
  const out = []; let cel = '', entre = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (entre) { if (c === '"') { if (linea[i + 1] === '"') { cel += '"'; i++; } else entre = false; } else cel += c; }
    else if (c === '"') entre = true;
    else if (c === sep) { out.push(cel); cel = ''; }
    else cel += c;
  }
  out.push(cel);
  return out.map(x => x.trim());
}
// Devuelve filas únicas [{ f: 'AAAA-MM-DD' | null, t: '549…', c?: 'comunidad' }] más los conteos. La propiedad c existe solo si el archivo
// trae una columna Comunidad (o Hoja, Localidad, Barrio). Un número repetido (en la misma comunidad) cuenta una vez, con su fecha más antigua.
function parsearListaMiembros(texto){
  const lineas = String(texto ?? '').replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim() !== '');
  const resultado = { filas_leidas: 0, filas: [], repetidos: 0, invalidos: 0, completados: 0, sin_fecha: 0, encabezado: false, tiene_comunidad: false };
  if (!lineas.length) return resultado;
  const cuenta = (c) => lineas[0].split(c).length - 1;
  const sep = [',', ';', '\t'].sort((a, b) => cuenta(b) - cuenta(a))[0];
  const filas = lineas.map(l => partirLineaCsv(l, sep));
  const tieneDato = (celdas) => celdas.some(c => normalizarFecha(c) || normalizarTelefono(c));
  let colTel = -1, colFecha = -1, colCom = -1, desde = 0;
  if (!tieneDato(filas[0])) {
    resultado.encabezado = true; desde = 1;
    colTel = filas[0].findIndex(h => /tel|phone|cel|n[uú]mero|numero|whats|\bwa\b/i.test(h));
    colFecha = filas[0].findIndex(h => /fecha|date|ingreso|d[ií]a/i.test(h));
    colCom = filas[0].findIndex(h => /comunidad|hoja|localidad|barrio/i.test(h));
    resultado.tiene_comunidad = colCom >= 0;
  }
  const porClave = new Map();
  for (let i = desde; i < filas.length; i++) {
    const celdas = filas[i];
    if (celdas.every(c => c === '')) continue;
    resultado.filas_leidas++;
    let n = null, f = null;
    if (colTel >= 0) n = normalizarTelefono(celdas[colTel]);
    else for (let k = 0; k < celdas.length && !n; k++) if (!normalizarFecha(celdas[k])) n = normalizarTelefono(celdas[k]);
    if (!n) { resultado.invalidos++; continue; }
    if (colFecha >= 0) f = normalizarFecha(celdas[colFecha]);
    else for (const c of celdas) { f = normalizarFecha(c); if (f) break; }
    const com = colCom >= 0 ? (celdas[colCom] || '').trim() : undefined;
    if (n.completado) resultado.completados++;
    if (!f) resultado.sin_fecha++;
    const clave = (com ?? '') + '|' + n.numero;
    const previo = porClave.get(clave);
    if (previo) {
      resultado.repetidos++;
      if (f && (!previo.f || f < previo.f)) previo.f = f;
    } else porClave.set(clave, com === undefined ? { f, t: n.numero } : { f, t: n.numero, c: com });
  }
  resultado.filas = [...porClave.values()];
  return resultado;
}
const normNombreCom = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// Busca una comunidad por el nombre que trae el archivo (sin importar mayúsculas ni tildes). Si no hay coincidencia exacta, acepta una única
// comunidad cuyo nombre esté contenido en el del archivo o al revés (por ejemplo "Cortado Palermo" → Palermo).
function buscarComunidadPorNombre(nombre, comunidades){
  const n = normNombreCom(nombre);
  if (!n) return null;
  const exacta = comunidades.filter(c => normNombreCom(c.nombre) === n);
  if (exacta.length === 1) return exacta[0];
  const parcial = comunidades.filter(c => { const k = normNombreCom(c.nombre); return k && (n.includes(k) || k.includes(n)); });
  return parcial.length === 1 ? parcial[0] : null;
}
// Reparte las filas por comunidad. idSeleccionada = una comunidad (las filas con otra comunidad en el archivo se ignoran y se cuentan) o
// null = "todas" (cada fila va a la comunidad que dice el archivo; las que no se reconocen quedan afuera y se listan).
function repartirPorComunidad(filas, comunidades, idSeleccionada){
  const grupos = new Map(), desconocidas = new Map();
  let ajenas = 0, sinComunidad = 0;
  const sel = idSeleccionada ? comunidades.find(c => c.id === idSeleccionada) : null;
  for (const fila of filas) {
    let com = null;
    const tieneNombre = fila.c !== undefined && fila.c !== '';
    if (sel) {
      if (tieneNombre) { const m = buscarComunidadPorNombre(fila.c, comunidades); if (!m || m.id !== sel.id) { ajenas++; continue; } }
      com = sel;
    } else {
      if (!tieneNombre) { sinComunidad++; continue; }
      com = buscarComunidadPorNombre(fila.c, comunidades);
      if (!com) { desconocidas.set(fila.c, (desconocidas.get(fila.c) || 0) + 1); continue; }
    }
    if (!grupos.has(com.id)) grupos.set(com.id, { comunidad: com, filas: [] });
    grupos.get(com.id).filas.push({ f: fila.f, t: fila.t });
  }
  return { grupos: [...grupos.values()], desconocidas: [...desconocidas].map(([nombre, n]) => ({ nombre, n })), ajenas, sin_comunidad: sinComunidad };
}
/* CARGA-MIEMBROS:FIN */

/* ================= Botón "Cargar miembros" (pantalla completa) ================= */
// EXCEPCIÓN (decisión del usuario, 2026-10-14): esto se hizo antes del login. Los números se leen y se guardan solo con la clave de carga
// (db/019 y db/020). La clave vive en esta pestaña mientras está abierta: no se guarda en el navegador.
let claveCarga = '';
const CLAVE_NOMBRE_CARGA = 'crm_v2_carga_miembros_nombre';
const fmtDia = (d) => { if (!d) return '—'; const [a, m, x] = String(d).slice(0, 10).split('-'); return `${x}/${m}/${a}`; };
function cerrarCargaMiembros(){
  const m = document.getElementById('modalCarga');
  if (m) m.remove();
  document.body.style.overflow = '';
  if (window.__cargaEsc) { document.removeEventListener('keydown', window.__cargaEsc); window.__cargaEsc = null; }
}
async function abrirCargaMiembros(opciones = {}){
  cerrarCargaMiembros();
  const clientes = state.clientes || [];
  if (!clientes.length) { alert('No hay clientes cargados.'); return; }
  let nombreGuardado = '';
  try { nombreGuardado = localStorage.getItem(CLAVE_NOMBRE_CARGA) || ''; } catch (_) { /* sin almacenamiento */ }
  const leerComunidades = async (clienteId) => {
    const { data, error } = await supabase.from('comunidad').select('id,nombre,miembros_iniciales,miembros_finales,oculta').eq('cliente_id', clienteId).order('nombre');
    if (error) throw error;
    return (data || []).filter(c => !c.oculta);
  };
  let comunidades = [];
  try { comunidades = await leerComunidades(state.clienteId || clientes[0].id); }
  catch (err) { alert('No se pudieron leer las comunidades: ' + err.message); return; }

  const cont = document.createElement('div');
  cont.id = 'modalCarga'; cont.className = 'modal-full';
  cont.setAttribute('role', 'dialog'); cont.setAttribute('aria-modal', 'true'); cont.setAttribute('aria-label', 'Cargar miembros de un grupo');
  cont.innerHTML = `<div class="modal-full-head">
      <div><h2>Cargar miembros de un grupo</h2><div class="sub">Cada fila lleva Fecha y Teléfono. Los miembros finales (Mf) son los que siguen en el grupo.</div></div>
      <div class="modal-full-acciones"><button type="button" class="btn" id="btnCargaCerrar">Cerrar ✕</button></div>
    </div>
    <div class="modal-full-cuerpo">
      <div class="card" style="max-width:980px">
        <div class="filters" style="align-items:flex-end">
          <label>Cliente<select id="cmCli">${clientes.map(c => `<option value="${c.id}" ${c.id === (state.clienteId || clientes[0].id) ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>
          <label>Comunidad<select id="cmCom"></select></label>
          <label>Clave de carga<input type="password" id="cmClave" autocomplete="off" value="${esc(claveCarga)}" style="width:190px"></label>
          <label>Cargado por<input type="text" id="cmPor" value="${esc(nombreGuardado)}" placeholder="Tu nombre" style="width:160px"></label>
        </div>
        <fieldset style="border:1px solid var(--border); border-radius:var(--r-in); margin:0 0 12px; padding:8px 12px; font-size:12.5px">
          <legend style="font-size:10.5px; color:var(--text-faint); padding:0 6px">¿Qué subís?</legend>
          <label style="display:flex; gap:8px; align-items:center"><input type="radio" name="cmModo" value="completa" checked> La lista completa del grupo (quienes ya estaban y no aparecen quedan como salidas, con tu confirmación)</label>
          <label style="display:flex; gap:8px; align-items:center"><input type="radio" name="cmModo" value="nuevos"> Solo las personas nuevas (se suman a las que ya estaban)</label>
        </fieldset>
        <div class="filters" style="align-items:flex-end">
          <label><span>Archivo CSV o TXT (Fecha, Teléfono; con "Todas", también Comunidad)</span><input type="file" id="cmArchivo" accept=".csv,.txt,text/csv,text/plain"></label>
        </div>
        <label style="display:flex; flex-direction:column; gap:4px; font-size:10.5px; color:var(--text-faint); margin-bottom:8px">…o pegá las filas (una por línea: fecha, teléfono)
          <textarea id="cmTexto" rows="5" placeholder="14/10/2026, +54 9 11 5555-1234" style="background:var(--panel-raised); border:1px solid var(--border-strong); color:#fff; font-size:12px; padding:8px 9px; border-radius:var(--r-in); width:100%"></textarea></label>
        <div class="filters" id="cmUnoWrap" style="align-items:flex-end">
          <label>Agregar una persona: fecha<input type="date" id="cmUnoFecha"></label>
          <label>Teléfono<input type="text" id="cmUnoTel" placeholder="+54 9 11 5555-1234" style="width:190px"></label>
          <button type="button" class="btn" id="cmUnoAgregar">Agregar a la lista</button>
        </div>
        <div class="sub" id="cmAyudaTodas" hidden style="margin-bottom:10px">Con "Todas las comunidades" el archivo necesita una columna <b>Comunidad</b> (o Hoja, Localidad, Barrio) con el nombre de cada comunidad: <code>Comunidad, Fecha, Teléfono</code>.</div>
        <label style="display:flex; gap:8px; align-items:center; font-size:12px; margin-bottom:12px"><input type="checkbox" id="cmMi"> Usar esta carga también como miembros iniciales (Mi) — para la primera vez</label>
        <div style="display:flex; gap:8px; flex-wrap:wrap">
          <button type="button" class="btn" id="cmVista">Vista previa</button>
          <button type="button" class="btn" id="cmGuardar" disabled style="background:var(--accent); border-color:var(--accent); color:#fff">Confirmar y guardar</button>
          <button type="button" class="btn" id="cmVer">Ver miembros del grupo</button>
        </div>
        <div class="sub" id="cmEstadoGuardar" role="status" style="margin:8px 0 0">Para guardar, primero tocá "Vista previa".</div>
        <div id="cmResultado" style="margin-top:14px; font-size:12.5px"></div>
      </div>
      <div id="cmMiembros"></div>
    </div>`;
  document.body.appendChild(cont);
  document.body.style.overflow = 'hidden';

  const el = (id) => document.getElementById(id);
  const msg = (html) => { el('cmResultado').innerHTML = html; el('cmResultado').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const rojo = (t) => `<span style="color:var(--danger)">${esc(t)}</span>`;
  let leido = null, archivo = '', vistas = null, reparto = null;
  const modoCompleta = () => document.querySelector('input[name="cmModo"]:checked').value === 'completa';
  const esTodas = () => el('cmCom').value === '';
  const textoFuente = async () => {
    const f = el('cmArchivo').files[0];
    if (f) { archivo = f.name; return await f.text(); }
    archivo = 'filas pegadas'; return el('cmTexto').value;
  };
  const credenciales = () => {
    claveCarga = el('cmClave').value;
    const por = el('cmPor').value.trim();
    try { localStorage.setItem(CLAVE_NOMBRE_CARGA, por); } catch (_) { /* sin almacenamiento */ }
    return { clave: claveCarga, por };
  };
  const errorClave = (err) => /Clave de carga/.test(err.message) ? 'La clave de carga no es correcta.' : err.message;
  const estadoGuardar = (t) => { el('cmEstadoGuardar').textContent = t; };
  const invalidarVista = () => { vistas = null; leido = null; reparto = null; el('cmGuardar').disabled = true; estadoGuardar('Para guardar, primero tocá "Vista previa".'); };
  const pintarComunidades = () => {
    el('cmCom').innerHTML = (comunidades.length > 1 ? `<option value="">Todas las comunidades (el archivo trae la columna Comunidad)</option>` : '') +
      comunidades.map(c => `<option value="${c.id}">${esc(c.nombre)} (Mf actual: ${fmtInt(c.miembros_finales)})</option>`).join('');
    if (comunidades.length > 1) el('cmCom').value = comunidades[0].id;
    // Desde el centro de acciones se abre con la comunidad ya elegida ('' = todas las comunidades). Un clic común pasa un evento, que no trae comunidadId.
    const pre = opciones && typeof opciones.comunidadId === 'string' ? opciones.comunidadId : null;
    if (pre === '' && comunidades.length > 1) el('cmCom').value = '';
    else if (pre && comunidades.some(c => c.id === pre)) el('cmCom').value = pre;
    modoTodas();
  };
  const modoTodas = () => {
    el('cmAyudaTodas').hidden = !esTodas();
    el('cmUnoWrap').hidden = esTodas();
    el('cmVer').disabled = esTodas();
  };
  // El botón de guardar se habilita solo cuando se resolvieron los duplicados y las salidas.
  const actualizarGuardar = () => {
    if (!vistas) { el('cmGuardar').disabled = true; estadoGuardar('Para guardar, primero tocá "Vista previa".'); return; }
    const dupTotal = vistas.reduce((s, x) => s + (x.v.duplicados || 0), 0);
    const salTotal = vistas.reduce((s, x) => s + (x.v.salidas || 0), 0);
    const dupOk = !(dupTotal > 0) || !!document.querySelector('input[name="cmDup"]:checked');
    const salOk = !(salTotal > 0) || (el('cmSal') && el('cmSal').checked);
    el('cmGuardar').disabled = !(dupOk && salOk);
    estadoGuardar(!dupOk ? 'Falta elegir qué hacer con los números que ya estaban cargados (ignorarlos o actualizar su fecha).'
      : !salOk ? 'Falta confirmar las personas que quedarían como salidas.' : 'Todo listo: tocá "Confirmar y guardar".');
  };

  pintarComunidades();
  el('cmCli').onchange = async () => {
    invalidarVista(); msg('Cargando comunidades…'); el('cmMiembros').innerHTML = '';
    try { comunidades = await leerComunidades(el('cmCli').value); pintarComunidades(); msg(''); }
    catch (err) { msg(rojo('No se pudieron leer las comunidades: ' + err.message)); }
  };
  el('cmCom').onchange = () => { invalidarVista(); modoTodas(); el('cmMiembros').innerHTML = ''; msg(''); };
  el('cmArchivo').onchange = invalidarVista;
  el('cmTexto').oninput = invalidarVista;
  document.querySelectorAll('input[name="cmModo"]').forEach(r => { r.onchange = invalidarVista; });
  el('cmUnoAgregar').onclick = () => {
    const tel = normalizarTelefono(el('cmUnoTel').value);
    if (!tel) return msg(rojo('El teléfono no es válido (tiene que tener al menos 10 dígitos).'));
    const f = el('cmUnoFecha').value || '';
    const t = el('cmTexto');
    t.value = (t.value && !t.value.endsWith('\n') ? t.value + '\n' : t.value) + (f ? f + ', ' : '') + tel.numero;
    el('cmUnoTel').value = ''; invalidarVista(); msg('Agregado a la lista. Tocá "Vista previa" cuando termines.');
  };
  el('cmVista').onclick = async () => {
    const { clave } = credenciales();
    if (!clave) return msg(rojo('Ingresá la clave de carga.'));
    invalidarVista();
    leido = parsearListaMiembros(await textoFuente());
    if (!leido.filas.length) return msg(rojo('No encontré ningún teléfono válido en la lista.'));
    if (esTodas() && !leido.tiene_comunidad) return msg(rojo('Para cargar todas las comunidades el archivo necesita una columna Comunidad (por ejemplo: Comunidad, Fecha, Teléfono).'));
    reparto = repartirPorComunidad(leido.filas, comunidades, esTodas() ? null : el('cmCom').value);
    if (!reparto.grupos.length) {
      return msg(rojo(esTodas() ? 'Ninguna fila del archivo coincide con una comunidad de este cliente.' : 'Ninguna fila del archivo corresponde a la comunidad elegida.') +
        (reparto.desconocidas.length ? ` <span class="sub">No reconocidas: ${esc(reparto.desconocidas.map(d => d.nombre).join(', '))}.</span>` : ''));
    }
    msg('Calculando…');
    const nuevas = [];
    for (const g of reparto.grupos) {
      const { data, error } = await supabase.rpc('vista_previa_carga_miembros', { p_clave: clave, p_comunidad: g.comunidad.id, p_filas: g.filas, p_lista_completa: modoCompleta() });
      if (error) { estadoGuardar('No se puede guardar: la vista previa falló (mirá el mensaje de abajo).'); return msg(rojo(errorClave(error))); }
      nuevas.push({ g, v: (data && data[0]) || {} });
    }
    vistas = nuevas;
    const sum = (k) => vistas.reduce((s, x) => s + (x.v[k] || 0), 0);
    const dupTotal = sum('duplicados'), salTotal = sum('salidas'), otraFecha = sum('duplicados_otra_fecha');
    const dups = vistas.flatMap(x => (x.v.duplicados_detalle || []).map(d => ({ ...d, comunidad: x.g.comunidad.nombre })));
    const avisos = [
      `Filas leídas: ${fmtInt(leido.filas_leidas)}`, `repetidas en el archivo: ${fmtInt(leido.repetidos)}`, `inválidas: ${fmtInt(leido.invalidos)}`,
      leido.sin_fecha ? `${fmtInt(leido.sin_fecha)} sin fecha (se usa la de hoy)` : '',
      leido.completados ? `${fmtInt(leido.completados)} sin código de país (se completaron como argentinos, 549…)` : '',
      reparto.ajenas ? `${fmtInt(reparto.ajenas)} de otras comunidades (ignoradas)` : '',
      reparto.sin_comunidad ? `${fmtInt(reparto.sin_comunidad)} sin comunidad (ignoradas)` : '',
    ].filter(Boolean).join(' · ');
    msg(`<div class="tbl-wrap"><table><thead><tr><th>Comunidad</th><th>Teléfonos</th><th>Nuevos</th><th>Ya cargados</th><th>Salidas</th><th>Coinciden con el CRM</th><th>Mf: antes → después</th></tr></thead><tbody>
        ${vistas.map(x => `<tr><td>${esc(x.g.comunidad.nombre)}</td><td class="mono">${fmtInt(x.v.total_archivo)}</td><td class="mono">${fmtInt(x.v.nuevos)}${x.v.reingresos ? ' +' + fmtInt(x.v.reingresos) + ' vuelven' : ''}</td><td class="mono">${fmtInt(x.v.duplicados)}</td><td class="mono">${modoCompleta() ? fmtInt(x.v.salidas) : '—'}</td><td class="mono">${fmtInt(x.v.coincidencias_crm)}</td><td class="mono">${fmtInt(x.v.activos_actuales)} → <b>${fmtInt(x.v.activos_resultantes)}</b></td></tr>`).join('')}
      </tbody></table></div>
      <div class="sub" style="margin-top:8px">${esc(avisos)}${vistas.length > 1 ? '' : ''}</div>
      ${reparto.desconocidas.length ? `<div class="sub" style="color:var(--warn)">Comunidades del archivo que no se reconocieron y quedan afuera: ${esc(reparto.desconocidas.map(d => d.nombre + ' (' + d.n + ' filas)').join(', '))}.</div>` : ''}
      ${dupTotal > 0 ? `<div class="card" style="margin:12px 0 0"><h3>${fmtInt(dupTotal)} números ya estaban cargados — ¿qué hacemos con ellos?</h3>
        <div class="tbl-wrap" style="max-height:200px; overflow:auto"><table><thead><tr><th>Comunidad</th><th>Teléfono</th><th>Fecha cargada</th><th>Fecha en el archivo</th></tr></thead><tbody>
          ${dups.slice(0, 100).map(d => `<tr><td>${esc(d.comunidad)}</td><td class="mono">+${esc(d.telefono)}</td><td class="mono">${fmtDia(d.fecha_actual)}</td><td class="mono">${d.fecha_archivo ? fmtDia(d.fecha_archivo) : '—'}</td></tr>`).join('')}
        </tbody></table></div>${dupTotal > 100 ? `<div class="sub">Se muestran los primeros 100.</div>` : ''}
        <label style="display:flex; gap:8px; align-items:center; margin-top:8px"><input type="radio" name="cmDup" value="ignorar"> Ignorarlos: se queda la fecha que ya tenían</label>
        <label style="display:flex; gap:8px; align-items:center"><input type="radio" name="cmDup" value="actualizar_fecha"> Actualizar su fecha con la del archivo (${fmtInt(otraFecha)} tienen otra fecha)</label>
        <div class="sub" style="margin-top:6px">Elegí una opción para poder guardar. Si preferís revisar el archivo, simplemente no confirmes.</div></div>` : ''}
      ${modoCompleta() && salTotal > 0 ? `<div class="card" style="margin:12px 0 0"><label style="display:flex; gap:8px; align-items:center"><input type="checkbox" id="cmSal"> Confirmo que <b>${fmtInt(salTotal)}</b> personas que ya estaban cargadas y no aparecen en este archivo quedan como salidas</label></div>` : ''}`);
    document.querySelectorAll('input[name="cmDup"]').forEach(r => { r.onchange = actualizarGuardar; });
    if (el('cmSal')) el('cmSal').onchange = actualizarGuardar;
    actualizarGuardar();
  };
  el('cmGuardar').onclick = async () => {
    if (!vistas || !leido) return;
    const { clave, por } = credenciales();
    const dup = document.querySelector('input[name="cmDup"]:checked');
    const confirmaSal = !!(el('cmSal') && el('cmSal').checked);
    const lote = vistas;
    el('cmGuardar').disabled = true;
    const hechas = [];
    for (let i = 0; i < lote.length; i++) {
      const { g, v } = lote[i];
      msg(`Guardando ${esc(g.comunidad.nombre)} (${i + 1} de ${lote.length})…`);
      const { data, error } = await supabase.rpc('cargar_miembros_grupo', {
        p_clave: clave, p_comunidad: g.comunidad.id, p_archivo: archivo, p_filas: g.filas, p_cargada_por: por || null,
        p_filas_leidas: g.filas.length, p_repetidos: i === 0 ? leido.repetidos : 0, p_invalidos: i === 0 ? leido.invalidos : 0,
        p_sin_fecha: g.filas.filter(x => !x.f).length,
        p_lista_completa: modoCompleta(), p_duplicados: (v.duplicados > 0 && dup) ? dup.value : null, p_confirmo_salidas: confirmaSal, p_usar_como_mi: el('cmMi').checked,
      });
      if (error) {
        const pendientes = lote.slice(i).map(x => x.g.comunidad.nombre).join(', ');
        msg(`${hechas.length ? `<div style="color:#5fd39a">Ya guardadas: ${esc(hechas.join('; '))}.</div>` : ''}${rojo('Se detuvo en ' + g.comunidad.nombre + ': ' + errorClave(error))}<div class="sub">Sin guardar: ${esc(pendientes)}. Corregí y volvé a tocar Vista previa (lo ya guardado se mostrará como duplicado).</div>`);
        vistas = null; leido = null; return;
      }
      const r = (data && data[0]) || {};
      hechas.push(`${g.comunidad.nombre}: ${fmtInt(r.activos)} miembros (${fmtInt(r.nuevos)} nuevos${r.reingresos ? ', ' + fmtInt(r.reingresos) + ' vuelven' : ''}${r.salidas ? ', ' + fmtInt(r.salidas) + ' salidas' : ''})`);
    }
    vistas = null; leido = null;
    msg(`<span style="color:#5fd39a">Listo. ${hechas.map(esc).join(' · ')}. Quedó registrado en Consultas.</span>`);
  };
  el('cmVer').onclick = async () => {
    const { clave } = credenciales();
    if (!clave) return msg(rojo('Ingresá la clave de carga.'));
    if (esTodas()) return msg(rojo('Elegí una comunidad para ver sus miembros.'));
    el('cmMiembros').innerHTML = '<div class="sub">Cargando…</div>';
    const { data, error } = await supabase.rpc('ver_miembros_grupo', { p_clave: clave, p_comunidad: el('cmCom').value });
    if (error) { el('cmMiembros').innerHTML = ''; return msg(rojo(errorClave(error))); }
    const filas = data || [];
    if (!filas.length) { el('cmMiembros').innerHTML = '<div class="card"><div class="sub">Este grupo todavía no tiene ninguna carga.</div></div>'; return; }
    const activos = filas.filter(f => !f.salio_en).length;
    const entraron = filas.filter(f => !f.salio_en && f.entro_por_flow).length;
    const vacio = '<span style="display:inline-block;padding:2px 9px;border-radius:99px;font-size:10.5px;border:1px dashed var(--border-strong);color:var(--text-muted)">Sin dato</span>';
    el('cmMiembros').innerHTML = `<div class="card"><h3>Miembros del grupo: ${fmtInt(activos)} en el grupo${filas.length > activos ? ' · ' + fmtInt(filas.length - activos) + ' salieron' : ''}</h3>
      <div class="sub">${fmtInt(entraron)} de los que siguen entraron por el flow de ManyChat. El nombre aparece solo si la persona pasó por el flow.</div>
      <div class="tbl-wrap"><table><thead><tr><th>Teléfono</th><th>Fecha</th><th>Estado</th><th>Nombre (del CRM)</th><th>¿Entró por el flow?</th><th>Primera entrada</th></tr></thead><tbody>
        ${filas.map(f => `<tr><td class="mono">+${esc(f.telefono_id)}</td><td class="mono">${fmtDia(f.fecha)}</td><td>${f.salio_en ? 'Salió el ' + fmtDia(f.salio_en) : 'En el grupo'}</td><td>${f.nombre ? esc(f.nombre) : vacio}</td><td>${f.entro_por_flow ? 'Sí' : 'No'}</td><td class="mono">${f.primera_entrada ? esc(fmtFechaAR(f.primera_entrada)) : '—'}</td></tr>`).join('')}
      </tbody></table></div></div>`;
  };
  el('btnCargaCerrar').onclick = cerrarCargaMiembros;
  window.__cargaEsc = (ev) => { if (ev.key === 'Escape') cerrarCargaMiembros(); };
  document.addEventListener('keydown', window.__cargaEsc);
}

/* ================= Atribucion (sección en construcción) ================= */
// Esta sección va a mostrar a qué anuncio, campaña o canal se atribuye cada persona. Hoy el CRM NO tiene ese dato: lo único que
// existe es la regla de "primer contacto" (qué comunidad se queda con una persona que escribió a varias) y la asignación del gasto
// de Meta a cada comunidad por nombre de campaña. La lista de abajo es lo que hace falta para construir el modelo.
// Estado de la atribución (revisión del 18/11/2026; la anterior era del 14/10). Cada requisito dice cómo está hoy, no cómo se imaginó.
const REQUISITOS_ATRIBUCION = [
  { requisito: 'Anuncio o campaña de origen de cada persona', estado: 'Parcial', detalle: 'Cada anuncio ya tiene su código (ZONA-NN, por ejemplo PAL-01; el CRM los genera solo). La persona queda atribuida a su anuncio cuando el código viaja en el mensaje de WhatsApp. Falta ponerlo en las plantillas de los anuncios: Meta Ads no permite editar ese mensaje por la herramienta que usamos, se hace en Ads Manager. Hoy está pospuesto porque las campañas están apagadas. ManyChat por sí solo no trae el anuncio.' },
  { requisito: 'Regla de atribución definida', estado: 'Pendiente de decidir', detalle: 'Hoy la regla es "primer contacto" (qué comunidad se queda con quien escribió a varias). Falta decidir la ventana de días y si, entre anuncios, cuenta el primero o el último.' },
  { requisito: 'Identidad de la persona entre canales', estado: 'No disponible', detalle: 'Una misma persona por WhatsApp (teléfono) y por Instagram (identificador) cuenta como dos personas distintas.' },
  { requisito: 'Ingreso real al grupo', estado: 'Disponible', detalle: 'Ya existe: las cargas de lista completa dicen quién está en cada grupo, y de ahí salen miembros nuevos, bajas, CRR y churn. Falta unir ese dato con el anuncio de cada persona, y eso depende del punto de datos personales.' },
  { requisito: 'Uso de datos personales', estado: 'Pendiente', detalle: 'Consentimiento y política de retención, a definir con Legal antes de cruzar datos de personas con anuncios.' },
];
function renderAtribucion(){
  const clase = (e) => e === 'No disponible' || e === 'Sin fuente' ? 'mal' : e === 'Disponible' ? 'ok' : 'medio';
  return `<div class="card"><h3>Atribución: qué anuncio trajo a cada persona <span class="pill" style="margin-left:8px">Parcial</span></h3>
      <div class="sub">Qué se atribuye hoy y cómo, para no confundir lo que el CRM mide con lo que todavía no puede medir.</div>
      <div class="tbl-wrap"><table><thead><tr><th>Qué se atribuye</th><th>Cómo se hace hoy</th><th>Dónde se ve</th></tr></thead><tbody>
        <tr><td>El gasto de Meta a una comunidad</td><td style="color:var(--text-muted)">Por el nombre de la campaña y del conjunto de anuncios (reglas en Campañas).</td><td style="color:var(--text-muted)">Control_Comunidades (Inversión).</td></tr>
        <tr><td>Una persona a una comunidad</td><td style="color:var(--text-muted)">Por primer contacto: si escribió a varias comunidades, se queda con la primera.</td><td style="color:var(--text-muted)">Control_Comunidades (Entradas al flow) y Base_Limpia.</td></tr>
        <tr><td>Una entrada a un anuncio</td><td style="color:var(--text-muted)">Por el código del anuncio (ZONA-NN) que viaja en el mensaje de WhatsApp. Solo los anuncios que llevan el código en su plantilla, y solo si la persona no lo borra ni abre el chat sin enviar nada. Hoy: piloto en Palermo, pospuesto mientras las campañas están apagadas.</td><td style="color:var(--text-muted)">Control_Comunidades, bloque Rendimiento por anuncio (solo Marketing).</td></tr>
        <tr><td>Un miembro del grupo a su anuncio</td><td style="color:var(--text-muted)">Todavía no se hace: las listas de miembros dicen quién está, pero no cruzan con el anuncio de cada persona.</td><td style="color:var(--text-muted)">—</td></tr>
      </tbody></table></div>
    </div>
    <div class="card"><h3>Estado de los requisitos</h3>
      <div class="sub">Revisión del 18/11/2026. Lo que falta para una atribución exacta por anuncio y por miembro.</div>
      <div class="tbl-wrap"><table><thead><tr><th>Requisito</th><th>Estado hoy</th><th>Detalle</th></tr></thead><tbody>
        ${REQUISITOS_ATRIBUCION.map(r => `<tr><td>${esc(r.requisito)}</td><td><span class="est ${clase(r.estado)}">${esc(r.estado)}</span></td><td style="color:var(--text-muted)">${esc(r.detalle)}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
    <div class="card"><h3>Qué sigue</h3>
      <div class="sub">El camino elegido es el código en el mensaje de cada anuncio: cuando se vuelva a pautar se agrega a las plantillas y el bloque Rendimiento por anuncio empieza a llenarse. Las alternativas en evaluación (formulario de Meta, enlace con el ID del anuncio) están en las pruebas de campaña del plan global (specs/2026-11-16-plan-global-reportes-y-metricas.md).</div>
    </div>`;
}

/* ================= TAB 3: Base_Limpia ================= */
function renderBaseLimpia(usuarios, comunidades, filtro, total = null, f = filtroDatos()){
  const stockCards = kpiGrid(comunidades.map(c => [fmtInt(c.miembros_finales), esc(c.nombre) + ' — miembros reales']));

  let filtrados = usuarios;   // el período y la comunidad ya vienen filtrados desde la base (renderFiltrosDatos)
  if (filtro.busqueda) {
    const q = filtro.busqueda.toLowerCase();
    filtrados = filtrados.filter(u => (u.nombre||'').toLowerCase().includes(q) || (u.phone_id||'').includes(q));
  }

  const porPagina = 20;
  const pagina = filtro.pagina || 1;
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const pageRows = filtrados.slice((pagina-1)*porPagina, pagina*porPagina);

  const rows = pageRows.length
    ? pageRows.map(u => `<tr>
        <td class="mono">${canalPill(u.phone_id)} ${esc(u.phone_id)}</td>
        <td>${esc(u.nombre)}</td>
        <td>${esc(u.email)}</td>
        <td>${esc(u.comunidad_atribuida || '—')}</td>
        <td class="mono">${fmtFecha(u.fecha_primer_contacto)}</td>
        <td>${(u.etiquetas||[]).map(t=>`<span class="pill">${esc(t)}</span>`).join(' ') || '—'}</td>
        <td><span class="pill">${esc(u.estado)}</span></td>
      </tr>`).join('')
    : `<tr class="empty-row"><td colspan="7">${hayFiltroDatos(f) || filtro.busqueda ? 'Sin usuarios con los filtros elegidos.' : 'Sin usuarios todavía.'}</td></tr>`;

  return stockCards + renderFiltrosDatos(f, comunidades, 'Se filtra por la fecha del primer contacto y la comunidad atribuida.') +
    `<div class="card">
      <h3>Usuarios nominados</h3>
      <div class="sub">Nombre/email se completan al correr "Sincronizar nombres" (requiere MANYCHAT_API_KEY configurada del lado del backend).</div>
      ${notaNombre}
      <div class="filters">
        <label>Buscar<input type="text" id="inpBuscarBaseLimpia" placeholder="Nombre o teléfono" value="${esc(filtro.busqueda||'')}"></label>
        <button class="btn" id="btnNominacionSync" type="button">Sincronizar nombres</button>
        <div id="nominacionResultado" style="font-size:12px; align-self:center"></div>
      </div>
      ${avisoRecorte(usuarios.length, total ?? usuarios.length)}
      <div class="tbl-wrap"><table><thead><tr><th>Contacto (ID)</th>${thNombre}<th>Email</th><th>Comunidad atribuida</th><th>Fecha 1º contacto</th><th>Etiquetas</th><th>Estado</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; font-size:12px; color:var(--text-muted)">
        <span>${filtrados.length} usuario(s) — página ${pagina} de ${totalPaginas}</span>
        <div style="display:flex; gap:6px">
          <button class="btn" id="btnPagPrev" ${pagina<=1?'disabled':''} style="padding:5px 10px">←</button>
          <button class="btn" id="btnPagNext" ${pagina>=totalPaginas?'disabled':''} style="padding:5px 10px">→</button>
        </div>
      </div>
    </div>`;
}

function wireBaseLimpia(){
  const inp = document.getElementById('inpBuscarBaseLimpia');
  if (inp) inp.oninput = () => { state.baseLimpiaFiltro.busqueda = inp.value; state.baseLimpiaFiltro.pagina = 1; renderAll(); };
  wireFiltrosDatos(() => { state.baseLimpiaFiltro.pagina = 1; });
  const prev = document.getElementById('btnPagPrev');
  if (prev) prev.onclick = () => { state.baseLimpiaFiltro.pagina = Math.max(1, (state.baseLimpiaFiltro.pagina||1)-1); renderAll(); };
  const next = document.getElementById('btnPagNext');
  if (next) next.onclick = () => { state.baseLimpiaFiltro.pagina = (state.baseLimpiaFiltro.pagina||1)+1; renderAll(); };
  const btn = document.getElementById('btnNominacionSync');
  if (btn) btn.onclick = async () => {
    const resultado = document.getElementById('nominacionResultado');
    btn.disabled = true; btn.textContent = 'Sincronizando…';
    try {
      const { data, error } = await supabase.functions.invoke('nominacion-sync', { body: { cliente_id: state.clienteId } });
      if (error) throw error;
      resultado.textContent = data?.error ? data.error : `Actualizados: ${data?.data?.actualizados ?? 0}, sin match: ${data?.data?.sin_match ?? 0}`;
      await renderAll();
    } catch (err) {
      resultado.innerHTML = `<span style="color:var(--danger)">${esc(err.message)}</span>`;
    } finally {
      btn.disabled = false; btn.textContent = 'Sincronizar nombres';
    }
  };
}

/* ================= TAB 4: Data_Deduplicada ================= */
function renderDedup(eventos, comunidadesById, total = null, f = filtroDatos(), comunidades = []){
  const rows = eventos.length
    ? eventos.map(e => `<tr>
        <td class="mono">${canalPill(e.telefono_id)} ${esc(e.telefono_id)}</td>
        <td>${esc(comunidadesById.get(e.comunidad_atribuida_id) || '—')}</td>
        <td class="mono">${fmtFecha(e.fecha_primer_contacto)}</td>
      </tr>`).join('')
    : `<tr class="empty-row"><td colspan="3">${hayFiltroDatos(f) ? 'Sin eventos en el período o la comunidad elegidos.' : 'Sin eventos todavía.'}</td></tr>`;
  return renderFiltrosDatos(f, comunidades) + `<div class="card"><h3>Primer evento por teléfono</h3>
    <div class="sub">Vista técnica/auditable — permite verificar qué comunidad "ganó" la atribución cuando un usuario intentó unirse a varias. Con filtros, se ven los contactos cuyo <b>primer</b> evento cae en el período y la comunidad elegidos.</div>
    ${avisoRecorte(eventos.length, total ?? eventos.length)}
    <div class="tbl-wrap"><table><thead><tr><th>Contacto (ID)</th><th>Comunidad atribuida</th><th>Fecha de primer contacto</th></tr></thead><tbody>${rows}</tbody></table></div>
  </div>`;
}

async function loadEnviosPlanilla(){
  const { data, error } = await supabase.from('envio_planilla').select('evento_id,estado,motivo').eq('cliente_id', state.clienteId).limit(LIMITE_ENVIOS_PLANILLA);
  if (error) return new Map(); // si la tabla todavía no existe (db/023), Data_Cruda sigue mostrando todo lo demás
  return new Map((data || []).map(x => [x.evento_id, x]));
}

/* ================= TAB 5: Data_Cruda ================= */
/* REPETIDOS:INICIO */
// Contactos que se registraron más de una vez (db/032). Un registro es un evento aceptado. La cuenta sale de la base sobre toda la historia.
const TIPOS_REPETIDO = [['todos', 'Todos'], ['misma', 'En una misma comunidad'], ['varias', 'En más de una comunidad']];
function filtrarRepetidos(filas, tipo){
  const l = Array.isArray(filas) ? filas : [];
  if (tipo === 'misma') return l.filter(f => Number(f.n_comunidades) === 1);
  if (tipo === 'varias') return l.filter(f => Number(f.n_comunidades) > 1);
  return l;
}
function intervaloRepetido(f){
  const ms = new Date(f.ultima).getTime() - new Date(f.primera).getTime();
  if (!(ms >= 0)) return '—';
  const dias = Math.floor(ms / 86400000);
  if (dias >= 1) return dias + (dias === 1 ? ' día' : ' días');
  const h = Math.floor(ms / 3600000);
  return h >= 1 ? h + ' h' : 'menos de 1 h';
}
/* REPETIDOS:FIN */

function haceCuanto(v){
  const s = Math.max(0, Math.round((Date.now() - new Date(v).getTime()) / 1000));
  if (s < 60) return 'hace ' + s + ' s';
  if (s < 3600) return 'hace ' + Math.floor(s/60) + ' min';
  if (s < 86400) return 'hace ' + Math.floor(s/3600) + ' h';
  return 'hace ' + Math.floor(s/86400) + ' d';
}
/* PLANILLA-ESTADO:INICIO */
// Estado de cada evento en la planilla de Google (lo informa n8n, db/023). Sin fila = n8n no avisó (evento anterior a la integración, o n8n no llegó a avisar).
const PLANILLA_ESTADOS = {
  registrado: { texto: 'Registrado',           clase: 'pill pill-ok',  ayuda: 'Se escribió en la planilla de Google' },
  ignorado:   { texto: 'Ignorado (Instagram)', clase: 'pill',          ayuda: 'No es un contacto de WhatsApp: a propósito no va a la planilla' },
  error:      { texto: 'Error',                clase: 'pill pill-bad', ayuda: 'n8n no pudo escribir en la planilla' },
};
function pillPlanilla(envio){
  if (!envio) return '<span class="pill" style="opacity:.6" title="n8n no informó el resultado de este evento: es anterior a la integración o n8n no llegó a avisar">Sin registro</span>';
  const e = PLANILLA_ESTADOS[envio.estado] || { texto: String(envio.estado), clase: 'pill', ayuda: '' };
  const motivo = envio.estado === 'error' && envio.motivo ? `<div style="color:var(--danger); font-size:11px; max-width:220px; margin-top:3px">${esc(envio.motivo)}</div>` : '';
  return `<span class="${e.clase}" title="${esc(e.ayuda)}">${esc(e.texto)}</span>${motivo}`;
}
/* PLANILLA-ESTADO:FIN */
function filaAceptada(e, comunidadesById, envios = new Map()){
  const p = e.payload || {};
  const c = p.contact || {};
  const nombre = c.name || [c.first_name, c.last_name].filter(Boolean).join(' ') || '—';
  const comunidad = comunidadesById.get(e.comunidad_id);
  return `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(e.recibido_en)}<div class="sub" style="margin:0">${haceCuanto(e.recibido_en)}</div></td>
    <td><span class="pill pill-ok">Aceptado</span></td>
    <td>${pillPlanilla(envios.get(e.id))}</td>
    <td class="mono">${canalPill(e.telefono_id)} ${esc(idVisible(e.telefono_id, p))}</td>
    <td>${esc(nombre)}</td>
    <td>${comunidad ? esc(comunidad) : '<span class="pill badge-warn">Sin comunidad</span>'}</td>
    <td class="codeblock">${esc(p.community_id ?? '—')}</td>
    <td><details><summary class="pill" style="cursor:pointer">Ver JSON</summary><div class="codeblock" style="margin-top:6px">${esc(JSON.stringify(p, null, 2))}</div></details></td>
  </tr>`;
}
// Nombre del contacto dentro de un payload de ManyChat (aceptado o rechazado).
function nombreDePayload(p){
  const c = (p && p.contact) || {};
  return c.name || [c.first_name, c.last_name].filter(Boolean).join(' ') || '';
}
function filaRechazada(i){
  const p = i.payload || null; // los rechazos anteriores a db/009 no guardaron el contenido
  return `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(i.creado_en)}<div class="sub" style="margin:0">${haceCuanto(i.creado_en)}</div></td>
    <td><span class="pill pill-bad">Rechazado ${esc(i.estado)}</span></td>
    <td>—</td>
    <td class="mono">${i.telefono_id ? canalPill(i.telefono_id) + " " + esc(idVisible(i.telefono_id, p)) : "—"}</td>
    <td>${esc(nombreDePayload(p) || '—')}</td>
    <td>—</td>
    <td class="codeblock">${esc(i.comunidad_recibida ?? '—')}</td>
    <td style="font-size:12px; max-width:300px"><div style="color:var(--danger)">${esc(i.motivo)}</div>${p ? `<details style="margin-top:6px"><summary class="pill" style="cursor:pointer">Ver JSON</summary><div class="codeblock" style="margin-top:6px">${esc(JSON.stringify(p, null, 2))}</div></details>` : ''}</td>
  </tr>`;
}
// Aviso de "le escribió al número y todavía no eligió comunidad" (db/035). No es un contacto: no tiene comunidad.
function filaSinClasificar(s){
  const p = s.payload || null;
  return `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(s.recibido_en)}<div class="sub" style="margin:0">${haceCuanto(s.recibido_en)}</div></td>
    <td><span class="pill badge-warn" title="Le escribió al número pero no disparó ningún flow de comunidad. No cuenta como entrada a una comunidad hasta que elija una.">Sin clasificar</span></td>
    <td>—</td>
    <td class="mono">${canalPill(s.telefono_id)} ${esc(idVisible(s.telefono_id, p))}</td>
    <td>${esc(nombreDePayload(p) || '—')}</td>
    <td><span class="pill badge-warn">Sin comunidad</span></td>
    <td class="codeblock">${esc(s.mensaje ?? '—')}</td>
    <td>${p ? `<details><summary class="pill" style="cursor:pointer">Ver JSON</summary><div class="codeblock" style="margin-top:6px">${esc(JSON.stringify(p, null, 2))}</div></details>` : ''}</td>
  </tr>`;
}
const FILTROS_CRUDO = [['todos','Todos'], ['aceptados','Aceptados'], ['rechazados','Rechazados'], ['sin_clasificar','Sin clasificar'], ['planilla_error','Error en planilla']];
function renderCrudo(eventos, intentos, comunidadesById, filtro, envios = new Map(), sinClasificar = []){
  const conErrorPlanilla = eventos.filter(e => (envios.get(e.id) || {}).estado === 'error');
  const eventosVisibles = filtro === 'planilla_error' ? conErrorPlanilla : eventos;
  const items = [
    ...(filtro !== 'rechazados' && filtro !== 'sin_clasificar' ? eventosVisibles.map(e => ({ t: new Date(e.recibido_en).getTime(), html: filaAceptada(e, comunidadesById, envios) })) : []),
    ...(filtro !== 'aceptados' && filtro !== 'planilla_error' && filtro !== 'sin_clasificar' ? intentos.map(i => ({ t: new Date(i.creado_en).getTime(), html: filaRechazada(i) })) : []),
    ...(filtro === 'todos' || filtro === 'sin_clasificar' ? sinClasificar.map(s => ({ t: new Date(s.recibido_en).getTime(), html: filaSinClasificar(s) })) : []),
  ].sort((a, b) => b.t - a.t);
  const vacio = filtro === 'rechazados'
    ? 'Sin intentos rechazados — es lo esperado si todo funciona.'
    : filtro === 'sin_clasificar'
    ? 'Sin avisos de personas que escribieron y no eligieron comunidad (o la respuesta por defecto de ManyChat todavía no avisa — ver docs/how-to/configurar-webhook-manychat.md).'
    : filtro === 'planilla_error'
    ? 'Sin errores al escribir en la planilla — es lo esperado si todo funciona.'
    : 'Sin eventos todavía — necesita el webhook de ManyChat configurado (ver docs/how-to/configurar-webhook-manychat.md).';
  const rows = items.length ? items.map(x => x.html).join('') : `<tr class="empty-row"><td colspan="8">${vacio}</td></tr>`;
  const conteo = { todos: eventos.length + intentos.length + sinClasificar.length, aceptados: eventos.length, rechazados: intentos.length, sin_clasificar: sinClasificar.length, planilla_error: conErrorPlanilla.length };
  const chips = FILTROS_CRUDO.map(([k, label]) =>
    `<button class="btn${filtro === k ? ' btn-on' : ''}" type="button" data-crudo-filtro="${k}">${label} (${conteo[k]})</button>`).join('');
  return `<div class="card"><h3>Registro de eventos recibidos de ManyChat</h3>
    <div class="sub">Cada POST que un flow envía al CRM aparece acá: <b>Aceptado</b> si se guardó, <b>Rechazado</b> (con el código y el motivo) si el CRM lo rechazó. Incluye duplicados y reintentos — acá se ven los últimos 200 de cada tipo; el botón <b>Exportar CSV</b> descarga toda la historia del cliente elegido (con el período y la comunidad de los filtros de arriba, si hay alguno). Con una comunidad elegida, los rechazados se filtran por el id de comunidad que mandó el flow. Nunca se edita ni se borra una fila acá. Los <b>Sin clasificar</b> son personas que le escribieron al número y no eligieron comunidad: no son entradas a ninguna comunidad (no cambian la atribución) y quedan acá para poder contactarlas. Los rechazos guardan el contenido completo del POST (botón Ver JSON). Los que no identifican a un cliente (encabezados ausentes o cliente inexistente) se guardan aparte y no se ven acá.</div>
    ${notaNombre}
    ${avisoLimite(eventos.length, LIMITE_CRUDO, 'Aceptados')}${avisoLimite(intentos.length, LIMITE_CRUDO, 'Rechazados')}${avisoLimite(sinClasificar.length, LIMITE_CRUDO, 'Sin clasificar')}${avisoLimite(envios.size, LIMITE_ENVIOS_PLANILLA, 'El estado de la planilla')}
    <div style="display:flex; gap:8px; margin:12px 0 0; flex-wrap:wrap">${chips}</div>
    <div style="display:flex; gap:14px; align-items:center; margin:10px 0 12px; flex-wrap:wrap">
      <button class="btn" id="crudoRefresh" type="button">Actualizar</button>
      <label style="font-size:12px; color:var(--text-muted); display:flex; gap:6px; align-items:center"><input type="checkbox" id="crudoAuto"> Actualizar cada 30 s</label>
      <span class="sub" style="margin:0">cargado ${fmtFecha(new Date())}</span>
    </div>
    <div style="display:flex; gap:14px; align-items:center; margin:0 0 12px; flex-wrap:wrap">
      <button class="btn" id="crudoExport" type="button">${hayFiltroDatos(filtroDatos()) ? 'Exportar CSV (según los filtros)' : 'Exportar CSV (toda la base)'}</button>
      <label style="font-size:12px; color:var(--text-muted); display:flex; gap:6px; align-items:center">Separador
        <select id="crudoSep" style="background:var(--panel-raised); border:1px solid var(--border-strong); color:#fff; font-size:12px; padding:6px 8px; border-radius:var(--r-in)">
          <option value=";">; (Excel en español)</option>
          <option value=",">, (estándar)</option>
        </select></label>
      <span class="sub" id="crudoExportEstado" style="margin:0"></span>
    </div>
    <div class="tbl-wrap"><table><thead><tr><th>Recibido</th><th>Resultado</th><th>Planilla <span class="hint" title="Resultado de enviar el contacto a la planilla de Google (n8n): Registrado, Ignorado (Instagram) o Error. Sin registro = n8n no avisó.">ⓘ</span></th><th>Contacto</th>${thNombre}<th>Comunidad asignada</th><th>Texto recibido</th><th>Detalle</th></tr></thead><tbody>${rows}</tbody></table></div>
  </div>`;
}
/* ---------- Contactos repetidos (db/032) ---------- */
async function loadContactosRepetidos(f){
  const { data, error } = await supabase.rpc('contactos_repetidos', {
    p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null, p_comunidad: f.comunidad || null, p_limite: 2000,
  });
  if (error) { console.warn('contactos_repetidos:', error.message); return null; }
  return data || null;
}
const MAX_FILAS_REPETIDOS = 100;
function renderRepetidos(datos, comunidades, f){
  // El período y la comunidad son los filtros de arriba (los mismos de toda la pestaña).
  if (!datos) return `<div class="card"><h3>Contactos repetidos</h3><div class="sub">No se pudo cargar. El registro de eventos de abajo no cambia.</div></div>`;
  const r = datos.resumen || {};
  const todas = Array.isArray(datos.filas) ? datos.filas : [];
  const filas = filtrarRepetidos(todas, f.tipo);
  const chips = TIPOS_REPETIDO.map(([k, label]) => {
    const n = k === 'todos' ? Number(r.contactos_repetidos) || 0 : k === 'misma' ? Number(r.misma_comunidad) || 0 : Number(r.varias_comunidades) || 0;
    return `<button class="btn${f.tipo === k ? ' btn-on' : ''}" type="button" data-rep-tipo="${k}">${label} (${fmtInt(n)})</button>`;
  }).join('');
  const visibles = filas.slice(0, MAX_FILAS_REPETIDOS);
  const cuerpo = visibles.length ? visibles.map(x => `<tr>
      <td class="mono" style="white-space:nowrap">${canalPill(x.telefono_id)} ${esc(idVisible(x.telefono_id, { contact: { ig_username: x.usuario_instagram } }))}</td>
      <td>${esc(x.nombre || '—')}</td>
      <td class="num"><b>${fmtInt(x.veces)}</b></td>
      <td class="mono">${fmtFecha(x.primera)}</td>
      <td class="mono">${fmtFecha(x.ultima)}</td>
      <td>${esc(intervaloRepetido(x))}</td>
      <td>${(x.comunidades || []).map(esc).join(', ')}</td>
    </tr>`).join('') : `<tr class="empty-row"><td colspan="7">${Number(r.contactos_repetidos) ? 'Ningún contacto de este tipo en el período.' : 'No hay contactos repetidos en el período elegido.'}</td></tr>`;
  const nota = filas.length > MAX_FILAS_REPETIDOS ? `Mostrando los ${MAX_FILAS_REPETIDOS} con más registros de ${fmtInt(filas.length)}; el CSV trae todos.` : '';
  return `<div class="card"><h3>Contactos repetidos</h3>
    <div class="sub">Personas que tienen más de un registro en el CRM: por pruebas, porque entraron a una comunidad, salieron y volvieron, o tocaron más de una vez. Se cuentan los eventos aceptados de toda la historia (no solo los últimos 200). El CRM no puede saber el motivo: acá se ven los datos para decidirlo. Con una comunidad elegida solo se cuentan los eventos de esa comunidad.</div>
    ${kpiGrid([
      [fmtInt(r.contactos_repetidos), `Contactos repetidos (de ${fmtInt(r.contactos)} contactos)`],
      [fmtInt(r.registros_de_mas), 'Registros de más (eventos − 1 por contacto)'],
      [fmtInt(r.misma_comunidad), 'Repetidos dentro de una misma comunidad'],
      [fmtInt(r.varias_comunidades), 'Aparecen en más de una comunidad'],
    ])}
    <div style="display:flex; gap:8px; margin:12px 0; flex-wrap:wrap; align-items:center">${chips}
      <button class="btn" id="repExport" type="button" ${filas.length ? '' : 'disabled'}>Exportar CSV (${fmtInt(filas.length)})</button>
      <span class="sub" id="repExportEstado" style="margin:0">${esc(nota)}</span></div>
    <div class="tbl-wrap"><table><thead><tr><th>Contacto</th><th>Nombre</th><th class="num">Veces</th><th>Primer registro</th><th>Último registro</th><th>Entre el primero y el último</th><th>Comunidades</th></tr></thead><tbody>${cuerpo}</tbody></table></div>
  </div>`;
}
function exportarCsvRepetidos(datos, f){
  const sep = state.crudoSep || ';';
  const filas = filtrarRepetidos((datos && datos.filas) || [], f.tipo);
  const cab = ['canal', 'contacto', 'usuario_instagram', 'nombre', 'veces', 'primer_registro_ar', 'ultimo_registro_ar', 'comunidades', 'cantidad_comunidades'];
  const lineas = filas.map(x => [
    celdaCsv(esInstagram(x.telefono_id) ? 'Instagram' : 'WhatsApp'), celdaContacto(x.telefono_id), celdaCsv(x.usuario_instagram), celdaCsv(x.nombre),
    celdaCsv(x.veces), celdaCsv(fechaAr(x.primera)), celdaCsv(fechaAr(x.ultima)), celdaCsv((x.comunidades || []).join(' | ')), celdaCsv(x.n_comunidades),
  ].join(sep));
  const csv = [cab.map(celdaCsv).join(sep), ...lineas].join('\r\n') + '\r\n';
  const cliente = state.clientes.find(c => c.id === state.clienteId);
  const nombre = `contactos_repetidos_${cliente ? cliente.slug : 'cliente'}_${fechaAr(new Date()).slice(0, 10)}.csv`;
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  const el = document.getElementById('repExportEstado'); if (el) el.textContent = `Listo: ${filas.length} contactos → ${nombre}`;
}
function wireRepetidos(datos){
  const f = state.repetidos || (state.repetidos = { tipo: 'todos' });
  document.querySelectorAll('[data-rep-tipo]').forEach(b => { b.onclick = () => { f.tipo = b.dataset.repTipo; renderAll(); }; });
  const exp = document.getElementById('repExport');
  if (exp) exp.onclick = () => exportarCsvRepetidos(datos, f);
}

/* ---------- Exportar CSV de Data_Cruda: toda la historia del cliente, no solo las 200 filas visibles ---------- */
const COLUMNAS_CSV = ['fecha_hora_ar','fecha_hora_utc','resultado','codigo_http','canal','contacto','usuario_instagram','nombre','comunidad','comunidad_enviada','mensaje_de_la_persona','motivo_rechazo','payload_json'];
const fechaAr = v => v ? new Date(v).toLocaleString('sv-SE', { timeZone:'America/Argentina/Buenos_Aires' }) : '';
// Toda celda va entre comillas. Si empieza con = + - @ (o tab/CR) se antepone ' para que Excel no la ejecute como fórmula
// (los nombres de perfil los escribe cualquiera).
function celdaCsv(v){
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
// Un teléfono (solo dígitos) va como ="…" para que Excel lo muestre completo y no como 5,49E+12.
const celdaContacto = id => /^\d{8,}$/.test(String(id ?? '')) ? '="' + id + '"' : celdaCsv(id);
function construirCsv(eventos, intentos, comunidadesById, sep){
  const items = [
    ...eventos.map(e => {
      const p = e.payload || {}, c = p.contact || {};
      const nombre = c.name || [c.first_name, c.last_name].filter(Boolean).join(' ') || '';
      return { t: new Date(e.recibido_en).getTime(), celdas: [
        celdaCsv(fechaAr(e.recibido_en)), celdaCsv(e.recibido_en), celdaCsv('Aceptado'), celdaCsv(200),
        celdaCsv(esInstagram(e.telefono_id) ? 'Instagram' : 'WhatsApp'), celdaContacto(e.telefono_id), celdaCsv(c.ig_username),
        celdaCsv(nombre), celdaCsv(comunidadesById.get(e.comunidad_id)), celdaCsv(p.community_id),
        celdaCsv(c.last_input_text), celdaCsv(''), celdaCsv(JSON.stringify(p)),
      ] };
    }),
    ...intentos.map(i => {
      const p = i.payload || null, c = (p && p.contact) || {};
      return { t: new Date(i.creado_en).getTime(), celdas: [
        celdaCsv(fechaAr(i.creado_en)), celdaCsv(i.creado_en), celdaCsv('Rechazado'), celdaCsv(i.estado),
        celdaCsv(i.telefono_id ? (esInstagram(i.telefono_id) ? 'Instagram' : 'WhatsApp') : ''), celdaContacto(i.telefono_id), celdaCsv(c.ig_username),
        celdaCsv(nombreDePayload(p)), celdaCsv(''), celdaCsv(i.comunidad_recibida), celdaCsv(c.last_input_text), celdaCsv(i.motivo),
        celdaCsv(p ? JSON.stringify(p) : ''),
      ] };
    }),
  ].sort((a, b) => b.t - a.t);
  return [COLUMNAS_CSV.map(celdaCsv).join(sep), ...items.map(x => x.celdas.join(sep))].join('\r\n') + '\r\n';
}
// Trae todas las filas del cliente de a 1000 (el máximo por consulta). El orden secundario por id evita saltear o repetir filas entre páginas.
async function traerTodo(tabla, columnaFecha, filtros = null, columnaComunidad = null){
  const filas = [], PAG = 1000;
  for (let desde = 0; desde < 200000; desde += PAG) {
    const base = supabase.from(tabla).select('*').eq('cliente_id', state.clienteId);
    const { data, error } = await aplicarFiltrosDatos(base, filtros, columnaFecha, columnaComunidad)
      .order(columnaFecha, { ascending:false }).order('id', { ascending:false }).range(desde, desde + PAG - 1);
    if (error) throw error;
    filas.push(...(data || []));
    if (!data || data.length < PAG) break;
  }
  return filas;
}
function estadoExport(texto){ const el = document.getElementById('crudoExportEstado'); if (el) el.textContent = texto; }
async function exportarCsvCrudo(){
  if (state.exportando) return;
  state.exportando = true;
  const btn = document.getElementById('crudoExport');
  if (btn) btn.disabled = true;
  estadoExport('Exportando…');
  try {
    const sep = state.crudoSep || ';';
    const [eventos, intentos, comunidades] = await Promise.all([
      traerTodo('evento_crudo', 'recibido_en', filtroDatos(), 'comunidad_id'),
      traerTodo('webhook_intento', 'creado_en', filtroDatos(), 'comunidad_recibida').catch(() => []),
      loadComunidades(),
    ]);
    const csv = construirCsv(eventos, intentos, new Map(comunidades.map(c => [c.id, c.nombre])), sep);
    const cliente = state.clientes.find(c => c.id === state.clienteId);
    const nombre = `data_cruda_${cliente ? cliente.slug : 'cliente'}_${fechaAr(new Date()).slice(0, 10)}.csv`;
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type:'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    estadoExport(`Listo: ${eventos.length + intentos.length} filas (${eventos.length} aceptados, ${intentos.length} rechazados) → ${nombre}`);
  } catch (err) {
    estadoExport('Error al exportar: ' + err.message);
  } finally {
    state.exportando = false;
    const b = document.getElementById('crudoExport');
    if (b) b.disabled = false;
  }
}

let crudoTimer = null;
// El refresco automático se salta mientras hay una exportación en curso.
const refrescarCrudo = () => { if (!state.exportando) renderAll(); };
function wireCrudo(){
  document.querySelectorAll('[data-crudo-filtro]').forEach(b => {
    b.onclick = () => { state.crudoFiltro = b.dataset.crudoFiltro; renderAll(); };
  });
  document.getElementById('crudoRefresh').onclick = () => renderAll();
  document.getElementById('crudoExport').onclick = exportarCsvCrudo;
  const sepSel = document.getElementById('crudoSep');
  sepSel.value = state.crudoSep || ';';
  sepSel.onchange = () => { state.crudoSep = sepSel.value; };
  const auto = document.getElementById('crudoAuto');
  auto.checked = !!state.crudoAuto;
  auto.onchange = () => { state.crudoAuto = auto.checked; if (auto.checked) crudoTimer = setInterval(refrescarCrudo, 30000); else clearInterval(crudoTimer); };
  if (state.crudoAuto) crudoTimer = setInterval(refrescarCrudo, 30000);
}

/* FORMULARIOS:INICIO */
// Límites de filas que pide cada lista. Si una lista llega justo al límite, puede haber más que no se ven: se avisa en pantalla.
const LIMITE_CRUDO = 200, LIMITE_ENVIOS_PLANILLA = 1000, LIMITE_RECHAZADOS_FORM = 500, LIMITE_ENCUENTROS = 20000;
const avisoLimite = (n, limite, que) => n >= limite
  ? `<div class="sub" style="color:var(--warn)">⚠ ${esc(que)}: llegó al límite de ${fmtInt(limite)} filas, así que puede haber más que no se ven. Acotá el período o la comunidad.</div>` : '';
// Respuestas de los formularios de la landing del cliente (db/052). Cada envío se guarda en landings.form_submissions (Supabase de las landings) y
// la función respuestas_formularios las trae para el cliente elegido (landing con el mismo nombre interno que el slug del cliente). Solo Marketing.
const CRM_FORM_OK = ['copiada', 'ya estaba'];
function pillCrmForm(crm){
  if (!crm) return '<span class="na" title="Este formulario no copia las altas a la ficha del CRM">—</span>';
  const ok = CRM_FORM_OK.some(p => String(crm).startsWith(p));
  const ayuda = ok ? 'La persona quedó en la ficha del CRM con la etiqueta lead_formulario' : 'No se pudo copiar a la ficha del CRM; la respuesta está guardada igual';
  return `<span class="pill ${ok ? 'pill-ok' : 'badge-warn'}" title="${esc(ayuda)}">${esc(crm)}</span>`;
}
function formulariosDeFilas(filas){
  const m = new Map();
  for (const f of filas || []) {
    const x = m.get(f.form_id) || { id: f.form_id, nombre: f.form_name || 'Formulario', n: 0 };
    x.n += 1; m.set(f.form_id, x);
  }
  return [...m.values()];
}
const NOMBRE_PAGINA = { 'la-escapada':'La Escapada', 'cortado-en-jarrito':'Cortado en Jarrito', 'cortado-home':'Cortado en Jarrito · Home', 'el-enjambre':'El Enjambre', 'la-comunidad':'La Comunidad' };
const nombrePagina = (slug) => NOMBRE_PAGINA[slug] || slug || '—';
const filtrarFormularios = (filas, formId) => (filas || []).filter(f => !formId || f.form_id === formId);
function resumenFormularios(filas, ahora = Date.now()){
  const l = filas || [];
  return {
    total: l.length,
    ultimos7: l.filter(f => ahora - new Date(f.creado_en).getTime() < 7 * 86400000).length,
    copiadas: l.filter(f => f.crm && CRM_FORM_OK.some(p => String(f.crm).startsWith(p))).length,
    conProblema: l.filter(f => f.crm && !CRM_FORM_OK.some(p => String(f.crm).startsWith(p))).length,
  };
}
// Una columna por pregunta (por su texto), en el orden en que aparecen.
function columnasFormularios(filas){
  const cols = [];
  for (const f of filas || []) for (const a of f.answers || []) if (!cols.includes(a.label)) cols.push(a.label);
  return cols;
}
function origenFormulario(f){
  const utm = [f.utm_source, f.utm_medium, f.utm_campaign].filter(Boolean).join(' · ');
  return utm || (f.referrer ? 'Referido' : 'Directo');
}
function csvFormularios(filas, conPagina = false){
  const cols = columnasFormularios(filas);
  const lineas = [['Fecha y hora (AR)', 'Fecha y hora (UTC)', ...(conPagina ? ['Página'] : []), 'Formulario', ...cols, 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'Dispositivo', 'País', 'En el CRM'].map(celdaCsv).join(';')];
  for (const f of filas || []) {
    const porPregunta = new Map((f.answers || []).map(a => [a.label, a.value]));
    lineas.push([fechaAr(f.creado_en), f.creado_en, ...(conPagina ? [nombrePagina(f.landing)] : []), f.form_name || '', ...cols.map(c => porPregunta.get(c) ?? ''),
      f.utm_source, f.utm_medium, f.utm_campaign, f.utm_content, f.device, f.country, f.crm].map(celdaCsv).join(';'));
  }
  return lineas.join('\r\n') + '\r\n';
}
// Envíos que NO se guardaron (db/053): "descartado" = parecía un robot; "error" = falló una validación.
function motivoRechazoForm(tipo, motivo){
  const m = String(motivo || '');
  if (tipo === 'form_descartado') {
    if (m === 'sin_interaccion') return 'Se envió sin ningún clic, toque ni tecla en la página: parece un robot que mandó el envío directo';
    if (m === 'campo_trampa_completo') return 'Se llenó el campo oculto anti-robots (un robot, o el autocompletado del navegador)';
    const r = m.match(/^demasiado_rapido_(\d+)ms$/);
    if (r) return 'Enviado ' + r[1] + ' ms después de mostrarse el formulario (menos de 0,8 s: parece un robot, o un autocompletado muy rápido)';
    return m || 'Sin detalle';
  }
  const e = m.match(/^(\d{3}): ([\s\S]*)$/);
  return e ? e[2] + ' (código ' + e[1] + ')' : (m || 'Sin detalle');
}
function renderRechazadosFormularios(filas){
  if (!filas) return '<div class="card"><h3>Envíos rechazados</h3><div class="sub">No se pudieron cargar. Las respuestas de arriba no cambian.</div></div>';
  const desc = filas.filter(x => x.tipo === 'form_descartado').length;
  const rows = filas.length ? filas.map(x => `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(x.creado_en)}<div class="sub" style="margin:0">${haceCuanto(x.creado_en)}</div></td>
    <td>${x.tipo === 'form_descartado' ? '<span class="pill" title="Parecía un robot: respondió gracias pero no se guardó">Descartado</span>' : '<span class="pill pill-bad" title="Falló una validación: la persona vio el aviso y no se guardó">Con error</span>'}</td>
    <td>${esc(motivoRechazoForm(x.tipo, x.motivo))}</td>
    <td class="sub">${x.device ? (x.device === 'mobile' ? 'Celular' : 'Computadora') : '—'}${x.country ? ' · ' + esc(x.country) : ''}</td>
  </tr>`).join('') : '<tr class="empty-row"><td colspan="4">Sin envíos rechazados en este período — es lo esperado si todo funciona.</td></tr>';
  return `<div class="card"><h3>Envíos rechazados (${fmtInt(filas.length)})</h3>${avisoLimite(filas.length, LIMITE_RECHAZADOS_FORM, 'Envíos rechazados')}
    <div class="sub">Intentos de enviar el formulario que <b>no se guardaron</b>. <b>Descartado</b> (${fmtInt(desc)}): el sistema creyó que era un robot; la persona vio “gracias” igual. <b>Con error</b> (${fmtInt(filas.length - desc)}): falló una validación (por ejemplo, no tildó la aceptación o el teléfono no es válido) y la persona vio el aviso. Si una persona real dice que se registró y no está en las respuestas, buscá acá a esa hora. Se ven hasta 500, con el mismo período de arriba.</div>
    <div class="tbl-wrap"><table><thead><tr><th>Cuándo</th><th>Qué pasó</th><th>Motivo</th><th>Dispositivo</th></tr></thead><tbody>${rows}</tbody></table></div>
  </div>`;
}
// ---- Personas: la vista por persona de los formularios (una fila por persona, no por envío) ----
// Con el modelo de registro por landings, cada alta es un envío de formulario. Acá se agrupan por persona (teléfono, o email, o el envío suelto).
const PERSONA_NOMBRE = /nombre/i, PERSONA_BARRIO = /barrio/i, PERSONA_TEL = /tel[eé]fono|whats|celu/i, PERSONA_MAIL = /e-?mail|correo|mail/i, PERSONA_NEWS = /news|suscri|bolet[ií]n/i;
const respuestaDe = (f, re) => { const a = (f.answers || []).find(x => re.test(x.label || '') && x.value); return a ? String(a.value).trim() : ''; };
const soloDigitos = (v) => String(v || '').replace(/\D/g, '');
function personasDeFilas(filas){
  const m = new Map();
  for (const f of [...(filas || [])].sort((a, b) => new Date(a.creado_en) - new Date(b.creado_en))) {
    const tel = respuestaDe(f, PERSONA_TEL), mail = respuestaDe(f, PERSONA_MAIL);
    const dig = soloDigitos(tel);
    const key = dig.length >= 8 ? 'tel:' + dig.slice(-10) : mail ? 'mail:' + mail.toLowerCase() : 'envio:' + f.id;
    const p = m.get(key) || { key, nombre: '', barrio: '', email: '', tel: '', newsletter: false, whatsapp: false, primera: f.creado_en, ultima: f.creado_en, envios: [] };
    p.nombre = respuestaDe(f, PERSONA_NOMBRE) || p.nombre;
    p.barrio = respuestaDe(f, PERSONA_BARRIO) || p.barrio;
    p.email = mail || p.email; p.tel = tel || p.tel;
    if (PERSONA_NEWS.test(f.form_name || '') || (f.answers || []).some(a => PERSONA_NEWS.test(a.label || '') && a.value && !/^(no|false)$/i.test(String(a.value).trim()))) p.newsletter = true;
    if (dig.length >= 8) p.whatsapp = true;
    p.ultima = f.creado_en; p.envios.push(f); m.set(key, p);
  }
  return [...m.values()].sort((a, b) => new Date(b.ultima) - new Date(a.ultima));
}
const nombreDePersona = (p) => p.nombre || (p.email ? p.email.split('@')[0] : '') || 'Sin nombre';
const inicialesDe = (p) => nombreDePersona(p).split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '?';
function ocultarMail(v){ const [l, d] = String(v || '').split('@'); return d ? l.slice(0, 7) + (l.length > 7 ? '…' : '') + '@…' : ''; }
function ocultarTel(v){ const d = soloDigitos(v); return d.length >= 8 ? '+' + d.slice(0, 4) + '••••' + d.slice(-4) : ''; }
function actividadDePersona(p){
  const u = p.envios[p.envios.length - 1];
  const que = p.envios.length === 1 ? 'Se sumó por la web' : 'Completó “' + (u.form_name || 'un formulario') + '”';
  return que + ' · ' + fmtFecha(u.creado_en);
}
function resumenPersonas(personas, ahora = Date.now()){
  const l = personas || [];
  return { total: l.length, newsletter: l.filter(p => p.newsletter).length, whatsapp: l.filter(p => p.whatsapp).length, nuevas7: l.filter(p => ahora - new Date(p.primera).getTime() < 7 * 86400000).length };
}
function filtrarPersonas(personas, { q = '', barrio = '' } = {}){
  const t = String(q || '').trim().toLowerCase();
  return (personas || []).filter(p => (!barrio || p.barrio === barrio) && (!t || (nombreDePersona(p) + ' ' + p.email).toLowerCase().includes(t)));
}
function csvPersonas(personas){
  const lineas = [['Nombre', 'Barrio', 'Email', 'Teléfono', 'Entró por', 'Newsletter', 'WhatsApp', 'Primer envío (AR)', 'Última actividad (AR)', 'Envíos'].map(celdaCsv).join(';')];
  for (const p of personas || []) lineas.push([nombreDePersona(p), p.barrio, p.email, p.tel, 'Web', p.newsletter ? 'Sí' : 'No', p.whatsapp ? 'Sí' : 'No', fechaAr(p.primera), fechaAr(p.ultima), p.envios.length].map(celdaCsv).join(';'));
  return lineas.join('\r\n') + '\r\n';
}
function renderFichaPersona(p){
  if (!p) return '<div class="card" style="margin:0"><div class="sub" style="margin:0">Tocá una persona para ver su ficha y su línea de tiempo.</div></div>';
  const linea = [...p.envios].reverse().map(f => '<div style="margin:0 0 10px"><div class="mono" style="font-size:12px">' + esc(fmtFecha(f.creado_en)) + '</div><div>' + esc(f.form_name || 'Formulario') + '</div></div>').join('');
  return '<div class="card" style="margin:0"><h3 style="margin:0">' + esc(nombreDePersona(p)) + '</h3>'
    + '<div class="sub" style="margin:2px 0 10px">' + esc([p.barrio, ocultarMail(p.email), ocultarTel(p.tel)].filter(Boolean).join(' · ') || 'Sin más datos') + '</div>'
    + '<div style="display:flex; gap:6px; flex-wrap:wrap; margin:0 0 12px"><span class="pill">Entró por: Web</span>' + (p.newsletter ? '<span class="pill pill-ok">Newsletter</span>' : '') + (p.whatsapp ? '<span class="pill pill-ok">Dejó WhatsApp</span>' : '') + '</div>'
    + '<div class="sub" style="margin:0 0 6px"><b>Línea de tiempo</b></div>' + linea + '</div>';
}
function renderPersonas(personas, ui = {}){
  const barrios = [...new Set((personas || []).map(p => p.barrio).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const vis = filtrarPersonas(personas, ui);
  const sel = vis.find(p => p.key === ui.sel) || null;
  const r = resumenPersonas(personas);
  const filas = vis.length ? vis.map(p => '<tr data-persona="' + esc(p.key) + '" style="cursor:pointer' + (sel && sel.key === p.key ? '; background:var(--panel-raised)' : '') + '">'
    + '<td><b>' + esc(nombreDePersona(p)) + '</b></td><td>' + (p.barrio ? esc(p.barrio) : '<span class="na">—</span>') + '</td>'
    + '<td><span class="pill">Web</span></td><td>' + (p.newsletter ? '<span class="pill pill-ok">Suscripta/o</span>' : '<span class="na">—</span>') + '</td>'
    + '<td>' + (p.whatsapp ? 'Sí' : '<span class="na">No</span>') + '</td><td class="sub">' + esc(actividadDePersona(p)) + '</td></tr>').join('')
    : '<tr class="empty-row"><td colspan="6">Todavía no hay personas con estos filtros.</td></tr>';
  return '<div class="card"><h3>Personas</h3>'
    + '<div class="sub">Una fila por persona (no por envío): quienes entraron por los formularios de la landing, agrupadas por teléfono o email. Entran más puertas (el bot de WhatsApp, eventos, encuestas) cuando existan esas fuentes en el CRM.</div>'
    + kpiGrid([[fmtInt(r.total), 'Personas'], [fmtInt(r.newsletter), 'Suscriptas a la newsletter'], [fmtInt(r.whatsapp), 'Dejaron su WhatsApp'], [fmtInt(r.nuevas7), 'Nuevas esta semana']])
    + '<div class="filters" style="display:flex; gap:10px; align-items:center; margin:0 0 12px; flex-wrap:wrap"><span class="pill pill-ok">Entró por la web (' + fmtInt(r.total) + ')</span>'
    + '<select id="perBarrio" aria-label="Barrio"><option value="">Todos los barrios</option>' + barrios.map(b => '<option value="' + esc(b) + '"' + (ui.barrio === b ? ' selected' : '') + '>' + esc(b) + '</option>').join('') + '</select>'
    + '<input type="search" id="perBuscar" placeholder="Buscar por nombre o mail" value="' + esc(ui.q || '') + '" aria-label="Buscar por nombre o mail">'
    + '<button class="btn" id="perExport" type="button">Descargar CSV de personas</button></div>'
    + '<div style="display:flex; flex-wrap:wrap; gap:14px; align-items:flex-start"><div style="flex:2 1 520px; min-width:0">'
    + '<div class="tbl-wrap"><table><thead><tr><th>Nombre</th><th>Barrio</th><th>Entró por</th><th>Newsletter</th><th>WhatsApp</th><th>Última actividad</th></tr></thead><tbody>' + filas + '</tbody></table></div>'
    + '</div><div style="flex:1 1 260px; min-width:0">' + renderFichaPersona(sel) + '</div></div></div>';
}
function renderFormularios(filas, formId, f, limite, rechazados = undefined, uiPersonas = {}, todas = false){
  const forms = formulariosDeFilas(filas);
  const vis = filtrarFormularios(filas, formId);
  const r = resumenFormularios(vis);
  const chips = forms.length > 1
    ? `<div style="display:flex; gap:8px; margin:0 0 12px; flex-wrap:wrap"><button class="btn${!formId ? ' btn-on' : ''}" type="button" data-form-filtro="">Todos (${filas.length})</button>${forms.map(x => `<button class="btn${formId === x.id ? ' btn-on' : ''}" type="button" data-form-filtro="${esc(x.id)}">${esc(x.nombre)} (${x.n})</button>`).join('')}</div>` : '';
  const filaHtml = (x) => `<tr>
    <td class="mono" style="white-space:nowrap">${fmtFecha(x.creado_en)}<div class="sub" style="margin:0">${haceCuanto(x.creado_en)}</div></td>
    ${todas ? `<td>${esc(nombrePagina(x.landing))}</td>` : ''}
    <td>${esc(x.form_name || 'Formulario')}</td>
    <td>${(x.answers || []).map(a => `<div><span class="na">${esc(a.label)}:</span> ${a.value ? esc(a.value) : '—'}</div>`).join('')}</td>
    <td class="sub">${esc(origenFormulario(x))}${x.device ? `<div>${x.device === 'mobile' ? 'Celular' : 'Computadora'}${x.country ? ' · ' + esc(x.country) : ''}</div>` : ''}</td>
    <td>${pillCrmForm(x.crm)}</td>
    <td><button class="btn" type="button" data-form-borrar="${esc(x.id)}" title="Borrar esta respuesta (no se puede deshacer)">Borrar</button></td>
  </tr>`;
  const rows = vis.length ? vis.map(filaHtml).join('') : '<tr class="empty-row"><td colspan="${todas ? 7 : 6}">Todavía no hay respuestas en este período. Los formularios se arman y publican en Brújula (Editor de landings); cada envío aparece acá.</td></tr>';
  const recorte = filas.length >= limite ? `<div class="sub" style="color:var(--warn)">Se muestran las ${fmtInt(limite)} más nuevas. Acotá el período para ver otras; el CSV baja hasta 20.000.</div>` : '';
  return `<div class="card"><h3>Filtros</h3>
    <div class="filters" style="margin:8px 0">
      <label>Desde<input type="date" id="fdDesde" value="${esc(f.desde)}"></label>
      <label>Hasta<input type="date" id="fdHasta" value="${esc(f.hasta)}"></label>
      <button class="btn ${f.desde || f.hasta ? '' : 'on'}" id="fdLimpiar" type="button">Todo el histórico</button>
    </div>
    <div class="sub" style="margin:0">Las fechas son de Argentina y el día "hasta" está incluido.</div>
  </div>
  ${kpiGrid([[fmtInt(r.total), 'Respuestas'], [fmtInt(r.ultimos7), 'Últimos 7 días'], [fmtInt(r.copiadas), 'Copiadas a la ficha del CRM', null, 'Personas que quedaron en la ficha del CRM con la etiqueta lead_formulario (formularios que copian al CRM).'], [fmtInt(r.conProblema), 'Con problema al copiar', null, 'Respuestas guardadas pero que no se pudieron copiar a la ficha del CRM (por ejemplo, teléfono no válido).']])}
  <div id="personasBox">${renderPersonas(personasDeFilas(vis), uiPersonas)}</div>
  <div class="card"><h3>Respuestas de los formularios de la landing</h3>
    <div class="sub">Lo que completó cada persona en los formularios publicados desde Brújula, de lo más nuevo a lo más viejo. Incluye el origen (UTMs y dispositivo) y si la alta se copió a la ficha del CRM. Son datos personales: usalos solo para lo que la persona aceptó (cada formulario guarda el texto de la aceptación como una pregunta más). No se editan ni se borran desde el CRM; el borrado se hace en Brújula.</div>
    <div style="display:flex; gap:8px; margin:0 0 12px; flex-wrap:wrap; align-items:center">
      <button class="btn${todas ? '' : ' btn-on'}" type="button" data-form-alcance="cliente">Solo este cliente</button>
      <button class="btn${todas ? ' btn-on' : ''}" type="button" data-form-alcance="todas">Todas las páginas</button>
      <span class="sub" style="margin:0">${todas ? 'Se ven las respuestas de todas las páginas, sean o no de un cliente del CRM.' : 'Se ven las respuestas de las páginas asignadas al cliente elegido arriba.'}</span>
    </div>
    ${chips}
    <div style="display:flex; gap:14px; align-items:center; margin:0 0 12px; flex-wrap:wrap">
      <button class="btn" id="formRefresh" type="button">Actualizar</button>
      <button class="btn" id="formExport" type="button">Descargar CSV${f.desde || f.hasta ? ' (según el período)' : ''}</button>
      <span class="sub" id="formExportEstado" style="margin:0">cargado ${fmtFecha(new Date())}</span>
    </div>
    ${recorte}
    <div class="tbl-wrap"><table><thead><tr><th>Recibida</th>${todas ? '<th>Página</th>' : ''}<th>Formulario</th><th>Respuestas</th><th>Origen</th><th>En el CRM</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  </div>
  ${rechazados === undefined ? '' : renderRechazadosFormularios(rechazados)}`;
}
/* FORMULARIOS:FIN */

/* ENCUENTROS:INICIO */
// Pestaña Encuentros (db/056): quién se anotó a cada encuentro y el recordatorio por WhatsApp. Los encuentros se CARGAN y publican en Norte-KPI
// (clave __encuentros del contenido de la página); acá solo se ven. Las anotaciones son las respuestas del formulario oculto «enc-<id>» (db/055).
const PREFIJO_ENCUENTRO = 'enc-';
const valorRespuesta = (f, re) => ((f.answers || []).find(a => re.test(a.label) && a.value) || {}).value?.trim() || '';
// Quiénes se anotaron a un encuentro (sin repetir el mismo WhatsApp), del más nuevo al más viejo.
function anotadosDe(encuentro, filas){
  const vistos = new Set();
  const res = [];
  const lista = [...(filas || [])].sort((a, b) => String(b.creado_en).localeCompare(String(a.creado_en)));
  for (const f of lista) {
    if (f.form_id !== PREFIJO_ENCUENTRO + encuentro.id) continue;
    const whatsapp = valorRespuesta(f, /whats|tel/i);
    const k = soloDigitos(whatsapp).slice(-10) || f.id;
    if (vistos.has(k)) continue;
    vistos.add(k);
    res.push({ nombre: valorRespuesta(f, /nombre/i) || 'Sin nombre', whatsapp, fecha: f.creado_en });
  }
  return res;
}
const DIAS_ENC = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_ENC = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// «sábado 12 de diciembre, 17 h» (la fecha se guarda sin zona, hora de Argentina, y se lee tal cual).
function fechaLargaEncuentro(fecha){
  const d = new Date(fecha + ':00Z');
  if (Number.isNaN(d.getTime())) return fecha || '';
  const m = d.getUTCMinutes();
  return `${DIAS_ENC[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES_ENC[d.getUTCMonth()]}, ${d.getUTCHours()}${m ? ':' + String(m).padStart(2, '0') : ''} h`;
}
function mensajeRecordatorio(e){
  return `¡Hola! Te recordamos que te anotaste a “${e.titulo}” (${e.barrio}): ${fechaLargaEncuentro(e.fecha)}${e.lugar ? ', ' + e.lugar : ''}. ¡Te esperamos!`;
}
function linkWhatsApp(tel, texto){
  let d = soloDigitos(tel);
  if (d.length >= 10 && !d.startsWith('54')) d = '549' + d.replace(/^0/, '').replace(/^(\d{2,4})15/, '$1');
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}
function csvAnotados(e, anotados){
  const lineas = [['Encuentro', 'Nombre', 'WhatsApp', 'Se anotó (AR)'].map(celdaCsv).join(';')];
  for (const a of anotados) lineas.push([e.titulo, a.nombre, a.whatsapp, fechaAr(a.fecha)].map(celdaCsv).join(';'));
  return lineas.join('\r\n') + '\r\n';
}
// Primero lo que viene; los que ya pasaron, al final. `hoy` = fecha de Argentina con el mismo formato que `fecha` (AAAA-MM-DDTHH:MM).
function ordenarEncuentros(items, hoy){
  const asc = [...(items || [])].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return { proximos: asc.filter(e => e.fecha >= hoy), pasados: asc.filter(e => e.fecha < hoy).reverse() };
}
const hoyAr = (ahora = Date.now()) => new Date(ahora - 3 * 3600000).toISOString().slice(0, 16);
function resumenEncuentros(items, filas, hoy){
  const o = ordenarEncuentros(items, hoy);
  let anotados = 0; for (const e of items || []) anotados += anotadosDe(e, filas).length;
  return { total: (items || []).length, proximos: o.proximos.length, anotados };
}
function renderEncuentros(data, ui = {}, hoy = hoyAr()){
  const paginas = data.paginas || [];
  if (!paginas.length) return `<div class="card"><h3>Todavía no hay encuentros publicados</h3><div class="sub">Los encuentros se cargan y publican en Norte-KPI (pantalla Encuentros). Cuando haya uno publicado, aparece acá con quién se anotó.</div></div>`;
  const slug = paginas.some(p => p.landing === ui.pagina) ? ui.pagina : paginas[0].landing;
  const items = (paginas.find(p => p.landing === slug) || { encuentros: [] }).encuentros;
  const r = resumenEncuentros(items, data.filas, hoy);
  const abiertos = new Set(ui.abiertos || []);
  const { proximos, pasados } = ordenarEncuentros(items, hoy);
  const tarjeta = (e, pasado) => {
    const an = anotadosDe(e, data.filas);
    const cupo = Number(e.cupo) || 0;
    const pct = cupo ? Math.min(100, Math.round(an.length / cupo * 100)) : 0;
    const msg = mensajeRecordatorio(e);
    const abierto = abiertos.has(e.id);
    const tabla = abierto && an.length ? `<div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>Nombre</th><th>WhatsApp</th><th>Se anotó</th><th>Recordatorio</th></tr></thead><tbody>${an.map(a => `<tr><td><b>${esc(a.nombre)}</b></td><td>${esc(a.whatsapp)}</td><td class="sub">${fmtFecha(a.fecha)}</td><td><a class="btn" href="${esc(linkWhatsApp(a.whatsapp, msg))}" target="_blank" rel="noopener noreferrer">WhatsApp ↗</a></td></tr>`).join('')}</tbody></table></div>` : '';
    return `<div class="card" style="${pasado ? 'opacity:.75' : ''}">
      ${e.barrio ? `<span class="pill">${esc(e.barrio)}</span>` : ''}
      <h3 style="margin:6px 0 2px">${esc(e.titulo || 'Encuentro sin título')}</h3>
      <div class="sub">${esc(fechaLargaEncuentro(e.fecha))}${e.lugar ? ' · ' + esc(e.lugar) : ''}</div>
      <div style="height:10px; border:1px solid var(--border); border-radius:6px; margin:12px 0 4px; overflow:hidden"><div style="width:${pct}%; height:100%; background:var(--accent)"></div></div>
      <div class="sub" style="margin:0"><b>${fmtInt(an.length)} de ${fmtInt(cupo)} lugares</b>${cupo && an.length >= cupo ? ' · completo' : ''}</div>
      ${an.length === 0 ? '<div class="sub">Todavía no se anotó nadie.</div>' : `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px">
        <button class="btn" type="button" data-enc-abrir="${esc(e.id)}">${abierto ? 'Ocultar anotados' : `Ver los ${an.length} anotados`}</button>
        <button class="btn" type="button" data-enc-csv="${esc(e.id)}">Exportar lista</button>
        <button class="btn" type="button" data-enc-copiar="${esc(e.id)}">Copiar mensaje de recordatorio</button>
      </div>`}
      ${tabla}
    </div>`;
  };
  const selector = paginas.length > 1 ? `<label style="display:inline-flex; gap:6px; align-items:center">Página <select id="encPagina">${paginas.map(p => `<option value="${esc(p.landing)}"${p.landing === slug ? ' selected' : ''}>${esc(nombrePagina(p.landing))}</option>`).join('')}</select></label>` : `<span class="sub" style="margin:0">${esc(nombrePagina(slug))}</span>`;
  return `<div class="card"><h3>Encuentros de la comunidad</h3>
      <div class="sub">Quién se anotó a cada encuentro. Los encuentros se cargan y publican en <b>Norte-KPI</b> (pantalla Encuentros); acá se ve la lista de anotados, se exporta y se arma el recordatorio. Son datos personales: usalos solo para lo que la comunidad espera.</div>
      <div style="display:flex; gap:14px; align-items:center; margin:10px 0 0; flex-wrap:wrap">${selector}<button class="btn" id="encRefresh" type="button">Actualizar</button><span class="sub" id="encEstado" style="margin:0">cargado ${fmtFecha(new Date())}</span></div>
    </div>
    ${data.truncado ? `<div class="card"><div class="sub" style="color:var(--warn); margin:0">⚠ Se leyeron las ${fmtInt(LIMITE_ENCUENTROS)} respuestas más nuevas de todas las páginas: los anotados más viejos pueden no figurar.</div></div>` : ''}
    ${kpiGrid([[fmtInt(r.total), 'Encuentros publicados'], [fmtInt(r.proximos), 'Próximos'], [fmtInt(r.anotados), 'Anotados en total']])}
    ${proximos.length ? proximos.map(e => tarjeta(e, false)).join('') : '<div class="card"><div class="sub">No hay encuentros próximos.</div></div>'}
    ${pasados.length ? '<h3 style="margin:18px 0 8px">Ya pasaron</h3>' + pasados.map(e => tarjeta(e, true)).join('') : ''}`;
}
async function loadEncuentros(){
  const [pub, resp] = await Promise.all([
    supabase.rpc('encuentros_publicados'),
    supabase.rpc('respuestas_formularios_todas', { p_desde: null, p_hasta: null, p_limite: LIMITE_ENCUENTROS }),
  ]);
  const falta = (e) => e && (e.code === 'PGRST202' || /Could not find the function/i.test(e.message || ''));
  if (falta(pub.error) || falta(resp.error)) return { falta: true };
  if (pub.error) throw pub.error;
  if (resp.error) throw resp.error;
  const filas = (resp.data || []).filter(f => String(f.form_id || '').startsWith(PREFIJO_ENCUENTRO));
  return { paginas: pub.data || [], filas, truncado: (resp.data || []).length >= LIMITE_ENCUENTROS };
}
function wireEncuentros(data){
  const estado = (t) => { const el = document.getElementById('encEstado'); if (el) el.textContent = t; };
  const ui = () => (state.enc = state.enc || { abiertos: [] });
  const buscar = (id) => { for (const p of data.paginas) { const e = (p.encuentros || []).find(x => x.id === id); if (e) return e; } return null; };
  const sel = document.getElementById('encPagina'); if (sel) sel.onchange = () => { ui().pagina = sel.value; renderAll(); };
  document.getElementById('encRefresh').onclick = () => renderAll();
  document.querySelectorAll('[data-enc-abrir]').forEach(b => { b.onclick = () => { const a = new Set(ui().abiertos); const id = b.dataset.encAbrir; if (a.has(id)) a.delete(id); else a.add(id); ui().abiertos = [...a]; renderAll(); }; });
  document.querySelectorAll('[data-enc-csv]').forEach(b => { b.onclick = () => {
    const e = buscar(b.dataset.encCsv); if (!e) return;
    const url = URL.createObjectURL(new Blob(['\ufeff' + csvAnotados(e, anotadosDe(e, data.filas))], { type:'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'anotados-' + String(e.titulo || 'encuentro').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }; });
  document.querySelectorAll('[data-enc-copiar]').forEach(b => { b.onclick = async () => {
    const e = buscar(b.dataset.encCopiar); if (!e) return;
    try { await navigator.clipboard.writeText(mensajeRecordatorio(e)); estado('Mensaje copiado.'); } catch (_) { estado('No se pudo copiar; usá el botón WhatsApp de cada persona.'); }
  }; });
}
/* ENCUENTROS:FIN */

/* INTEGRACIONES:INICIO */
// Pestaña Integraciones: por dónde entran las personas al CRM y si cada fuente está recibiendo datos. Todo se calcula con lo que ya hay en la base (sin migración).
// Las fuentes de contenido (Instagram, YouTube) no son datos del CRM: se ven en Norte-KPI → Configuración → Integraciones.
const FUENTES_DIAS = { bot: 7, formularios: 14, encuentros: 30, miembros: 5, meta: 3 };
const FUENTE_ESTADO = {
  activa:    { texto: 'Recibiendo datos',        clase: 'pill pill-ok' },
  quieta:    { texto: 'Sin datos recientes',     clase: 'pill pill-warn' },
  sin_datos: { texto: 'Sin datos todavía',       clase: 'pill pill-bad' },
  falta:     { texto: 'Falta aplicar migración', clase: 'pill pill-bad' },
  no_leyo:   { texto: 'No se pudo leer',         clase: 'pill pill-bad' },
  etapa2:    { texto: 'Etapa 2',                 clase: 'pill' },
};
// Estado de una fuente con datos: d = { ultima (fecha ISO o null), falta, error }.
function estadoFuente(d, maxDias, ahora = Date.now()){
  if (!d) return 'no_leyo';
  if (d.falta) return 'falta';
  if (d.error) return 'no_leyo';
  if (!d.ultima) return 'sin_datos';
  const ms = ahora - new Date(d.ultima).getTime();
  return ms <= maxDias * 86400000 ? 'activa' : 'quieta';
}
function haceDias(fecha, ahora = Date.now()){
  if (!fecha) return 'nunca';
  const dias = Math.floor((ahora - new Date(fecha).getTime()) / 86400000);
  return dias <= 0 ? 'hoy' : dias === 1 ? 'ayer' : 'hace ' + dias + ' días';
}
// datos: { bot, formularios, encuentros, miembros, meta } con { ultima, n30, ... } cada uno (o null si no se pudo leer).
function fuentesDeDatos(datos, ahora = Date.now()){
  const d = datos || {};
  const ult = (x, maxDias) => ({ estado: estadoFuente(x, maxDias, ahora), cuando: x && x.ultima ? haceDias(x.ultima, ahora) : '' });
  const detalle = (x, maxDias, unidad) => {
    const u = ult(x, maxDias);
    if (u.estado === 'falta') return 'La base todavía no tiene la función necesaria. Ver las migraciones en db/.';
    if (u.estado === 'no_leyo') return 'No se pudo consultar esta fuente. Probá de nuevo en un rato.';
    if (u.estado === 'sin_datos') return 'Todavía no llegó nada.';
    return 'Último dato: ' + u.cuando + ' · ' + (x.n30 ?? 0) + ' ' + unidad + ' en los últimos 30 días.';
  };
  const miembrosD = d.miembros;
  const mEstado = ult(miembrosD, FUENTES_DIAS.miembros);
  return [
    { key: 'bot', grupo: 'personas', titulo: 'Bot de WhatsApp', sub: 'Alta por chat (ManyChat)', texto: 'Cada alta del bot llega al CRM por el webhook de ManyChat y queda en Data_Cruda.',
      estado: ult(d.bot, FUENTES_DIAS.bot).estado, detalle: detalle(d.bot, FUENTES_DIAS.bot, 'eventos') },
    { key: 'formularios', grupo: 'personas', titulo: 'Portada y suscripción', sub: 'Formularios de las landings y homes', texto: 'Lo que la gente completa en los formularios. Se ve en Respuestas_Formularios; se copia al CRM solo en los formularios que lo piden.',
      estado: ult(d.formularios, FUENTES_DIAS.formularios).estado, detalle: detalle(d.formularios, FUENTES_DIAS.formularios, 'envíos') + (d.formularios && d.formularios.copiadas != null && d.formularios.ultima ? ' · ' + d.formularios.copiadas + ' copiados al CRM.' : '') },
    { key: 'miembros', grupo: 'personas', titulo: 'Listas de miembros', sub: 'Conteo de los grupos de WhatsApp (Cargar miembros)', texto: 'Se cargan los lunes y jueves. De ahí salen los miembros que se quedan y la fuga real.',
      estado: mEstado.estado, detalle: miembrosD && !miembrosD.falta && !miembrosD.error && miembrosD.ultima ? 'Última carga: ' + mEstado.cuando + ' · ' + (miembrosD.conCarga ?? 0) + ' de ' + (miembrosD.total ?? 0) + ' comunidades con lista cargada.' : detalle(miembrosD, FUENTES_DIAS.miembros, 'cargas') },
    { key: 'encuentros', grupo: 'personas', titulo: 'Encuentros', sub: 'Anotación en la home de la comunidad', texto: 'Quien se anota a un encuentro desde la home queda en Respuestas_Formularios y pasa al CRM con la etiqueta encuentro. Los encuentros se cargan en Norte-KPI.',
      estado: ult(d.encuentros, FUENTES_DIAS.encuentros).estado, detalle: detalle(d.encuentros, FUENTES_DIAS.encuentros, 'anotaciones') + (d.encuentros && d.encuentros.ultima && d.encuentros.copiadas != null ? ' · ' + d.encuentros.copiadas + ' copiadas al CRM.' : '') },
    { key: 'meta', grupo: 'personas', titulo: 'Meta Ads', sub: 'Gasto y resultados de la pauta (Windsor)', texto: 'De acá salen la inversión y el costo por miembro de cada comunidad.',
      estado: ult(d.meta, FUENTES_DIAS.meta).estado, detalle: d.meta && d.meta.ultima ? 'Último dato de pauta: ' + haceDias(d.meta.ultima, ahora) + '.' : detalle(d.meta, FUENTES_DIAS.meta, 'filas') },
    { key: 'encuestas', grupo: 'otras', titulo: 'Encuestas', sub: 'Respuestas de miembros', texto: 'Todavía no hay una fuente de encuestas conectada.', estado: 'etapa2', detalle: '' },
  ];
}
function renderFuentes(fuentes){
  const tarjeta = (f) => {
    const e = FUENTE_ESTADO[f.estado] || FUENTE_ESTADO.no_leyo;
    return `<div class="card" style="margin:0;display:flex;flex-direction:column;gap:6px">
      <h3 style="margin:0">${esc(f.titulo)}</h3>
      <div class="sub" style="margin:0">${esc(f.sub)}</div>
      <div style="font-size:13px">${esc(f.texto)}</div>
      ${f.detalle ? `<div class="sub" style="margin:0">${esc(f.detalle)}</div>` : ''}
      <div style="margin-top:auto;padding-top:6px"><span class="${e.clase}">● ${esc(e.texto)}</span></div>
    </div>`;
  };
  const grupo = (g, titulo) => {
    const lista = fuentes.filter(f => f.grupo === g);
    return lista.length ? `<div class="sub" style="margin:14px 0 6px;font-weight:700;text-transform:uppercase;letter-spacing:.06em">${titulo}</div><div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">${lista.map(tarjeta).join('')}</div>` : '';
  };
  return `<div class="card"><h3>Integraciones</h3><div class="sub">Por dónde entran las personas al CRM y si cada fuente está recibiendo datos. El estado sale de lo que llegó a la base: no depende de que alguien lo marque a mano. Las fuentes de contenido (Instagram, YouTube) no son datos del CRM: se ven en Norte-KPI → Configuración → Integraciones.</div></div>${grupo('personas', 'Por dónde entran las personas')}${grupo('otras', 'Otras fuentes')}`;
}
async function loadFuentes(){
  const cli = state.clienteId;
  const desde30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const seguro = async (fn) => { try { return await fn(); } catch (e) { console.warn('fuentes:', e && e.message); return null; } };
  const [bot, fr, miembros, meta] = await Promise.all([
    seguro(async () => {
      const u = await supabase.from('evento_crudo').select('recibido_en').eq('cliente_id', cli).order('recibido_en', { ascending:false }).limit(1);
      if (u.error) throw u.error;
      const n = await supabase.from('evento_crudo').select('id', { count:'exact', head:true }).eq('cliente_id', cli).gte('recibido_en', desde30);
      return { ultima: (u.data && u.data[0] && u.data[0].recibido_en) || null, n30: n.count ?? 0 };
    }),
    seguro(async () => {
      const r = await loadRespuestasFormularios({ desde: '', hasta: '' }, 1000);
      if (r.falta) return { falta: true };
      const resumen = (filas) => ({ ultima: filas.reduce((m, f) => (!m || f.creado_en > m ? f.creado_en : m), null), n30: filas.filter(f => f.creado_en >= desde30).length, copiadas: filas.filter(f => /^(copiada|ya estaba)/.test(f.crm || '')).length });
      const todas = r.filas || [];
      // Las anotaciones a encuentros llegan como envíos de un formulario oculto cuyo id empieza con enc-.
      return { forms: resumen(todas.filter(f => !/^enc-/.test(f.form_id || ''))), enc: resumen(todas.filter(f => /^enc-/.test(f.form_id || ''))) };
    }),
    seguro(async () => {
      const f = await loadFrescura();
      if (f === null) return { falta: true };
      const ultima = f.reduce((m, x) => (x.ultima_carga && (!m || x.ultima_carga > m) ? x.ultima_carga : m), null);
      return { ultima, conCarga: f.filter(x => x.ultima_carga).length, total: f.length };
    }),
    seguro(async () => {
      const { data, error } = await supabase.from('meta_ads_metrica').select('fecha').eq('cliente_id', cli).order('fecha', { ascending:false }).limit(1);
      if (error) throw error;
      return { ultima: (data && data[0] && data[0].fecha) || null };
    }),
  ]);
  const formularios = fr ? (fr.falta ? { falta: true } : fr.forms) : null;
  const encuentros = fr ? (fr.falta ? { falta: true } : fr.enc) : null;
  return { bot, formularios, encuentros, miembros, meta };
}
/* INTEGRACIONES:FIN */
const LIMITE_FORMULARIOS = 1000;
async function loadRespuestasFormularios(f, limite = LIMITE_FORMULARIOS){
  const todas = !!state.formTodas;
  const { data, error } = todas
    ? await supabase.rpc('respuestas_formularios_todas', { p_desde: f.desde || null, p_hasta: f.hasta || null, p_limite: limite })
    : await supabase.rpc('respuestas_formularios', { p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null, p_limite: limite });
  if (error) {
    if (error.code === 'PGRST202' || /Could not find the function/i.test(error.message || '')) return { falta: true };
    throw error;
  }
  return { filas: data || [] };
}
async function loadRechazadosFormularios(f){
  const { data, error } = await supabase.rpc('envios_rechazados_formularios', { p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null, p_limite: LIMITE_RECHAZADOS_FORM });
  if (error) { console.warn('envios_rechazados_formularios:', error.message); return null; } // si todavía no existe (db/053), las respuestas siguen igual
  return data || [];
}
let PERSONAS_ACTUALES = [];
function wirePersonas(filas){
  PERSONAS_ACTUALES = personasDeFilas(filtrarFormularios(filas || [], state.formFiltro || ''));
  const box = document.getElementById('personasBox');
  if (!box) return;
  const dibujar = () => { box.innerHTML = renderPersonas(PERSONAS_ACTUALES, state.personas || {}); conectar(); };
  const conectar = () => {
    const ui = () => (state.personas = state.personas || {});
    const b = document.getElementById('perBarrio'); if (b) b.onchange = () => { ui().barrio = b.value; ui().sel = null; dibujar(); };
    const q = document.getElementById('perBuscar'); if (q) q.oninput = () => { ui().q = q.value; ui().sel = null; dibujar(); const n = document.getElementById('perBuscar'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
    box.querySelectorAll('[data-persona]').forEach(tr => { tr.onclick = () => { ui().sel = tr.dataset.persona; dibujar(); }; });
    const x = document.getElementById('perExport');
    if (x) x.onclick = () => {
      const lista = filtrarPersonas(PERSONAS_ACTUALES, state.personas || {});
      const cliente = state.clientes.find(c => c.id === state.clienteId);
      const url = URL.createObjectURL(new Blob(['\ufeff' + csvPersonas(lista)], { type:'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'personas_' + (cliente ? cliente.slug : 'cliente') + '_' + fechaAr(new Date()).slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    };
  };
  conectar();
}
function wireFormularios(){
  const estado = (t) => { const el = document.getElementById('formExportEstado'); if (el) el.textContent = t; };
  document.querySelectorAll('[data-form-filtro]').forEach(b => { b.onclick = () => { state.formFiltro = b.dataset.formFiltro || ''; renderAll(); }; });
  document.getElementById('formRefresh').onclick = () => renderAll();
  document.querySelectorAll('[data-form-alcance]').forEach(b => { b.onclick = () => { state.formTodas = b.dataset.formAlcance === 'todas'; state.formFiltro = ''; renderAll(); }; });
  document.querySelectorAll('[data-form-borrar]').forEach(b => { b.onclick = async () => {
    if (!confirm('¿Borrar esta respuesta? Se elimina de la base y NO se puede deshacer. Si la persona ya quedó en la ficha del CRM, la ficha no se borra.')) return;
    b.disabled = true; estado('Borrando…');
    try {
      const { data, error } = await supabase.rpc('borrar_respuesta_formulario', { p_id: b.dataset.formBorrar });
      if (error) throw error;
      estado(data ? 'Respuesta borrada.' : 'Esa respuesta ya no estaba.');
      renderAll();
    } catch (err) { estado('No se pudo borrar: ' + err.message); b.disabled = false; }
  }; });
  document.getElementById('formExport').onclick = async () => {
    const btn = document.getElementById('formExport');
    btn.disabled = true; estado('Exportando…');
    try {
      const r = await loadRespuestasFormularios(filtroDatos(), 20000);
      const filas = filtrarFormularios(r.filas || [], state.formFiltro || '');
      const cliente = state.clientes.find(c => c.id === state.clienteId);
      const nombre = `respuestas_formularios_${state.formTodas ? 'todas-las-paginas' : (cliente ? cliente.slug : 'cliente')}_${fechaAr(new Date()).slice(0, 10)}.csv`;
      const url = URL.createObjectURL(new Blob(['﻿' + csvFormularios(filas, !!state.formTodas)], { type:'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = nombre;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      estado(`Listo: ${filas.length} filas → ${nombre}`);
    } catch (err) {
      estado('Error al exportar: ' + err.message);
    } finally { btn.disabled = false; }
  };
}

/* ---------- render principal ---------- */
/* ---------- usuarios (solo administradores; reglas en db/030) ---------- */
const VERBO_AUDITORIA = { alta:'dio de alta a', cambio:'cambió el acceso de', baja:'quitó a' };
function renderUsuarios(d){
  const usuarios = (d && d.usuarios) || [], auditoria = (d && d.auditoria) || [];
  const yo = state.acceso.email;
  const opcionesRol = (rol) => Object.entries(ROL_LABEL).map(([v, l]) => `<option value="${v}" ${rol === v ? 'selected' : ''}>${l}</option>`).join('');
  const filas = usuarios.map(u => {
    const bloqueado = u.fijo || u.email === yo;
    return `<tr data-email="${esc(u.email)}">
      <td>${esc(u.email)}${u.fijo ? ' <span class="pill" title="Se cambia solo por SQL (db/030)">Fijo</span>' : ''}${u.email === yo ? ' <span class="pill">Vos</span>' : ''}</td>
      <td><select class="usr-rol" aria-label="Rol de ${esc(u.email)}" ${bloqueado ? 'disabled' : ''}>${opcionesRol(u.rol)}</select></td>
      <td><input type="checkbox" class="usr-admin" aria-label="Administrador: ${esc(u.email)}" ${u.admin ? 'checked' : ''} ${bloqueado ? 'disabled' : ''}></td>
      <td class="mono">${fmtFecha(u.actualizado_en)} · ${esc(u.actualizado_por)}</td>
      <td style="white-space:nowrap">${bloqueado ? '' : '<button class="btn btn-mini usr-guardar" type="button">Guardar</button> <button class="btn btn-mini usr-quitar" type="button">Quitar</button>'}</td>
    </tr>`;
  }).join('');
  const cambios = auditoria.length
    ? auditoria.slice(0, 50).map(a => `<li>${fmtFecha(a.en)} · <b>${esc(a.por)}</b> ${VERBO_AUDITORIA[a.accion] || esc(a.accion)} <b>${esc(a.email)}</b>${a.accion === 'baja' ? '' : ` — ${esc(ROL_LABEL[a.rol] || a.rol)}${a.admin ? ' + administrador' : ''}`}</li>`).join('')
    : '<li>Sin cambios todavía.</li>';
  return `<div class="card"><h3>Dar de alta</h3>
      <div class="sub">Cuenta @taquion.com.ar. <b>Marketing</b> ve y edita todo; <b>General</b> ve Overview y Control_Comunidades con conteos, sin plata ni datos personales, y solo lee. <b>Administrador</b> además gestiona usuarios. Los cambios rigen en el siguiente pedido, sin volver a entrar.</div>
      <form id="formUsuario" class="form-row" style="margin-top:10px">
        <label>Email<input type="email" name="email" required placeholder="nombre@taquion.com.ar" style="width:260px"></label>
        <label>Rol<select name="rol">${opcionesRol('general')}</select></label>
        <label class="check"><input type="checkbox" name="admin"> Administrador</label>
        <button type="submit" class="btn" style="background:var(--accent); border-color:var(--accent); color:#fff">Dar de alta</button>
      </form>
      <div id="usuarioResultado" role="status" style="margin-top:10px; font-size:12px"></div>
    </div>
    <div class="card"><h3>Usuarios (${usuarios.length})</h3>
      <div class="sub">Nadie puede cambiar ni quitar su propio acceso. Los administradores fijos solo se cambian por SQL.</div>
      <div class="tbl-wrap"><table><thead><tr><th>Email</th><th>Rol</th><th>Admin</th><th>Última modificación</th><th></th></tr></thead><tbody>${filas || '<tr class="empty-row"><td colspan="5">Sin usuarios</td></tr>'}</tbody></table></div>
    </div>
    <div class="card"><h3>Últimos cambios</h3><div class="sub">Altas, cambios y bajas, con quién los hizo. Nada se borra.</div>
      <ul style="margin:8px 0 0; padding-left:18px; display:grid; gap:4px; font-size:12px">${cambios}</ul>
    </div>`;
}
function wireUsuarios(){
  // Se busca el elemento cada vez: después de guardar, la pestaña se vuelve a dibujar.
  const avisar = (texto, error) => {
    const r = document.getElementById('usuarioResultado');
    if (r) { r.textContent = texto; r.style.color = error ? 'var(--danger)' : '#5fd39a'; }
  };
  const guardar = async (email, rol, admin) => {
    const { error } = await supabase.rpc('guardar_usuario_crm', { p_email: email, p_rol: rol, p_admin: admin });
    if (error) throw error;
  };
  const form = document.getElementById('formUsuario');
  if (form) form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const email = String(fd.get('email') || '').trim().toLowerCase();
    try {
      await guardar(email, fd.get('rol'), fd.get('admin') === 'on');
      await renderAll();
      avisar(`${email} quedó dado de alta.`);
    } catch (err) { avisar(err.message, true); }
  };
  document.querySelectorAll('#content tr[data-email]').forEach(tr => {
    const email = tr.dataset.email;
    const g = tr.querySelector('.usr-guardar');
    if (g) g.onclick = async () => {
      g.disabled = true;
      try { await guardar(email, tr.querySelector('.usr-rol').value, tr.querySelector('.usr-admin').checked); await renderAll(); avisar(`Se guardó el acceso de ${email}.`); }
      catch (err) { g.disabled = false; avisar(err.message, true); }
    };
    const q = tr.querySelector('.usr-quitar');
    if (q) q.onclick = async () => {
      if (!confirm(`¿Quitar el acceso de ${email} al CRM?`)) return;
      q.disabled = true;
      try {
        const { error } = await supabase.rpc('quitar_usuario_crm', { p_email: email });
        if (error) throw error;
        await renderAll(); avisar(`${email} ya no tiene acceso.`);
      } catch (err) { q.disabled = false; avisar(err.message, true); }
    };
  });
}

/* CONTROL-CACHE:INICIO */
// Control_Comunidades pide 8 cosas a la base. Tres no dependen del período, la comunidad ni el canal (CRR de todos los períodos, acciones pendientes,
// frescura de las listas): al CAMBIAR UN FILTRO se reutilizan lo que ya se trajo hace menos de 5 minutos. Cualquier otro motivo para redibujar
// (entrar a la pestaña, guardar algo, cambiar de cliente, actualizar) vuelve a pedir todo, así que lo que se guarda se ve al instante.
const VIDA_FIJOS_CONTROL_MS = 5 * 60 * 1000;
function fijosVigentes(cache, clienteId, reusar, ahora){
  return reusar && cache && cache.cliente === clienteId && ahora - cache.t < VIDA_FIJOS_CONTROL_MS ? cache : null;
}
/* CONTROL-CACHE:FIN */
async function renderAll(opts = {}){
  const soloFiltro = !!(opts && opts.soloFiltro === true);
  clearInterval(crudoTimer);
  if (!(await accesoVigente())) return;
  if (state.tab !== 'configuracion' && !tabsVisibles().some(t => t.key === state.tab)) state.tab = 'overview';
  if (state.tab !== 'configuracion') state.menuBorrador = null;   // salir de Configuración sin guardar descarta los cambios
  renderNav();
  document.getElementById('hTitle').textContent = state.tab === 'configuracion' ? 'Configuración' : tabsVisibles().find(t => t.key===state.tab).label;
  document.getElementById('hSub').textContent = TAB_SUB[state.tab];
  const content = document.getElementById('content');
  content.innerHTML = '<div class="card"><h3>Cargando…</h3></div>';

  if (state.tab === 'configuracion') {
    content.innerHTML = renderMenuConfig(tabsVisibles(), state.menuBorrador || leerMenuGuardado(), leerMenuGuardado(), TAB_SUB);
    wireMenuConfig();
    return;
  }

  if (state.tab === 'usuarios') {
    try {
      const { data, error } = await supabase.rpc('usuarios_crm');
      if (error) throw error;
      content.innerHTML = renderUsuarios(data);
      wireUsuarios();
    } catch (err) {
      content.innerHTML = `<div class="card"><h3>No se pudieron cargar los usuarios</h3><div class="sub" style="color:var(--danger)">${esc(err.message)}</div></div>`;
    }
    return;
  }

  if (!state.clienteId) {
    content.innerHTML = '<div class="card"><h3>Sin clientes cargados</h3><div class="sub">Dar de alta al menos un cliente en crm_comunidades_v2.cliente — ver docs/how-to/agregar-un-cliente.md.</div></div>';
    return;
  }

  try {
    if (state.tab === 'overview') {
      // Overview usa las mismas filas que Control_Comunidades para el período elegido; los totales se calculan con ellas.
      const [todas, global, entradasFlow, acciones] = await Promise.all([
        loadComunidadesRango(state.fechaDesde || null, state.fechaHasta || null, 'todos'),
        loadGlobalCliente(state.fechaDesde || null, state.fechaHasta || null),
        state.filtroComunidad ? Promise.resolve(null) : loadEntradasFlow(state.fechaDesde || null, state.fechaHasta || null, 'todos'),
        loadAcciones(),
      ]);
      const visibles = state.filtroComunidad ? todas.filter(c => c.id === state.filtroComunidad) : todas;
      // Los KPIs incluyen el gasto de las campañas globales (es del cliente); la tabla de comunidades no tiene esa fila.
      const paraKpis = global && !state.filtroComunidad ? [...visibles, global] : visibles;
      content.innerHTML = renderOverview({ ...kpisDesdeComunidades(paraKpis), entradas_flow: entradasFlow }, visibles, { todas, comunidad: state.filtroComunidad || '', desde: state.fechaDesde || '', hasta: state.fechaHasta || '' }, acciones);
      wireFiltrosPeriodo();
      wireComunidadesForm();
      wireAcciones();

    } else if (state.tab === 'control') {
      const fijos = fijosVigentes(state.fijosControl, state.clienteId, soloFiltro, Date.now());
      const [comunidadesRango, desglose, global, entradasFlowControl, rendimiento, crr, acciones, frescura] = await Promise.all([
        loadComunidadesRango(state.fechaDesde || null, state.fechaHasta || null, state.canalControl),
        esMarketing() ? loadDesgloseCampanas(state.fechaDesde || null, state.fechaHasta || null, state.filtroComunidad || null) : Promise.resolve(null),
        loadGlobalCliente(state.fechaDesde || null, state.fechaHasta || null),
        loadEntradasFlow(state.fechaDesde || null, state.fechaHasta || null, state.canalControl),
        esMarketing() ? loadRendimientoAnuncios(state.fechaDesde || null, state.fechaHasta || null, state.filtroComunidad || null) : Promise.resolve(null),
        fijos ? fijos.crr : loadCrr(null, null),   // todos los períodos: el último cerrado hasta el "Hasta" se elige en pantalla (crrVigente)
        fijos ? fijos.acciones : loadAcciones(),
        fijos ? fijos.frescura : loadFrescura(),
      ]);
      if (!fijos) state.fijosControl = { cliente: state.clienteId, t: Date.now(), crr, acciones, frescura };
      // La fila de campañas globales va al final y suma en el total del cliente; con una comunidad elegida no aparece (no es de esa comunidad).
      const comunidades = global && state.canalControl === 'todos' ? [...comunidadesRango, global] : comunidadesRango;
      content.innerHTML = renderControl(comunidades, state.filtroComunidad || null, state.fechaDesde || '', state.fechaHasta || '', state.canalControl, desglose, entradasFlowControl, rendimiento, crr, acciones, frescura);
      wireControl();

    } else if (state.tab === 'atribucion') {
      content.innerHTML = renderAtribucion();

    } else if (state.tab === 'base_limpia') {
      state.baseLimpiaFiltro = state.baseLimpiaFiltro || { comunidad:null, busqueda:'', pagina:1 };
      const [lista, comunidades] = await Promise.all([loadBaseLimpia(filtroDatos()), loadComunidadesPerformance()]);
      content.innerHTML = renderBaseLimpia(lista.filas, comunidades, state.baseLimpiaFiltro, lista.total, filtroDatos());
      wireBaseLimpia();

    } else if (state.tab === 'dedup') {
      const [lista, comunidades] = await Promise.all([loadEventoDeduplicado(filtroDatos()), loadComunidades()]);
      const byId = new Map(comunidades.map(c => [c.id, c.nombre]));
      content.innerHTML = renderDedup(lista.filas, byId, lista.total, filtroDatos(), comunidades);
      wireFiltrosDatos();

    } else if (state.tab === 'crudo') {
      state.repetidos = state.repetidos || { tipo: 'todos' };
      const fd = filtroDatos();
      const [eventos, intentos, comunidades, envios, repetidos, sinClasificar] = await Promise.all([loadEventoCrudo(fd), loadIntentosRechazados(fd), loadComunidades(), loadEnviosPlanilla(), loadContactosRepetidos(fd), loadSinClasificar(fd)]);
      const byId = new Map(comunidades.map(c => [c.id, c.nombre]));
      content.innerHTML = renderFiltrosDatos(fd, comunidades, 'Contactos repetidos, el registro y el CSV usan estos filtros.') + renderRepetidos(repetidos, comunidades, state.repetidos) + renderCrudo(eventos, intentos, byId, state.crudoFiltro || 'todos', envios, sinClasificar);
      wireFiltrosDatos();
      wireRepetidos(repetidos);
      wireCrudo();

    } else if (state.tab === 'integraciones') {
      content.innerHTML = renderFuentes(fuentesDeDatos(await loadFuentes()));

    } else if (state.tab === 'encuentros') {
      const d = await loadEncuentros();
      if (d.falta) {
        content.innerHTML = '<div class="card"><h3>Falta aplicar la migración db/056</h3><div class="sub">La base todavía no tiene la función encuentros_publicados (ni db/055). Ver db/056_encuentros_publicados.sql.</div></div>';
      } else {
        content.innerHTML = renderEncuentros(d, state.enc || {});
        wireEncuentros(d);
      }

    } else if (state.tab === 'formularios') {
      const fd = filtroDatos();
      const [r, rechazados] = await Promise.all([loadRespuestasFormularios(fd), loadRechazadosFormularios(fd)]);
      if (r.falta) {
        content.innerHTML = '<div class="card"><h3>Falta aplicar la migración db/052</h3><div class="sub">La base todavía no tiene la función respuestas_formularios. Ver db/052_respuestas_de_formularios_de_landing.sql.</div></div>';
      } else {
        content.innerHTML = renderFormularios(r.filas, state.formFiltro || '', fd, LIMITE_FORMULARIOS, rechazados, state.personas || {}, !!state.formTodas);
        wireFiltrosDatos();
        wireFormularios();
        wirePersonas(r.filas);
      }
    }
  } catch (err) {
    content.innerHTML = `<div class="card"><h3>Error consultando Supabase</h3><div class="sub" style="color:var(--danger)">${esc(err.message)}</div></div>`;
  }
}

/* ---------- login con SSO (Cloudflare) y sesión — specs/2026-10-21-sso-cloudflare-y-roles.md ---------- */
// El login lo hace la Edge Function auth-cloudflare: vuelve con la sesión de Supabase en el fragmento (#access_token=…),
// que supabase-js toma solo, o con #sso_error=<código>. La sesión dura 24 h desde el login (la controla la base).
const configError = document.getElementById('configError');
const SSO_URL = cfg.SUPABASE_URL ? String(cfg.SUPABASE_URL).replace(/\/+$/, '') + '/functions/v1/auth-cloudflare' : '';
const MENSAJES_SSO = {
  sin_alta: (email) => `La cuenta ${email || ''} todavía no está dada de alta en el CRM. Pedile el acceso a un administrador.`,
  dominio: (email) => `Solo pueden entrar cuentas @taquion.com.ar${email ? ` (entraste con ${email})` : ''}.`,
  cancelado: () => 'Cloudflare no autorizó el ingreso con esa cuenta.',
  vencido: () => 'El intento de ingreso venció o no es válido. Volvé a intentarlo.',
  sin_email: () => 'Cloudflare no informó un email verificado.',
  token: () => 'El login no se pudo validar. Volvé a intentarlo.',
  config: () => 'El login todavía no está configurado (faltan los secretos de la función auth-cloudflare).',
  cloudflare: () => 'No se pudo hablar con Cloudflare. Volvé a intentarlo en un momento.',
  supabase: () => 'No se pudo crear la sesión. Volvé a intentarlo en un momento.',
};
const ACCESO_REVISION_MS = 5 * 60 * 1000;

function leerErrorSso(){
  const h = new URLSearchParams(location.hash.slice(1));
  const codigo = h.get('sso_error');
  if (!codigo) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return { codigo, email: h.get('email') };
}
const irAlLogin = () => { location.href = SSO_URL + '/login'; };
async function salir(){
  try { await supabase.auth.signOut(); } catch (_) { /* igual se sale de Cloudflare */ }
  location.href = SSO_URL + '/logout';
}
function pantallaAcceso(titulo, detalle){
  document.getElementById('nav').innerHTML = '';
  document.getElementById('sesionInfo').innerHTML = '';
  const campanita = document.getElementById('novedadesWrap'); if (campanita) { campanita.hidden = true; campanita.innerHTML = ''; }
  document.getElementById('content').innerHTML = '';
  document.getElementById('hTitle').textContent = 'CRM de Comunidades';
  document.getElementById('hSub').textContent = 'Ingreso con la cuenta de Taquion';
  configError.style.display = 'block';
  configError.innerHTML = `<h3>${esc(titulo)}</h3><div class="sub">${esc(detalle)}</div>
    <div style="display:flex; gap:8px; margin-top:12px; flex-wrap:wrap">
      <button class="btn" id="btnSsoEntrar" type="button" style="background:var(--accent); border-color:var(--accent); color:#fff">Entrar con la cuenta de Taquion</button>
      <button class="btn" id="btnSsoSalir" type="button">Cerrar sesión y entrar con otra cuenta</button>
    </div>`;
  document.getElementById('btnSsoEntrar').onclick = async () => { try { await supabase.auth.signOut({ scope: 'local' }); } catch (_) {} irAlLogin(); };
  document.getElementById('btnSsoSalir').onclick = salir;
}
function renderSesion(){
  const a = state.acceso;
  document.getElementById('sesionInfo').innerHTML = `<span class="sesion-email">${esc(a.email)}</span>
    <span class="sesion-rol">${esc(ROL_LABEL[a.rol] || a.rol)}${a.admin ? ' · administrador' : ''}</span>
    <button type="button" class="link-btn" id="btnSalir">Salir</button>`;
  document.getElementById('btnSalir').onclick = salir;
  montarNovedades();
}
// Campanita de novedades. "Lo que ya viste" se recuerda en ESTE navegador (localStorage), no por usuario; si el navegador no deja guardar, funciona igual
// (todo aparece como nuevo).
const CLAVE_NOVEDADES_VISTO = 'crm_v2_novedades_visto';
const leerNovedadVisto = () => { try { return localStorage.getItem(CLAVE_NOVEDADES_VISTO); } catch (_) { return null; } };
const guardarNovedadVisto = (id) => { try { localStorage.setItem(CLAVE_NOVEDADES_VISTO, id); } catch (_) { /* sin almacenamiento: no se recuerda lo visto */ } };
const novedadesUI = { abierto: false, vistoAlAbrir: null };
function montarNovedades(){
  const wrap = document.getElementById('novedadesWrap');
  if (!wrap) return;
  const lista = novedadesVisibles(NOVEDADES, esMarketing());
  wrap.hidden = false;
  const sinVer = contarNovedadesSinVer(leerNovedadVisto(), lista);
  const etiqueta = sinVer > 0 ? `Novedades del CRM: ${sinVer} sin ver` : 'Novedades del CRM';
  const items = lista.map(n => {
    const fresca = novedadSinVer(n.id, novedadesUI.vistoAlAbrir, lista);
    const ir = n.ruta && tabsVisibles().some(t => t.key === n.ruta) ? `<button type="button" class="novedad-ir" data-novedad-ir="${esc(n.ruta)}">Ir a ${esc((TABS.find(t => t.key === n.ruta) || {}).label || n.ruta)} →</button>` : '';
    return `<li class="novedad${fresca ? ' fresh' : ''}"><div class="novedad-meta"><span class="novedad-tipo ${esc(n.tipo)}">${esc(NOVEDAD_TIPO[n.tipo] || n.tipo)}</span><span>${esc(NOVEDAD_AREA[n.area] || n.area)}</span><span>·</span><span>${esc(fechaNovedad(n.fecha))}</span>${fresca ? '<span class="novedad-new">Sin ver</span>' : ''}</div>
      <div class="novedad-titulo">${esc(n.titulo)}</div><div class="novedad-detalle">${esc(n.detalle)}</div>${ir}</li>`;
  }).join('');
  wrap.innerHTML = `<button type="button" class="novedades-btn" id="btnNovedades" aria-label="${esc(etiqueta)}" aria-haspopup="dialog" aria-expanded="${novedadesUI.abierto}" title="Novedades del CRM">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
      ${sinVer > 0 ? `<span class="novedades-badge">${sinVer > 9 ? '9+' : sinVer}</span>` : ''}</button>
    ${novedadesUI.abierto ? `<div class="novedades-panel" role="dialog" aria-label="Novedades del CRM"><div class="novedades-head"><b>Novedades del CRM</b><button type="button" class="novedades-close" id="btnNovedadesCerrar" aria-label="Cerrar">×</button></div>
      <ul class="novedades-list">${items || '<li class="novedad"><div class="novedad-detalle">Todavía no hay novedades.</div></li>'}</ul></div>` : ''}`;
  document.getElementById('btnNovedades').onclick = () => {
    if (novedadesUI.abierto) { novedadesUI.abierto = false; return montarNovedades(); }
    novedadesUI.vistoAlAbrir = leerNovedadVisto();   // qué se había visto al abrir: así se marca lo nuevo aunque el puntito ya se apague
    novedadesUI.abierto = true;
    if (lista[0]) guardarNovedadVisto(lista[0].id);
    montarNovedades();
  };
  const cerrar = document.getElementById('btnNovedadesCerrar');
  if (cerrar) cerrar.onclick = () => { novedadesUI.abierto = false; montarNovedades(); };
  wrap.querySelectorAll('[data-novedad-ir]').forEach(b => b.onclick = () => { novedadesUI.abierto = false; state.tab = b.dataset.novedadIr; renderAll(); montarNovedades(); });
}
document.addEventListener('mousedown', (e) => { const w = document.getElementById('novedadesWrap'); if (novedadesUI.abierto && w && !w.contains(e.target)) { novedadesUI.abierto = false; montarNovedades(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && novedadesUI.abierto) { novedadesUI.abierto = false; montarNovedades(); } });
// Rol y permiso del usuario según la base (mi_acceso, db/030). Vacío = sesión vencida (24 h) o sin acceso.
async function cargarAcceso(){
  const { data, error } = await supabase.rpc('mi_acceso');
  const a = Array.isArray(data) ? data[0] : data;
  if (error || !a) {
    state.acceso = null;
    pantallaAcceso('Tu sesión venció o tu usuario no tiene acceso',
      'La sesión del CRM dura 24 horas. Si te dieron de baja o te cambiaron el acceso, consultalo con un administrador.');
    return false;
  }
  state.acceso = a;
  state.accesoRevisadoEn = Date.now();
  renderSesion();
  return true;
}
// Se vuelve a mirar cada 5 minutos: una baja o el vencimiento de la sesión se reflejan al navegar.
async function accesoVigente(){
  if (state.acceso && Date.now() - (state.accesoRevisadoEn || 0) < ACCESO_REVISION_MS) return true;
  return cargarAcceso();
}

if (!supabase) {
  configError.style.display = 'block';
  configError.innerHTML = '<h3 style="color:var(--danger)">Config no disponible</h3><div class="sub">Falta SUPABASE_URL/SUPABASE_ANON_KEY (variables de entorno de Vercel).</div>';
} else {
  iniciar();
}

async function iniciar(){
  const errorSso = leerErrorSso();
  if (errorSso) {
    pantallaAcceso('No se pudo entrar al CRM', (MENSAJES_SSO[errorSso.codigo] || (() => 'Ocurrió un error inesperado en el login.'))(errorSso.email));
    return;
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (location.hash.includes('access_token')) history.replaceState(null, '', location.pathname + location.search);
  if (!session) {
    document.getElementById('content').innerHTML = '<div class="card"><h3>Redirigiendo al login de Taquion…</h3></div>';
    irAlLogin();
    return;
  }
  supabase.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') pantallaAcceso('Cerraste sesión', 'Para volver a entrar, usá la cuenta de Taquion.'); });
  if (!(await cargarAcceso())) return;
  try {
    const { data, error } = await supabase.from('cliente').select('id, nombre, slug').eq('activo', true).order('nombre');
    if (error) throw error;
    state.clientes = data || [];
  } catch (err) {
    configError.style.display = 'block';
    configError.innerHTML = `<h3 style="color:var(--danger)">No se pudo cargar la lista de clientes</h3><div class="sub" style="color:var(--danger)">${esc(err.message)}</div>`;
    return;
  }
  const guardado = leerClienteGuardado();
  state.clienteId = (state.clientes.find(c => c.id === guardado) || state.clientes[0] || {}).id || null;
  renderSelectorCliente();
  enterApp();
}
