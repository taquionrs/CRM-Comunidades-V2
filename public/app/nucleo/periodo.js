// Período de Overview y Control_Comunidades: atajos de fecha (hora de Buenos Aires) y los controles de comunidad y período. Módulo nativo (PR 9, parte 2b).
// wireFiltrosPeriodo recibe `recargar` (volver a dibujar): nunca importa main.js.
import { state } from '../nucleo/estado.js';
import { esc } from '../util/formato.js';

import { MAX_DIAS, PERIODOS, rangoUltimos, normalizarPeriodo, periodoId, etiquetaPeriodo, leerVistas, guardarVistas, nuevaVista, filtrosDeVista, favorita, alternarFavorita, quitarVista } from './vistas-filtros.js';

// Siempre en hora de Buenos Aires (la misma zona con que el CRM fecha las entradas). El período es de 30 días como máximo y arranca en los últimos 30.
const ZONA_AR = 'America/Argentina/Buenos_Aires';
export function hoyAR(ahora = new Date()){ return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_AR }).format(ahora); }

// Al entrar (y al cambiar de cliente) se aplica la vista favorita, si hay; después, el período siempre queda válido (sin fechas = 30 días; más de 30 = se acorta).
export function iniciarFiltros(){
  const hoy = hoyAR();
  if (state.filtrosPara !== state.clienteId) {
    state.filtrosPara = state.clienteId;
    const fav = favorita(leerVistas(state.clienteId));
    if (fav) { const f = filtrosDeVista(fav, hoy); state.filtroComunidad = f.comunidad; state.canalControl = f.canal; state.fechaDesde = f.desde; state.fechaHasta = f.hasta; }
  }
  const p = normalizarPeriodo(state.fechaDesde, state.fechaHasta, hoy);
  state.fechaDesde = p.desde; state.fechaHasta = p.hasta;
  if (p.aviso) state.avisoPeriodo = p.aviso;
}
// Línea «Mostrando…»: declara qué período se está viendo, y la comunidad y el canal si no son «todos».
export function declaracionPeriodo(desde, hasta, aviso, extra = ''){
  const hoy = hoyAR();
  return `<div class="filtros-declara" role="status"><b>Mostrando:</b> ${esc(etiquetaPeriodo(desde, hasta, hoy))}${extra ? ' · ' + extra : ''}${aviso ? ` <span style="color:var(--warn)">· ${esc(aviso)}</span>` : ''}</div>`;
}
const opcionesPeriodo = (idp) => PERIODOS.map(n => `<option value="${n}" ${idp === String(n) ? 'selected' : ''}>Últimos ${n} días</option>`).join('') + `<option value="personalizado" ${idp === 'personalizado' ? 'selected' : ''}>Personalizado</option>`;
// Los controles de período (mismos ids en Overview y Control_Comunidades; nunca están los dos en pantalla).
function controlesPeriodo(desde, hasta){
  const idp = periodoId(desde, hasta, hoyAR());
  return `<label>Período<select id="selPeriodo" aria-label="Período">${opcionesPeriodo(idp)}</select></label>
      <label>Desde<input type="date" id="inpFechaDesde" value="${esc(desde)}"></label>
      <label>Hasta<input type="date" id="inpFechaHasta" value="${esc(hasta)}"></label>`;
}
// Los ids de los controles: Control_Comunidades y Overview usan unos; las tablas de Datos, otros (los de siempre, fd*).
export const IDS_CONTROL = { com: 'selFiltroComunidad', desde: 'inpFechaDesde', hasta: 'inpFechaHasta', per: 'selPeriodo', guardar: 'btnVistaGuardar', treinta: 'btnPeriodo30' };
export const IDS_DATOS = { com: 'fdCom', desde: 'fdDesde', hasta: 'fdHasta', per: 'fdPeriodo', guardar: 'fdVistaGuardar', treinta: 'fdTreinta' };
// Panel lateral de filtros (Propuesta C): vistas guardadas arriba, filtros debajo. Los cambios se aplican al instante.
// comunidades = null: la pantalla no filtra por comunidad. area: de dónde salen y adónde van las vistas ('' = Control, 'datos').
export function renderPanelFiltros({ comunidades, comunidad, canal, conCanal, desde, hasta, vistas, ids = IDS_CONTROL }){
  const opc = comunidades ? '<option value="">Todas las comunidades</option>' + comunidades.map(c => `<option value="${c.id}" ${comunidad === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('') : '';
  const lista = (vistas || []).length ? vistas.map(v => `<div class="vista-item"><button class="btn vista-aplicar${v.favorita ? ' on' : ''}" type="button" data-vista-aplicar="${esc(v.id)}" title="Aplicar esta vista">${esc(v.nombre)}</button>
        <button class="btn btn-mini" type="button" data-vista-fav="${esc(v.id)}" aria-pressed="${v.favorita ? 'true' : 'false'}" title="${v.favorita ? 'Es la vista que se abre sola: tocá para quitarla' : 'Hacer favorita: se abre sola al entrar'}">${v.favorita ? '★' : '☆'}</button>
        <button class="btn btn-mini" type="button" data-vista-quitar="${esc(v.id)}" aria-label="Borrar la vista ${esc(v.nombre)}">✕</button></div>`).join('')
    : '<div class="sub" style="margin:0; font-size:11.5px">Todavía no guardaste ninguna vista.</div>';
  const idp = periodoId(desde, hasta, hoyAR());
  return `<aside class="panel-filtros" aria-label="Filtros">
      <b>Filtros</b>
      <div class="panel-vistas"><span class="panel-rotulo">Mis vistas</span>${lista}</div>
      ${comunidades ? `<label>Comunidad<select id="${ids.com}">${opc}</select></label>` : ''}
      ${conCanal ? `<label>Canal<select id="selCanal" aria-label="Canal"><option value="todos" ${canal === 'todos' ? 'selected' : ''}>Todos</option><option value="instagram" ${canal === 'instagram' ? 'selected' : ''}>Instagram</option><option value="whatsapp" ${canal === 'whatsapp' ? 'selected' : ''}>WhatsApp</option></select></label>` : ''}
      <label>Período<select id="${ids.per}" aria-label="Período">${opcionesPeriodo(idp)}</select></label>
      <label>Desde<input type="date" id="${ids.desde}" value="${esc(desde)}"></label>
      <label>Hasta<input type="date" id="${ids.hasta}" value="${esc(hasta)}"></label>
      <button class="btn" id="${ids.guardar}" type="button">☆ Guardar como vista</button>
      <button class="btn" id="${ids.treinta}" type="button">Volver a 30 días</button>
    </aside>`;
}
// Cableado genérico del panel. leer() devuelve { comunidad, canal, desde, hasta }; escribir(parcial) guarda lo que cambió (y `aviso`).
export function wirePanelFiltros({ ids, area, leer, escribir, recargar, cliente }){
  const el = (id) => document.getElementById(id);
  const fechas = (desde, hasta) => { const p = normalizarPeriodo(desde, hasta, hoyAR()); escribir({ desde: p.desde, hasta: p.hasta, aviso: p.aviso || '' }); recargar(); };
  if (el(ids.com)) el(ids.com).onchange = (e) => { escribir({ comunidad: e.target.value || null }); recargar(); };
  if (el(ids.desde)) el(ids.desde).onchange = (e) => fechas(e.target.value || null, leer().hasta);
  if (el(ids.hasta)) el(ids.hasta).onchange = (e) => fechas(leer().desde, e.target.value || null);
  if (el(ids.per)) el(ids.per).onchange = (e) => {
    if (e.target.value === 'personalizado') { if (el(ids.desde)) el(ids.desde).focus(); return; }
    const r = rangoUltimos(hoyAR(), Number(e.target.value));
    escribir({ desde: r.desde, hasta: r.hasta, aviso: '' }); recargar();
  };
  if (el(ids.treinta)) el(ids.treinta).onclick = () => { const r = rangoUltimos(hoyAR(), MAX_DIAS); escribir({ desde: r.desde, hasta: r.hasta, aviso: '' }); recargar(); };
  const vistas = () => leerVistas(cliente(), undefined, area);
  const guardarTodas = (v) => guardarVistas(cliente(), v, undefined, area);
  if (el(ids.guardar)) el(ids.guardar).onclick = () => {
    const nombre = window.prompt('Nombre de la vista (por ejemplo: Cortado 30D):', '');
    const f = leer();
    const v = nombre && nuevaVista(nombre, f, hoyAR());
    if (!v) return;
    guardarTodas([...vistas(), v]); recargar();
  };
  document.querySelectorAll('[data-vista-aplicar]').forEach(b => { b.onclick = () => {
    const v = vistas().find(x => x.id === b.dataset.vistaAplicar); if (!v) return;
    const f = filtrosDeVista(v, hoyAR());
    escribir({ comunidad: f.comunidad, canal: f.canal, desde: f.desde, hasta: f.hasta, aviso: '' }); recargar();
  }; });
  document.querySelectorAll('[data-vista-fav]').forEach(b => { b.onclick = () => { guardarTodas(alternarFavorita(vistas(), b.dataset.vistaFav)); recargar(); }; });
  document.querySelectorAll('[data-vista-quitar]').forEach(b => { b.onclick = () => { guardarTodas(quitarVista(vistas(), b.dataset.vistaQuitar)); recargar(); }; });
}
// Control_Comunidades y Overview: los filtros viven en `state`.
export function wireFiltrosPeriodo(recargar){
  wirePanelFiltros({
    ids: IDS_CONTROL, area: '', cliente: () => state.clienteId, recargar: () => recargar({ soloFiltro: true }),
    leer: () => ({ comunidad: state.filtroComunidad, canal: state.canalControl, desde: state.fechaDesde, hasta: state.fechaHasta }),
    escribir: (c) => {
      if ('comunidad' in c) state.filtroComunidad = c.comunidad;
      if ('canal' in c) state.canalControl = c.canal;
      if ('desde' in c) { state.fechaDesde = c.desde; state.fechaHasta = c.hasta; }
      if ('aviso' in c) state.avisoPeriodo = c.aviso;
    },
  });
}
// Si el panel quedó suelto (tablas de Datos), lo pone a la izquierda con todo lo que le sigue a la derecha. Control_Comunidades ya viene armado.
export function acomodarPanel(content){
  const aside = content && content.querySelector('aside.panel-filtros');
  if (!aside || aside.parentElement !== content) return;
  const marco = document.createElement('div'); marco.className = 'con-panel';
  const cuerpo = document.createElement('div'); cuerpo.className = 'con-panel-cuerpo';
  aside.before(marco); marco.appendChild(aside); marco.appendChild(cuerpo);
  while (marco.nextSibling) cuerpo.appendChild(marco.nextSibling);
}
// Overview: una fila con comunidad y período (la barra lateral completa está en Control_Comunidades).
export function renderFiltrosPeriodo(comunidades, filtroComunidad, desde, hasta, aviso = ''){
  const opc = '<option value="">Todas las comunidades</option>' + comunidades.map(c => `<option value="${c.id}" ${filtroComunidad === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
  return `<div class="filters">
      <label>Comunidad<select id="selFiltroComunidad">${opc}</select></label>
      ${controlesPeriodo(desde, hasta)}
      <button class="btn" id="btnPeriodo30" type="button">Volver a 30 días</button>
    </div>
    ${declaracionPeriodo(desde, hasta, aviso)}
    <div class="sub" style="margin:0 0 10px">El período y la comunidad valen también para Control_Comunidades, donde además se pueden guardar vistas. Las fechas son de Argentina.${desde && hasta >= hoyAR() ? ' <span style="color:var(--warn)">El período incluye hoy: las entradas del CRM están al día, pero la inversión y las conversaciones de Meta llegan a la mañana siguiente.</span>' : ''}</div>`;
}
