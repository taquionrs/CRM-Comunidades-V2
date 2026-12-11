// Pestaña Resumen: cómo crece la base de personas (Fase 2 del roadmap). Lee resumen_crm (db/061), calculado sobre Contactos.
// «Alta» = la primera vez que la persona apareció en cualquier fuente; su origen es el PRIMERO por el que llegó. Solo lee: no cambia la
// atribución ni ninguna métrica. Solo rol Marketing. Módulo nativo: no importa main.js; wireResumen recibe `recargar`.
import { esc, fmtInt } from '../util/formato.js';
import { kpiGrid } from '../util/ui.js';
import { filtroDatos, hayFiltroDatos, wireFiltrosDatos } from '../nucleo/filtros-datos.js';
import { hoyAR } from '../nucleo/periodo.js';
import { ORIGENES } from './registro-unificado.js';
import { loadResumenIntereses, renderTarjetaIntereses } from './intereses.js';
import { ETAPAS, loadEtapas, contarEtapas, textoReglas } from './etapas.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

export const SEMANAS_MAX = 26;
// Un color por origen (mismo orden que los botones de Data_Cruda y Contactos); legibles en el tema oscuro.
export const COLOR_ORIGEN = { 'Bot de WhatsApp': '#5b9cf5', 'Instagram': '#e879a8', 'Lista de miembros': '#6ccf8e', 'Formulario web': '#f0b34a', 'Formulario de encuentro': '#a78bfa' };

// null = no se pudo leer (por ejemplo, db/061 sin aplicar): la pantalla lo explica.
export async function loadResumen(f){
  const { data, error } = await supabase.rpc('resumen_crm', { p_cliente: state.clienteId, p_desde: f.desde || null, p_hasta: f.hasta || null });
  if (error) { console.warn('resumen_crm:', error.message); return null; }
  // Etapas de las personas (db/064): si todavía no está aplicada, el resto del Resumen sigue igual.
  const etapas = data ? await loadEtapas() : null;
  // Retención por mes de alta (db/066): igual, si falta, el resto sigue.
  const ret = data ? await supabase.rpc('retencion_por_alta', { p_cliente: state.clienteId }) : null;
  if (ret && ret.error) console.warn('retencion_por_alta:', ret.error.message);
  // Intereses (db/070): igual, si falta, el resto sigue.
  const intereses = data ? await loadResumenIntereses() : null;
  return data ? { ...data, etapas: etapas ? contarEtapas(etapas) : null, retencion: ret && !ret.error ? ret.data || [] : null, intereses } : null;
}

