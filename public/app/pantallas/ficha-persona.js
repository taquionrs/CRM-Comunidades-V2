// Ficha de la persona (se abre desde Contactos): sus datos, de dónde llegó, línea de tiempo de todos sus registros y su estado.
// Lee ficha_persona (db/060; encuentros desde db/063). Solo lee: no se edita nada desde acá. Dato personal: solo rol Marketing. Sin consentimientos todavía.
// Módulo nativo: no importa main.js.
import { esc, fmtInt, fmtFecha, haceCuanto } from '../util/formato.js';
import { canalPill } from '../util/canal.js';
import { pillOrigen } from '../pestanas/registro-unificado.js';
import { ETAPAS, PUNTOS, pillEtapa, loadEtapas } from '../pestanas/etapas.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

const ESTADOS = { clic_en_grupo: 'Hizo clic para entrar al grupo', en_grupo: 'Está en el grupo' };
export const etiquetaEstado = e => (e && ESTADOS[e]) || (e ? String(e).replace(/_/g, ' ') : 'Sin estado');
const vacio = '<span style="opacity:.6">—</span>';
const tarjetaDato = (t, v) => `<div class="kpi"><div class="v" style="font-size:15px; word-break:break-word">${v}</div><div class="l">${esc(t)}</div></div>`;

