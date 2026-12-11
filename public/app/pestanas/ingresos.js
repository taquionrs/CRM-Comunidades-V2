// Pestaña Ingresos (Fase 8, primer corte): sponsors por barrio. Cada grupo es un barrio y puede tener un sponsor a la vez (marca, precio mensual,
// vigencia y qué incluye). Lee sponsors_cliente y escribe con guardar_sponsor / borrar_sponsor (db/071). Solo rol Marketing.
// No trae ningún sponsor ni precio cargado: los carga el equipo. Módulo nativo: no importa main.js.
import { esc, fmtInt, fmtDia } from '../util/formato.js';
import { kpiGrid } from '../util/ui.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';

export const INCLUYE = [['portada', 'Portada de la landing'], ['newsletter', 'Newsletter'], ['grupo_whatsapp', 'Grupo de WhatsApp']];
export const nombreIncluye = k => (INCLUYE.find(i => i[0] === k) || [])[1] || k;

// null = no se pudo leer (por ejemplo, db/071 sin aplicar): la pantalla lo explica.
export async function loadIngresos(){
  const { data, error } = await supabase.rpc('sponsors_cliente', { p_cliente: state.clienteId, p_hoy: null });
  if (error) { console.warn('sponsors_cliente:', error.message); return null; }
  return data && Array.isArray(data.barrios) ? data : null;
}
export async function guardarSponsor(id, d){
  const { error } = await supabase.rpc('guardar_sponsor', { p_cliente: state.clienteId, p_id: id || null, p_marca: d.marca, p_comunidad: d.comunidad,
    p_precio: d.precio, p_moneda: d.moneda, p_desde: d.desde, p_hasta: d.hasta || null, p_incluye: d.incluye, p_notas: d.notas });
  return error ? error.message : null;
}
export async function borrarSponsor(id){
  const { error } = await supabase.rpc('borrar_sponsor', { p_cliente: state.clienteId, p_id: id });
  return error ? error.message : null;
}

export const dinero = (n, moneda) => moneda === 'USD' ? 'USD ' + Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 }) : '$ ' + Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
export const precioTexto = s => dinero(s.precio_mensual, s.moneda) + ' por mes';
export const vigenciaTexto = s => `desde ${fmtDia(s.desde)}${s.hasta ? ' hasta ' + fmtDia(s.hasta) : ', sin fecha de fin'}`;
// Ingreso mensual de los sponsors activos hoy, por moneda (no se convierten entre sí).
export function totalesMensuales(sponsors){
  const t = {};
  for (const s of (sponsors || []).filter(x => x.estado === 'activo')) t[s.moneda] = (t[s.moneda] || 0) + Number(s.precio_mensual);
  return t;
}
export const activoDe = (sponsors, comunidadId) => (sponsors || []).find(s => s.comunidad_id === comunidadId && s.estado === 'activo') || null;
export const proximoDe = (sponsors, comunidadId) => (sponsors || []).filter(s => s.comunidad_id === comunidadId && s.estado === 'proximo').sort((a, b) => String(a.desde).localeCompare(String(b.desde)))[0] || null;

// Valida lo escrito en el formulario antes de mandarlo (la base vuelve a validar todo). Devuelve { error } o { datos }.
export function leerFormulario(v){
  const marca = String(v.marca || '').trim();
  if (!marca) return { error: 'Poné la marca del sponsor.' };
  if (!v.comunidad) return { error: 'Elegí el barrio.' };
  const precio = Number(String(v.precio ?? '').replace(',', '.'));
  if (v.precio === '' || v.precio == null || !Number.isFinite(precio) || precio < 0) return { error: 'Poné el precio mensual (un número, 0 o más).' };
  if (!['USD', 'ARS'].includes(v.moneda)) return { error: 'Elegí la moneda.' };
  if (!v.desde) return { error: 'Poné desde qué fecha rige.' };
  if (v.hasta && v.hasta < v.desde) return { error: 'La fecha de fin no puede ser anterior a la de inicio.' };
  return { datos: { marca, comunidad: v.comunidad, precio, moneda: v.moneda, desde: v.desde, hasta: v.hasta || null, incluye: (v.incluye || []).filter(k => INCLUYE.some(i => i[0] === k)), notas: String(v.notas || '').trim().slice(0, 300) } };
}