const diaMes = iso => { const [, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}`; };
export const porcentaje = (n, total) => total > 0 ? Math.round((n / total) * 100) : 0;
// Cambio contra el período anterior: ▲ / ▼ / = con el porcentaje; null si no hay con qué comparar.
export function variacion(actual, anterior){
  if (anterior == null) return null;
  if (anterior === 0) return actual === 0 ? { signo: '=', texto: 'igual que el período anterior' } : { signo: '▲', texto: `${fmtInt(actual)} más que el período anterior (que tuvo 0)` };
  const p = Math.round(((actual - anterior) / anterior) * 100);
  return { signo: p > 0 ? '▲' : p < 0 ? '▼' : '=', texto: `${p > 0 ? '+' : ''}${p} % vs. el período anterior (${fmtInt(anterior)})` };
}
// Semanas (lunes) con sus altas por origen, solo las últimas SEMANAS_MAX; los huecos se rellenan con 0 para no esconder semanas sin altas.
export function armarSemanas(semanal, acumulado, max = SEMANAS_MAX){
  const acum = Array.isArray(acumulado) ? acumulado : [];
  const semanas = acum.map(a => String(a.semana).slice(0, 10)).slice(-max);
  const porSemana = new Map(semanas.map(s => [s, {}]));
  for (const x of Array.isArray(semanal) ? semanal : []) { const s = String(x.semana).slice(0, 10); if (porSemana.has(s)) porSemana.get(s)[x.origen] = x.n; }
  return semanas.map(s => {
    const o = porSemana.get(s);
    return { semana: s, porOrigen: o, total: Object.values(o).reduce((n, v) => n + v, 0), acumulado: (acum.find(a => String(a.semana).slice(0, 10) === s) || {}).total ?? 0 };
  });
}

const leyenda = origenes => origenes.map(o => `<span style="display:inline-flex; align-items:center; gap:5px; margin-right:12px; font-size:12px"><span aria-hidden="true" style="width:10px; height:10px; border-radius:2px; background:${COLOR_ORIGEN[o] || '#888'}"></span>${esc(o)}</span>`).join('');
const barra = (partes, maximo) => `<div style="display:flex; height:14px; width:100%; background:var(--panel-sunken); border-radius:3px; overflow:hidden">${partes.filter(p => p.n > 0).map(p => `<div title="${esc(p.titulo)}" style="width:${maximo ? (p.n / maximo) * 100 : 0}%; background:${p.color}"></div>`).join('')}</div>`;

export function renderResumen(r, f){
  const filtros = `<div class="card"><h3>Período</h3>
    <div class="filters" style="margin:8px 0">
      <label>Desde<input type="date" id="fdDesde" value="${esc(f.desde)}"></label>
      <label>Hasta<input type="date" id="fdHasta" value="${esc(f.hasta)}"></label>
      <button class="btn" id="btnResumen30" type="button">Últimos 30 días</button>
      <button class="btn" id="btnResumen90" type="button">Últimos 90 días</button>
      <button class="btn ${hayFiltroDatos(f) ? '' : 'on'}" id="fdLimpiar" type="button">Todo el histórico</button>
    </div>
    <div class="sub" style="margin:0">Las fechas son de Argentina y el día "hasta" está incluido. Si elegís "desde", se compara con el período anterior de igual largo. La comunidad no filtra esta pantalla: las personas de formularios no la traen.</div>
  </div>`;
  if (!r) return filtros + `<div class="card"><h3>Resumen</h3><div class="sub">No se pudo cargar (¿falta aplicar la migración db/061?). El resto del CRM no cambia.</div></div>`;
  const v = variacion(r.altas, r.altas_anterior);
  const cal = r.calidad || {}, personas = cal.personas || 0;
  const semanas = armarSemanas(r.semanal, r.acumulado);
  const origenesPresentes = ORIGENES.map(o => o[0]).filter(o => (r.por_origen || []).some(x => x.origen === o));
  const maxSem = Math.max(1, ...semanas.map(s => s.total)), maxAcum = Math.max(1, ...semanas.map(s => s.acumulado));
  const totalOrigen = (r.por_origen || []).reduce((n, x) => n + x.n, 0);
  const kpis = kpiGrid([
    [fmtInt(r.contactos), `Personas en la base (al ${diaMes(r.hasta)})`],
    [fmtInt(r.altas), `Altas del ${diaMes(r.desde)} al ${diaMes(r.hasta)}${v ? ` — ${v.signo} ${esc(v.texto)}` : ''}`],
    [fmtInt(r.activos_30) + ` (${porcentaje(r.activos_30, r.contactos)} %)`, 'Con actividad en los últimos 30 días'],
  ]);
  const porOrigen = `<div class="card"><h3>Altas por origen</h3>
    <div class="sub" style="margin:0 0 8px">De dónde llegaron por primera vez las ${fmtInt(r.altas)} personas del período (su primer origen).</div>
    <div class="tbl-wrap"><table><thead><tr><th>Origen</th><th class="num">Altas</th><th class="num">%</th><th style="width:40%"></th></tr></thead><tbody>${
      (r.por_origen || []).map(x => `<tr><td>${esc(x.origen)}</td><td class="num">${fmtInt(x.n)}</td><td class="num">${porcentaje(x.n, totalOrigen)} %</td><td>${barra([{ n: x.n, color: COLOR_ORIGEN[x.origen] || '#888', titulo: x.origen }], totalOrigen)}</td></tr>`).join('')
      || '<tr class="empty-row"><td colspan="4">Sin altas en el período.</td></tr>'}</tbody></table></div></div>`;
  const semanal = `<div class="card"><h3>Altas por semana</h3>
    <div class="sub" style="margin:0 0 8px">Semanas de lunes a domingo, por origen${semanas.length >= SEMANAS_MAX ? ` (las últimas ${SEMANAS_MAX} del período)` : ''}. La última semana puede estar incompleta.</div>
    <div style="margin-bottom:8px">${leyenda(origenesPresentes)}</div>
    <div class="tbl-wrap"><table><thead><tr><th>Semana del</th><th class="num">Altas</th><th class="num">Personas en la base</th><th style="width:45%">Altas por origen</th></tr></thead><tbody>${
      semanas.map(s => `<tr><td class="mono">${diaMes(s.semana)}</td><td class="num">${fmtInt(s.total)}</td><td class="num">${fmtInt(s.acumulado)}</td><td>${barra(origenesPresentes.map(o => ({ n: s.porOrigen[o] || 0, color: COLOR_ORIGEN[o] || '#888', titulo: `${o}: ${s.porOrigen[o] || 0}` })), maxSem)}</td></tr>`).join('')
      || '<tr class="empty-row"><td colspan="4">Sin semanas en el período.</td></tr>'}</tbody></table></div>
    <div class="sub" style="margin:10px 0 0">Crecimiento de la base: de ${fmtInt((semanas[0] || {}).acumulado ?? 0)} a ${fmtInt((semanas[semanas.length - 1] || {}).acumulado ?? 0)} personas en estas semanas. ${barra([{ n: (semanas[semanas.length - 1] || {}).acumulado || 0, color: 'var(--accent)', titulo: 'Personas en la base' }], maxAcum)}</div>
  </div>`;
  const asis = r.asistencia;
  const asistencia = asis && asis.marcas > 0 ? `<div class="card"><h3>Asistencia a encuentros</h3>
    <div class="sub" style="margin:0 0 8px">Sobre lo marcado a mano en Encuentros (en todos los encuentros, no solo los del período). Lo que no se marcó no cuenta.</div>
    ${kpiGrid([[fmtInt(asis.asistieron) + ` de ${fmtInt(asis.marcas)}`, `Asistencias marcadas (${porcentaje(asis.asistieron, asis.marcas)} %)`], [fmtInt(asis.personas), 'Personas distintas que asistieron'], [fmtInt(asis.encuentros), 'Encuentros con asistencia marcada']])}
  </div>` : '';
  const totalEt = r.etapas ? Object.values(r.etapas).reduce((n, v) => n + v, 0) : 0;
  const etapas = r.etapas ? `<div class="card"><h3>Personas por etapa</h3>
    <div class="sub" style="margin:0 0 8px">Cómo está hoy la base (no depende del período elegido). Cada persona está en una sola etapa.</div>
    <div class="tbl-wrap"><table><thead><tr><th>Etapa</th><th class="num">Personas</th><th class="num">%</th><th style="width:40%"></th></tr></thead><tbody>${
      ETAPAS.map(([k, l, d]) => `<tr><td>${esc(l)}<div class="sub" style="margin:0">${esc(d)}</div></td><td class="num">${fmtInt(r.etapas[k] || 0)}</td><td class="num">${porcentaje(r.etapas[k] || 0, totalEt)} %</td><td>${barra([{ n: r.etapas[k] || 0, color: 'var(--accent)', titulo: `${l}: ${porcentaje(r.etapas[k] || 0, totalEt)} %` }], totalEt)}</td></tr>`).join('')}</tbody></table></div>
    ${textoReglas()}</div>` : '';
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const nombreMes = iso => { const [a, m] = String(iso).slice(0, 7).split('-'); return `${MESES[Number(m) - 1] || m} ${a}`; };
  const retencion = Array.isArray(r.retencion) && r.retencion.length ? `<div class="card"><h3>Retención por mes de alta</h3>
    <div class="sub" style="margin:0 0 8px">Las personas agrupadas por el mes en que aparecieron por primera vez. «Entraron a un grupo» son las que figuraron alguna vez en una lista de miembros; la <b>retención</b> es cuántas de ellas siguen en un grupo hoy. Es la mirada por personas del CRR (que mira las listas de cada comunidad). Los meses recientes todavía tienen poco recorrido.</div>
    <div class="tbl-wrap"><table><thead><tr><th>Mes de alta</th><th class="num">Altas</th><th class="num">Entraron a un grupo</th><th class="num">Siguen en un grupo</th><th class="num">Retención</th><th class="num">Con actividad (30 días)</th></tr></thead><tbody>${
      r.retencion.map(x => `<tr><td>${esc(nombreMes(x.mes))}</td><td class="num">${fmtInt(x.personas)}</td><td class="num">${fmtInt(x.entraron_grupo)} (${porcentaje(x.entraron_grupo, x.personas)} %)</td><td class="num">${fmtInt(x.siguen_en_grupo)}</td><td class="num">${x.entraron_grupo ? porcentaje(x.siguen_en_grupo, x.entraron_grupo) + ' %' : '—'}</td><td class="num">${fmtInt(x.activos_30)} (${porcentaje(x.activos_30, x.personas)} %)</td></tr>`).join('')}</tbody></table></div></div>` : '';
  const fila = (t, n, ayuda) => `<tr><td>${esc(t)}<div class="sub" style="margin:0">${esc(ayuda)}</div></td><td class="num">${fmtInt(n)}</td><td class="num">${porcentaje(n, personas)} %</td><td>${barra([{ n, color: 'var(--accent)', titulo: `${t}: ${porcentaje(n, personas)} %` }], personas)}</td></tr>`;
  const calidad = `<div class="card"><h3>Calidad de la base</h3>
    <div class="sub" style="margin:0 0 8px">De las ${fmtInt(personas)} personas, cuántas tienen cada dato. Sirve para saber a cuántas se puede escribir y a cuántas ubicar en el mapa.</div>
    <div class="tbl-wrap"><table><thead><tr><th>Dato</th><th class="num">Personas</th><th class="num">%</th><th style="width:40%"></th></tr></thead><tbody>
      ${fila('Teléfono', cal.con_telefono || 0, 'Las de Instagram no tienen hasta que lo dejen')}
      ${fila('Nombre', cal.con_nombre || 0, 'Del CRM o de lo que mandó ManyChat')}
      ${fila('Email', cal.con_email || 0, 'Necesario para la newsletter')}
      ${fila('Barrio donde vive', cal.con_barrio || 0, 'Se completa con el campo estándar de los formularios')}
    </tbody></table></div></div>`;
  return filtros + `<div class="card"><h3>Crecimiento de la base de personas</h3>
    <div class="sub">Cuántas personas hay en el CRM, de cualquier fuente (bot, Instagram, listas de miembros y formularios), y cómo crece. Una <b>alta</b> es la primera vez que la persona apareció en alguna fuente. Es solo una vista: no cambia la atribución ni ninguna métrica. Los miembros nuevos por semana de cada grupo siguen en Overview.</div>
    ${kpis}</div>` + porOrigen + semanal + etapas + retencion + asistencia + renderTarjetaIntereses(r.intereses, personas) + calidad;
}

export function wireResumen(recargar){
  wireFiltrosDatos(recargar);
  const rango = dias => {
    const f = filtroDatos(), hoy = hoyAR();
    const d = new Date(hoy + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (dias - 1));
    f.desde = d.toISOString().slice(0, 10); f.hasta = hoy; recargar();
  };
  const b30 = document.getElementById('btnResumen30'), b90 = document.getElementById('btnResumen90');
  if (b30) b30.onclick = () => rango(30);
  if (b90) b90.onclick = () => rango(90);
}