// Pura: arma el cuerpo de la ficha a partir de lo que devuelve ficha_persona.
export function renderFicha(f, et = null){
  if (!f || !f.persona) return '<div class="sub">No se encontró a esta persona (puede que ya no tenga registros).</div>';
  const p = f.persona, est = f.estado || {}, linea = Array.isArray(f.linea_de_tiempo) ? f.linea_de_tiempo : [];
  const datos = `<div class="kpi-grid" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px">
      ${tarjetaDato('Nombre', p.nombre ? esc(p.nombre) : 'Sin nombre')}
      ${tarjetaDato('Contacto', p.telefono ? canalPill(p.telefono) + ' ' + esc(p.telefono) : vacio)}
      ${tarjetaDato('Email', p.email ? esc(p.email) : vacio)}
      ${tarjetaDato('Barrio donde vive', p.barrio_vive ? esc(p.barrio_vive) : vacio)}
      ${tarjetaDato('Comunidad atribuida (primer contacto del bot)', p.comunidad_atribuida ? esc(p.comunidad_atribuida) : vacio)}
      ${tarjetaDato('Sigue en el grupo', (p.en_grupo || []).length ? (p.en_grupo || []).map(esc).join(', ') : 'No figura en ninguna lista')}
    </div>`;
  const llegada = `<div class="card"><h3>De dónde llegó</h3>
      <div class="sub" style="margin:0 0 8px">Pasó por ${fmtInt((p.origenes || []).length)} origen(es). El primero fue <b>${esc(p.primer_origen || '—')}</b>, el ${fmtFecha(p.primera_fecha)}.</div>
      <div>${(p.origenes || []).map(pillOrigen).join(' ')}</div>
      <div class="sub" style="margin:8px 0 0">${fmtInt(p.registros)} registro(s) en total · última actividad ${fmtFecha(p.ultima_fecha)} (${esc(haceCuanto(p.ultima_fecha))}).</div>
    </div>`;
  const estado = `<div class="card"><h3>Estado</h3>
      <div><span class="pill">${esc(etiquetaEstado(est.actual))}</span> ${(est.etiquetas || []).map(t => `<span class="pill">${esc(t)}</span>`).join(' ')}</div>
      ${(est.historial || []).length ? `<div class="tbl-wrap" style="margin-top:10px"><table><thead><tr><th>Cuándo</th><th>De</th><th>A</th><th>Quién lo cambió</th></tr></thead><tbody>${
        est.historial.map(h => `<tr><td class="mono">${fmtFecha(h.cuando)}</td><td>${esc(etiquetaEstado(h.de))}</td><td>${esc(etiquetaEstado(h.a))}</td><td>${esc(h.origen || '')}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="sub" style="margin:8px 0 0">Todavía no cambió de estado.</div>'}
    </div>`;
  const tiempo = `<div class="card"><h3>Línea de tiempo</h3>
      <div class="sub" style="margin:0 0 8px">Todo lo que se registró de esta persona, de cualquier fuente, del más nuevo al más viejo.</div>
      <div class="tbl-wrap"><table><thead><tr><th>Fecha</th><th>Origen</th><th>Comunidad</th><th>Detalle</th></tr></thead><tbody>${
        linea.map(x => `<tr><td class="mono" style="white-space:nowrap">${fmtFecha(x.fecha)}</td><td>${pillOrigen(x.origen)}</td><td>${x.comunidad ? esc(x.comunidad) : vacio}</td><td>${esc(x.detalle || '')}</td></tr>`).join('')
        || '<tr class="empty-row"><td colspan="4">Sin registros.</td></tr>'}</tbody></table></div>
    </div>`;
  const enc = Array.isArray(f.encuentros) ? f.encuentros : [];
  const encuentros = `<div class="card"><h3>Encuentros</h3>
      <div class="sub" style="margin:0 0 8px">Asistencia que se marcó a mano en la pestaña Encuentros. Si no figura un encuentro, todavía no se marcó (no quiere decir que faltó).</div>
      ${enc.length ? `<div class="tbl-wrap"><table><thead><tr><th>Encuentro</th><th>Fecha</th><th>Barrio</th><th>¿Asistió?</th></tr></thead><tbody>${
        enc.map(e => `<tr><td>${esc(e.titulo || 'Encuentro')}</td><td class="mono">${esc(String(e.fecha || '').slice(0, 10).split('-').reverse().join('/'))}</td><td>${e.barrio ? esc(e.barrio) : vacio}</td><td>${e.asistio ? '<span class="pill">Sí</span>' : '<span class="pill">No</span>'}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="sub" style="margin:0">Sin asistencia marcada.</div>'}
    </div>`;
  // Etapa y puntaje (db/064): aparecen si se pudieron leer; la ficha no depende de ellos.
  const etapa = et ? `<div class="card"><h3>Etapa y puntaje</h3>
      <div><span style="font-size:15px">${pillEtapa(et.etapa)}</span> <b style="margin-left:8px">${et.puntaje} punto(s)</b></div>
      <div class="sub" style="margin:8px 0 0">${esc((ETAPAS.find(e => e[0] === et.etapa) || [])[2] || '')}</div>
      <div class="sub" style="margin:4px 0 0">Suma: alta ${PUNTOS[0][1]}${et.en_grupo ? ` + grupo ${PUNTOS[1][1]}` : ''}${et.formularios ? ` + ${et.formularios} formulario(s) × ${PUNTOS[2][1]}` : ''}${et.anotaciones ? ` + ${et.anotaciones} anotación(es) × ${PUNTOS[3][1]}` : ''}${et.asistencias ? ` + ${et.asistencias} asistencia(s) × ${PUNTOS[4][1]}` : ''}.</div>
    </div>` : '';
  return datos + llegada + etapa + estado + encuentros + tiempo;
}

export function cerrarFicha(){
  const m = document.getElementById('modalFicha');
  if (m) m.remove();
  document.body.style.overflow = '';
  if (window.__fichaEsc) { document.removeEventListener('keydown', window.__fichaEsc); window.__fichaEsc = null; }
}
export async function abrirFicha(clave){
  cerrarFicha();
  const cont = document.createElement('div');
  cont.id = 'modalFicha'; cont.className = 'modal-full';
  cont.setAttribute('role', 'dialog'); cont.setAttribute('aria-modal', 'true'); cont.setAttribute('aria-label', 'Ficha de la persona');
  cont.innerHTML = `<div class="modal-full-head">
      <div><h2>Ficha de la persona</h2><div class="sub">Todo lo que el CRM sabe de ella. Es solo lectura: no se edita nada desde acá.</div></div>
      <div class="modal-full-acciones"><button type="button" class="btn" id="btnFichaCerrar">Cerrar ✕</button></div>
    </div>
    <div class="modal-full-cuerpo" id="cuerpoFicha">Cargando…</div>`;
  document.body.appendChild(cont);
  document.body.style.overflow = 'hidden';
  document.getElementById('btnFichaCerrar').onclick = cerrarFicha;
  window.__fichaEsc = e => { if (e.key === 'Escape') cerrarFicha(); };
  document.addEventListener('keydown', window.__fichaEsc);
  const cuerpo = document.getElementById('cuerpoFicha');
  try {
    const [{ data, error }, etapas] = await Promise.all([supabase.rpc('ficha_persona', { p_cliente: state.clienteId, p_clave: clave }), loadEtapas(clave)]);
    if (error) throw error;
    if (cuerpo) cuerpo.innerHTML = renderFicha(data, Array.isArray(etapas) ? etapas[0] || null : null);
  } catch (err) {
    if (cuerpo) cuerpo.innerHTML = `<div class="sub" style="color:var(--danger)">No se pudo cargar la ficha (¿falta aplicar la migración db/060?): ${esc(err.message)}</div>`;
  }
}