function formularioSponsor(r, ed){
  const s = ed && ed.id ? (r.sponsors || []).find(x => x.id === ed.id) : null;
  const val = { marca: s ? s.marca : '', comunidad: s ? s.comunidad_id : (ed && ed.comunidad) || '', precio: s ? s.precio_mensual : '', moneda: s ? s.moneda : 'USD',
    desde: s ? String(s.desde).slice(0, 10) : String(r.hoy || '').slice(0, 10), hasta: s && s.hasta ? String(s.hasta).slice(0, 10) : '', incluye: s ? s.incluye : ['portada', 'newsletter', 'grupo_whatsapp'], notas: s ? s.notas : '' };
  const campo = (t, c) => `<label style="display:flex; flex-direction:column; gap:4px; font-size:13px">${t}${c}</label>`;
  return `<div class="card" id="ingForm"><h3>${s ? 'Editar sponsor' : 'Cargar un sponsor'}</h3>
    <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px">
      ${campo('Marca', `<input type="text" id="ingMarca" maxlength="80" value="${esc(val.marca)}" placeholder="Ej.: Café Molienda">`)}
      ${campo('Barrio', `<select id="ingBarrio"><option value="">Elegí un barrio</option>${(r.barrios || []).map(b => `<option value="${esc(b.id)}"${b.id === val.comunidad ? ' selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select>`)}
      ${campo('Precio por mes', `<input type="number" id="ingPrecio" min="0" step="0.01" value="${esc(val.precio)}" placeholder="0">`)}
      ${campo('Moneda', `<select id="ingMoneda"><option value="USD"${val.moneda === 'USD' ? ' selected' : ''}>USD (dólares)</option><option value="ARS"${val.moneda === 'ARS' ? ' selected' : ''}>ARS (pesos)</option></select>`)}
      ${campo('Rige desde', `<input type="date" id="ingDesde" value="${esc(val.desde)}">`)}
      ${campo('Hasta (opcional)', `<input type="date" id="ingHasta" value="${esc(val.hasta)}">`)}
    </div>
    <div style="margin-top:10px; font-size:13px">Qué incluye el espacio:
      ${INCLUYE.map(([k, n]) => `<label style="margin-left:12px; white-space:nowrap"><input type="checkbox" name="ingIncluye" value="${k}"${val.incluye.includes(k) ? ' checked' : ''}> ${esc(n)}</label>`).join('')}</div>
    <div style="margin-top:10px">${campo('Notas (opcional, hasta 300 letras)', `<input type="text" id="ingNotas" maxlength="300" value="${esc(val.notas)}">`)}</div>
    <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap; align-items:center">
      <button class="btn btn-on" type="button" id="ingGuardar">${s ? 'Guardar cambios' : 'Guardar sponsor'}</button>
      <button class="btn" type="button" id="ingCancelar">Cancelar</button>
      <span class="sub" id="ingEstado" role="status" style="margin:0"></span></div>
    <div class="sub" style="margin:8px 0 0">Un barrio no puede tener dos sponsors con fechas que se pisan. Los precios en dólares y en pesos no se suman entre sí.</div></div>`;
}

export function renderIngresos(r, ed){
  const intro = `<div class="card"><h3>Ingresos por sponsors</h3>
    <div class="sub">Cada grupo es un barrio y puede tener un sponsor a la vez. Acá se cargan las marcas, lo que pagan por mes, desde y hasta cuándo, y qué incluye el espacio. <b>No hay ningún sponsor ni precio cargado de antemano:</b> lo que se ve es lo que cargue el equipo.</div>`;
  if (!r) return intro + `<div class="sub" style="margin-top:8px">No se pudo cargar (¿falta aplicar la migración db/071?). El resto del CRM no cambia.</div></div>`;
  const barrios = r.barrios || [], sponsors = r.sponsors || [];
  const activos = sponsors.filter(s => s.estado === 'activo');
  const conSponsor = barrios.filter(b => activoDe(sponsors, b.id)).length;
  const tot = totalesMensuales(sponsors), monedas = Object.keys(tot).sort();
  const kpis = kpiGrid([
    [fmtInt(activos.length), 'Sponsors activos hoy'],
    [`${fmtInt(conSponsor)} de ${fmtInt(barrios.length)}`, 'Barrios con sponsor'],
    ...(monedas.length ? monedas.map(m => [dinero(tot[m], m), `Por mes (${m === 'USD' ? 'dólares' : 'pesos'})`]) : [['—', 'Por mes']]),
  ]);
  const filas = barrios.map(b => {
    const a = activoDe(sponsors, b.id), p = proximoDe(sponsors, b.id);
    const prox = p ? `<div class="sub" style="margin:2px 0 0">Próximo: ${esc(p.marca)} (${esc(vigenciaTexto(p))})</div>` : '';
    return a ? `<tr><td><b>${esc(b.nombre)}</b><div class="sub" style="margin:0">${fmtInt(b.miembros)} integrantes</div></td>
      <td>${esc(a.marca)}${a.notas ? `<div class="sub" style="margin:0">${esc(a.notas)}</div>` : ''}${prox}</td><td class="num">${esc(precioTexto(a))}</td>
      <td>${esc(vigenciaTexto(a))}</td><td>${(a.incluye || []).map(k => esc(nombreIncluye(k))).join(', ') || '—'}</td>
      <td style="white-space:nowrap"><button class="btn" type="button" data-ing-editar="${esc(a.id)}">Editar</button> <button class="btn" type="button" data-ing-borrar="${esc(a.id)}" aria-label="Borrar el sponsor ${esc(a.marca)}">✕</button></td></tr>`
      : `<tr><td><b>${esc(b.nombre)}</b><div class="sub" style="margin:0">${fmtInt(b.miembros)} integrantes</div></td>
      <td colspan="4"><span class="pill">Libre</span>${prox}</td><td><button class="btn" type="button" data-ing-nuevo="${esc(b.id)}">Cargar sponsor</button></td></tr>`;
  }).join('');
  const otros = sponsors.filter(s => s.estado !== 'activo').sort((x, y) => String(y.desde).localeCompare(String(x.desde)));
  const historial = otros.length ? `<div class="card"><h3>Próximos y anteriores</h3><div class="tbl-wrap"><table><thead><tr><th>Barrio</th><th>Marca</th><th class="num">Precio</th><th>Vigencia</th><th>Estado</th><th></th></tr></thead><tbody>${
    otros.map(s => `<tr><td>${esc(s.barrio)}</td><td>${esc(s.marca)}</td><td class="num">${esc(precioTexto(s))}</td><td>${esc(vigenciaTexto(s))}</td><td>${s.estado === 'proximo' ? 'Próximo' : 'Vencido'}</td>
      <td style="white-space:nowrap"><button class="btn" type="button" data-ing-editar="${esc(s.id)}">Editar</button> <button class="btn" type="button" data-ing-borrar="${esc(s.id)}" aria-label="Borrar el sponsor ${esc(s.marca)}">✕</button></td></tr>`).join('')}</tbody></table></div></div>` : '';
  const vacio = !sponsors.length ? `<div class="sub" style="margin-top:8px">Todavía no hay sponsors cargados. Elegí un barrio de la tabla y tocá «Cargar sponsor».</div>` : '';
  const tabla = barrios.length ? `<div class="tbl-wrap"><table><thead><tr><th>Barrio</th><th>Sponsor</th><th class="num">Precio</th><th>Vigencia</th><th>Incluye</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>`
    : '<div class="sub">Todavía no hay grupos (barrios) cargados para este cliente.</div>';
  return intro + kpis + `</div>` + (ed ? formularioSponsor(r, ed) : '') + `<div class="card"><h3>Espacios por barrio</h3>${tabla}${vacio}</div>` + historial;
}

export function wireIngresos(r, recargar){
  if (!r) return;
  const est = state.ingresos || (state.ingresos = { editando: null });
  const aviso = t => { const el = document.getElementById('ingEstado'); if (el) el.textContent = t; };
  document.querySelectorAll('[data-ing-nuevo]').forEach(b => { b.onclick = () => { est.editando = { id: null, comunidad: b.dataset.ingNuevo }; recargar(); }; });
  document.querySelectorAll('[data-ing-editar]').forEach(b => { b.onclick = () => { est.editando = { id: b.dataset.ingEditar }; recargar(); }; });
  document.querySelectorAll('[data-ing-borrar]').forEach(b => { b.onclick = async () => {
    const s = (r.sponsors || []).find(x => x.id === b.dataset.ingBorrar);
    if (!s || !confirm(`¿Borrar el sponsor «${s.marca}» de ${s.barrio}? No se puede deshacer.`)) return;
    b.disabled = true;
    const err = await borrarSponsor(s.id);
    if (err) { b.disabled = false; alert('No se pudo borrar: ' + err); return; }
    est.editando = null; recargar();
  }; });
  const cancelar = document.getElementById('ingCancelar');
  if (cancelar) cancelar.onclick = () => { est.editando = null; recargar(); };
  const guardar = document.getElementById('ingGuardar');
  if (guardar) guardar.onclick = async () => {
    const v = id => (document.getElementById(id) || {}).value;
    const l = leerFormulario({ marca: v('ingMarca'), comunidad: v('ingBarrio'), precio: v('ingPrecio'), moneda: v('ingMoneda'), desde: v('ingDesde'), hasta: v('ingHasta'),
      incluye: [...document.querySelectorAll('input[name="ingIncluye"]:checked')].map(c => c.value), notas: v('ingNotas') });
    if (l.error) return aviso(l.error);
    guardar.disabled = true; aviso('Guardando…');
    const err = await guardarSponsor(est.editando && est.editando.id, l.datos);
    if (err) { guardar.disabled = false; aviso('No se pudo guardar: ' + err); return; }
    est.editando = null; recargar();
  };
}
