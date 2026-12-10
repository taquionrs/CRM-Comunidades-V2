// Botón "Consultas": trazabilidad de Windsor (pantalla completa). Módulo nativo (PR 9, parte 2).
import { esc, fmtFechaAR, fmtInt, fmtMoney } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';

/* ================= Botón "Consultas": trazabilidad de Windsor (pantalla completa) ================= */
const TIPOS_CONSULTA = {
  entrega:    { etiqueta: 'Entrega de Windsor', ayuda: 'Windsor escribió o reemplazó filas en la base' },
  conversion: { etiqueta: 'Conversión',         ayuda: 'Se pasó lo recibido a las métricas por comunidad' },
  programada: { etiqueta: 'Programada',         ayuda: 'Trabajo diario automático (pg_cron)' },
  csv:        { etiqueta: 'CSV manual',         ayuda: 'Importación manual desde un archivo' },
  campanas:   { etiqueta: 'Campañas',          ayuda: 'Cambios al mapeo de campañas hechos desde el panel' },
  carga_miembros: { etiqueta: 'Carga de miembros', ayuda: 'Se cargó la lista de miembros de un grupo' },
};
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

export async function abrirConsultasWindsor(){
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
