// Filtros de fecha y comunidad que comparten Base_Limpia, Data_Deduplicada y Data_Cruda (y la barra de Respuestas_Formularios usa los mismos ids). Módulo nativo (PR 8).
// wireFiltrosDatos recibe `recargar` (la función para volver a dibujar): los módulos nunca importan main.js.
import { esc, fmtInt } from '../util/formato.js';
import { state } from './estado.js';

import { hoyAR, renderPanelFiltros, declaracionPeriodo, wirePanelFiltros, acomodarPanel, IDS_DATOS } from './periodo.js';
import { MAX_DIAS, MAX_DIAS_DATOS, rangoUltimos, normalizarPeriodo, leerVistas, favorita, filtrosDeVista } from './vistas-filtros.js';

export const hayFiltroDatos = (f) => !!(f && (f.desde || f.hasta || f.comunidad));
// Los datos de personas (Base_Limpia, Data_Deduplicada, Data_Cruda, Contactos, Respuestas y Resumen) comparten el mismo filtro de comunidad y fechas.
// Arranca en los últimos 30 días (o en la vista favorita de Datos) y nunca pasa de 90.
export function filtroDatos(){
  const hoy = hoyAR();
  if (!state.datosFiltro) {
    const r = rangoUltimos(hoy, MAX_DIAS);
    state.datosFiltro = { comunidad: '', desde: r.desde, hasta: r.hasta, aviso: '' };
    const fav = favorita(leerVistas(state.clienteId, undefined, 'datos'));
    if (fav) { const x = filtrosDeVista(fav, hoy, MAX_DIAS_DATOS); Object.assign(state.datosFiltro, { comunidad: x.comunidad || '', desde: x.desde, hasta: x.hasta }); }
  }
  const f = state.datosFiltro, p = normalizarPeriodo(f.desde, f.hasta, hoy, MAX_DIAS_DATOS);
  f.desde = p.desde; f.hasta = p.hasta; if (p.aviso) f.aviso = p.aviso;
  return f;
}
// Panel de filtros (el mismo de Control_Comunidades) + la línea «Mostrando». Se acomoda a la izquierda en wireFiltrosDatos.
// comunidades = null: esta pantalla no filtra por comunidad.
export function renderFiltrosDatos(f, comunidades, nota = ''){
  const lista = comunidades ? comunidades.filter(c => !c.es_global) : null;
  const comunidad = lista ? (lista.find(c => c.id === f.comunidad) || { nombre: '' }).nombre : '';
  return renderPanelFiltros({ comunidades: lista, comunidad: f.comunidad, conCanal: false, desde: f.desde, hasta: f.hasta, vistas: leerVistas(state.clienteId, undefined, 'datos'), ids: IDS_DATOS })
    + declaracionPeriodo(f.desde, f.hasta, f.aviso, comunidad ? esc(comunidad) : (lista ? 'todas las comunidades' : ''))
    + (nota ? `<div class="sub" style="margin:0 0 10px">${esc(nota)} Las fechas son de Argentina y el día "hasta" está incluido.</div>` : '');
}
export function wireFiltrosDatos(recargar, alCambiar){
  acomodarPanel(document.getElementById('content'));
  const f = filtroDatos();
  wirePanelFiltros({
    ids: IDS_DATOS, area: 'datos', cliente: () => state.clienteId,
    leer: () => ({ comunidad: f.comunidad, canal: 'todos', desde: f.desde, hasta: f.hasta }),
    escribir: (c) => {
      if ('comunidad' in c) f.comunidad = c.comunidad || '';
      if ('desde' in c) { f.desde = c.desde; f.hasta = c.hasta; }
      if ('aviso' in c) f.aviso = c.aviso;
    },
    recargar: () => { if (alCambiar) alCambiar(); recargar(); },
  });
}
// Aviso cuando una lista tiene más filas que las que entrega la API por pedido.
export const avisoRecorte = (mostradas, total) => total > mostradas
  ? `<div class="sub" style="color:var(--warn)">Se muestran ${fmtInt(mostradas)} de ${fmtInt(total)}: la lista está recortada. Acotá el período o la comunidad para ver el resto.</div>` : '';
