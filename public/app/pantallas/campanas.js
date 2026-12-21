// Botón "Campañas": qué campañas de Meta cuentan (pantalla completa). Módulo nativo (PR 9, parte 2).
import { state } from '../nucleo/estado.js';
import { supabase } from '../datos/cliente.js';
import { esc, fmtDia, fmtInt, fmtMoney } from '../util/formato.js';

/* CAMPANAS:INICIO */
// Sección "Campañas" (db/026): todas las campañas y conjuntos que llegan de Windsor, y desde acá se elige cuáles cuentan para las métricas.
// Una campaña nueva aparece "Sin asignar" y NO suma hasta que se la clasifica. Funciones puras (se prueban en tests/panel-campanas.test.mjs).
const estadoCampana = (f) => f.regla_id == null ? 'sin_asignar' : (f.cuenta ? 'cuenta' : 'no_cuenta');
const ETIQUETA_ESTADO_CAMPANA = { cuenta: 'Cuenta', no_cuenta: 'No cuenta', sin_asignar: 'Sin asignar', mixto: 'Mixto' };
// Canal (db/082): una campaña que cuenta puede ser "con ManyChat" (lleva a un flow), "sin ManyChat" (interacción, alcance, perfil: va a un bloque aparte) o estar sin clasificar.
const ETIQUETA_CANAL_CAMPANA = { manychat: 'Con ManyChat', sin_manychat: 'Sin ManyChat', sin_clasificar: 'Sin clasificar', mixto: 'Mixto' };
const canalCampana = (f) => estadoCampana(f) !== 'cuenta' ? null : (f.canal === 'manychat' || f.canal === 'sin_manychat' ? f.canal : 'sin_clasificar');
// Espera una decisión: es nueva (sin regla) o ya cuenta pero nadie dijo si lleva a ManyChat. Lo que "no cuenta" no se clasifica.
const necesitaCanal = (f) => estadoCampana(f) === 'sin_asignar' || canalCampana(f) === 'sin_clasificar';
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
    const canales = new Set(g.filas.map((f) => canalCampana(f) || ''));
    g.canal = canales.size === 1 ? ([...canales][0] || null) : 'mixto';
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
// Tarjetas por canal, contadas por conjunto: con ManyChat, sin ManyChat y a decidir (nuevas + las que ya cuentan sin canal). Lo que no cuenta queda afuera.
function resumenCanales(filas){
  const r = { manychat: { n: 0, gasto: 0 }, sin_manychat: { n: 0, gasto: 0 }, sin_clasificar: { n: 0, gasto: 0 } };
  for (const f of filas) {
    const k = canalCampana(f) || (estadoCampana(f) === 'sin_asignar' ? 'sin_clasificar' : null);
    if (!k) continue;
    r[k].n++; r[k].gasto += Number(f.gasto) || 0;
  }
  for (const k of Object.keys(r)) r[k].gasto = Math.round(r[k].gasto * 100) / 100;
  return r;
}
// Campañas (grupos) que esperan decisión, para el aviso del paso previo y la cola del asistente.
const gruposPorClasificar = (grupos) => grupos.filter((g) => g.filas.some(necesitaCanal));
// Comunidad que probablemente corresponde a un conjunto, por el nombre (BOEDO, DEVOTO...). Ignora palabras que no distinguen.
const PALABRAS_COMUNES = new Set(['villa', 'cortado', 'jarrito', 'general', 'comunidad', 'grupo']);
function comunidadSugerida(adset, comunidades){
  const k = claveTexto(adset);
  for (const c of comunidades || []) {
    const palabras = claveTexto(c.nombre).trim().split(' ').filter((w) => w.length >= 4 && !PALABRAS_COMUNES.has(w));
    if (palabras.some((w) => k.includes(' ' + w + ' ') || k.includes(w))) return c.id;
  }
  return '';
}
// Paso previo de Control_Comunidades: cuántas campañas hay por canal y cuántas esperan decisión (por campaña, no por conjunto).
export function pasoPrevioCampanas(filas, cliente){
  const grupos = agruparCampanas(filasDelCliente(filas, cliente));
  const cuentan = grupos.filter((g) => g.estado === 'cuenta');
  return {
    conManychat: cuentan.filter((g) => g.canal === 'manychat').length,
    sinManychat: cuentan.filter((g) => g.canal === 'sin_manychat').length,
    porClasificar: gruposPorClasificar(grupos).length,
  };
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
// 's:' = campaña SIN ManyChat (siempre global del cliente, va a un bloque aparte). 'g:' y 'c:' = CON ManyChat.
const valorDestinoCampana = (f) => { const e = estadoCampana(f); return e === 'cuenta' ? (f.comunidad_id ? 'c:' + f.comunidad_id : (f.canal === 'sin_manychat' ? 's:' : 'g:') + f.cliente_id) : e === 'no_cuenta' ? 'no' : 'sin'; };
function interpretarDestinoCampana(valor){
  if (valor === 'sin') return { accion: 'sin_asignar', comunidad: null };
  if (valor === 'no') return { accion: 'no_cuenta', comunidad: null };
  if (typeof valor === 'string' && valor.startsWith('c:') && valor.length > 2) return { accion: 'cuenta', comunidad: valor.slice(2), canal: 'manychat' };
  if (typeof valor === 'string' && valor.startsWith('g:') && valor.length > 2) return { accion: 'cuenta_global', comunidad: null, cliente: valor.slice(2), canal: 'manychat' };
  if (typeof valor === 'string' && valor.startsWith('s:') && valor.length > 2) return { accion: 'cuenta_global', comunidad: null, cliente: valor.slice(2), canal: 'sin_manychat' };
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
let alCerrarCampanas = null, huboCambiosCampanas = false;   // al cerrar el panel con cambios, la pantalla de atrás se vuelve a dibujar
function cerrarCampanas(){
  const avisar = huboCambiosCampanas ? alCerrarCampanas : null;
  huboCambiosCampanas = false; alCerrarCampanas = null;
  const a = document.getElementById('modalCanal'); if (a) a.remove();
  if (window.__canalEsc) { document.removeEventListener('keydown', window.__canalEsc, true); window.__canalEsc = null; }
  const m = document.getElementById('modalCampanas');
  if (m) m.remove();
  document.body.style.overflow = '';
  if (window.__campanasEsc) { document.removeEventListener('keydown', window.__campanasEsc); window.__campanasEsc = null; }
  if (avisar) avisar();
}
// opciones.clasificar: abre directo el asistente de canal con las campañas que esperan decisión.
export async function abrirCampanas(opciones = {}){
  cerrarCampanas();
  alCerrarCampanas = (opciones && opciones.alCerrar) || null;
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
    const visibles = clientes.filter((c) => !cliente || cliente === 'sin' || c.id === cliente || valorActual === 'g:' + c.id || valorActual === 's:' + c.id || comunidades.some((x) => x.cliente_id === c.id && valorActual === 'c:' + x.id));
    const grupos = visibles.map((c) => {
      const cs = comunidades.filter((x) => x.cliente_id === c.id);
      return `<optgroup label="Sin ManyChat · ${esc(c.nombre)}"><option value="s:${c.id}" ${valorActual === 's:' + c.id ? 'selected' : ''}>Sin ManyChat · ${esc(c.nombre)} (bloque aparte)</option></optgroup>` +
        `<optgroup label="Campaña global · ${esc(c.nombre)}"><option value="g:${c.id}" ${valorActual === 'g:' + c.id ? 'selected' : ''}>Global · ${esc(c.nombre)} (sin comunidad)</option></optgroup>` +
        (cs.length ? `<optgroup label="Solo si apunta a una comunidad · ${esc(c.nombre)}">${cs.map((x) => `<option value="c:${x.id}" ${valorActual === 'c:' + x.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</optgroup>` : '');
    }).join('');
    return (conMixto ? '<option value="" selected disabled>Mixto: ver conjuntos</option>' : '') +
      `<option value="sin" ${valorActual === 'sin' ? 'selected' : ''}>Sin asignar (no suma)</option>` +
      `<option value="no" ${valorActual === 'no' ? 'selected' : ''}>No cuenta (no suma)</option>` + grupos;
  };
  const pastilla = (e) => `<span class="est ${e === 'cuenta' ? 'ok' : e === 'no_cuenta' ? 'mal' : 'medio'}">${esc(ETIQUETA_ESTADO_CAMPANA[e])}</span>`;
  // Canal (db/082): relleno azul = con ManyChat, trazo = sin ManyChat, punteado = sin clasificar. Solo para lo que cuenta; el resto muestra un guion.
  const ESTILO_CANAL = {
    manychat: 'background:var(--azul-accion); border:1.5px solid var(--azul-accion); color:#fff',
    sin_manychat: 'background:transparent; border:1.5px solid var(--text-strong); color:var(--text-strong)',
    sin_clasificar: 'background:transparent; border:1.5px dashed var(--text-muted); color:var(--text-muted)',
    mixto: 'background:transparent; border:1.5px solid var(--text-muted); color:var(--text-muted)',
  };
  const chipCanal = (k, extra) => k ? `<span class="chip-canal" data-canal="${k}" style="display:inline-block; padding:2px 9px; border-radius:999px; font-size:11.5px; font-weight:600; white-space:nowrap; ${ESTILO_CANAL[k]}">${esc(ETIQUETA_CANAL_CAMPANA[k])}</span>${extra || ''}` : '<span class="sub">—</span>';

  const pintar = () => {
    const cuerpo = el('cuerpoCampanas'); if (!cuerpo) return;
    const clienteElegido = clientes.find((c) => c.id === cliente) || null;
    const filasAlcance = filasDelCliente(filas, clienteElegido);
    const ocultas = filas.length - filasAlcance.length;
    const res = resumenCampanas(filasAlcance);
    const grupos = filtrarCampanas(agruparCampanas(filasAlcance), { estado, texto });
    const canales = resumenCanales(filasAlcance);
    const porClasificar = gruposPorClasificar(agruparCampanas(filasAlcance));
    const tarjetaCanal = (k, t) => `<div class="kpi" style="${k === 'manychat' ? 'border-color:var(--azul-accion)' : k === 'sin_clasificar' && canales[k].n ? 'border-style:dashed; border-color:var(--warn)' : ''}"><div class="v" style="font-size:16px">${fmtMoney(canales[k].gasto)}</div><div class="l">${chipCanal(k)}</div><div class="sub" style="margin-top:4px">${fmtInt(canales[k].n)} conjuntos</div></div>`;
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
        <td>${chipCanal(g.canal)}</td>
        <td><select class="cp-destino" data-campana="${esc(g.campana)}" data-adset="" title="${conjuntos.length ? 'Aplica a toda la campaña; los conjuntos con regla propia la conservan' : ''}">${opcionesDestino(valorGrupo, g.estado === 'mixto')}</select></td>
      </tr>`;
      const hijos = abierto ? conjuntos.map((f) => `<tr>
        <td></td><td style="padding-left:26px; word-break:break-word; color:var(--text-muted)">${esc(f.adset)}</td>
        <td class="mono">${fmtMoney(f.gasto)}</td><td class="mono">${fmtInt(f.conversaciones)}</td><td class="mono">${fmtInt(f.clics)}</td>
        <td>${pastilla(estadoCampana(f))}${f.alcance === 'campana' ? '<div class="sub" style="margin:2px 0 0">por la campaña</div>' : ''}${f.motivo && !f.cuenta ? `<div class="sub" style="margin:2px 0 0" title="${esc(f.motivo)}">${esc(f.motivo.slice(0, 60))}${f.motivo.length > 60 ? '…' : ''}</div>` : ''}</td>
        <td>${chipCanal(canalCampana(f))}</td>
        <td><select class="cp-destino" data-campana="${esc(f.campana)}" data-adset="${esc(f.adset)}">${opcionesDestino(valorDestinoCampana(f), false)}</select></td>
      </tr>`).join('') : '';
      return fila + hijos;
    }).join('');

    cuerpo.innerHTML = `
      ${porClasificar.length ? `<div id="cpAvisoCanal" style="border:1.5px dashed var(--warn); border-radius:var(--r-card); padding:12px 14px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap">
        <div><b>${fmtInt(porClasificar.length)} ${porClasificar.length === 1 ? 'campaña espera' : 'campañas esperan'} que decidas su canal.</b><div class="sub" style="margin:2px 0 0">¿Lleva a la gente a un flow de ManyChat o no? Las nuevas no suman hasta que lo definas; las que ya contaban siguen igual.</div></div>
        <button type="button" class="btn btn-azul" id="cpClasificar">Clasificar ahora</button></div>` : ''}
      <div class="kpi-grid" style="margin-bottom:12px">${tarjeta('Cuentan', res.cuenta)}${tarjeta('No cuentan', res.no_cuenta)}${tarjeta('Sin asignar', res.sin_asignar)}${tarjeta('Total de los últimos ' + dias + ' días', res.total)}</div>
      <div class="kpi-grid" style="margin-bottom:12px">${tarjetaCanal('manychat')}${tarjetaCanal('sin_manychat')}${tarjetaCanal('sin_clasificar')}</div>
      ${aviso ? `<div class="sub" style="color:${hayCambios ? 'var(--warn)' : 'var(--ok)'}; margin-bottom:10px">${esc(aviso)}</div>` : ''}
      <div class="filters" style="align-items:flex-end; margin-bottom:10px">
        <label>Período<select id="cpDias">${[30, 60, 90, 180, 365].map((d) => `<option value="${d}" ${d === dias ? 'selected' : ''}>Últimos ${d} días</option>`).join('')}</select></label>
        <label>Cliente<select id="cpCliente"><option value="">Todos los clientes</option>${clientes.map((c) => `<option value="${c.id}" ${cliente === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>
        <label>Buscar<input type="search" id="cpTexto" value="${esc(texto)}" placeholder="Campaña o conjunto" style="width:240px"></label>
      </div>
      <div class="sub" style="margin:0 0 10px">${clienteElegido
        ? `Se muestran las campañas de <b>${esc(clienteElegido.nombre)}</b>: las que nombran al cliente o ya tienen una regla suya.${ocultas ? ` Hay ${fmtInt(ocultas)} conjuntos de otros clientes de Taquion ocultos: elegí "Todos los clientes" para verlos.` : ''}`
        : 'Se muestran las campañas de todos los clientes de la cuenta de Windsor, incluidas las que no son de ningún cliente del CRM.'}</div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px">${chips}</div>
      <div class="tbl-wrap"><table><thead><tr><th></th><th>Campaña / conjunto</th><th>Gasto</th><th>Conversaciones</th><th>Clics</th><th>Estado</th><th>Canal</th><th>Destino</th></tr></thead>
        <tbody>${filasHtml || '<tr class="empty-row"><td colspan="8">No hay campañas para este filtro.</td></tr>'}</tbody></table></div>
      <div class="sub" style="margin-top:10px">Lo que no tiene regla (Sin asignar) no suma. "No cuenta" conserva la regla y su gasto se registra en Consultas. Cada cambio queda en el historial con tu nombre.</div>
      <div class="sub" style="margin-top:6px"><b>Campañas globales</b> (el prospecto elige su comunidad dentro del flow): asignalas a <b>Global · cliente</b>. Su gasto queda a nivel cliente, en la fila "Campañas globales (sin comunidad)" de Control_Comunidades, y cuenta en los totales, pero no se suma a ninguna comunidad. <b>No las asignes a "(general)"</b>: esa es una comunidad real (el grupo y el bot que dispara los triggers). "Solo si apunta a una comunidad" es para anuncios dirigidos a un barrio concreto.</div>`;

    cuerpo.querySelectorAll('[data-cp-estado]').forEach((b) => { b.onclick = () => { estado = b.dataset.cpEstado; pintar(); }; });
    cuerpo.querySelectorAll('[data-cp-abrir]').forEach((b) => { b.onclick = () => { const k = b.dataset.cpAbrir; if (abiertas.has(k)) abiertas.delete(k); else abiertas.add(k); pintar(); }; });
    el('cpDias').onchange = () => { dias = Number(el('cpDias').value); cargar(); };
    el('cpCliente').onchange = () => { cliente = el('cpCliente').value; pintar(); };
    el('cpTexto').oninput = () => { texto = el('cpTexto').value; const pos = el('cpTexto').selectionStart; pintar(); const t = el('cpTexto'); t.focus(); t.setSelectionRange(pos, pos); };
    cuerpo.querySelectorAll('.cp-destino').forEach((s) => { s.onchange = () => guardar(s); });
    if (el('cpClasificar')) el('cpClasificar').onclick = () => abrirAsistente(porClasificar.map((g) => g.campana));
  };

  /* ---- Asistente de canal (Layout C): una campaña por vez, "¿manda a la gente a un flow de ManyChat?" ---- */
  const cerrarAsistente = () => {
    const m = document.getElementById('modalCanal'); if (m) m.remove();
    if (window.__canalEsc) { document.removeEventListener('keydown', window.__canalEsc, true); window.__canalEsc = null; }
  };
  const abrirAsistente = (cola) => {
    cerrarAsistente();
    if (!cola || !cola.length) return;
    let idx = 0, paso = 1, resp = '', modo = 'global', comUna = '', porConjunto = {}, clienteSel = '', trabajando = false, error = '';
    const ov = document.createElement('div');
    ov.id = 'modalCanal';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'canalTitulo');
    ov.style.cssText = 'position:fixed; inset:0; z-index:1100; background:rgba(0,0,0,.62); display:flex; align-items:center; justify-content:center; padding:16px; overflow:auto';
    document.body.appendChild(ov);
    window.__canalEsc = (ev) => { if (ev.key === 'Escape') { ev.stopImmediatePropagation(); cerrarAsistente(); } };
    document.addEventListener('keydown', window.__canalEsc, true);

    const grupoActual = () => {
      const c = clientes.find((x) => x.id === cliente) || null;
      return agruparCampanas(filasDelCliente(filas, c)).find((g) => g.campana === cola[idx]) || null;
    };
    const clienteDe = (g) => {
      const r = g.filas.find((f) => f.cliente_id);
      if (r) return r.cliente_id;
      const porNombre = clientes.find((c) => perteneceAlCliente(g.filas[0], c));
      return (porNombre && porNombre.id) || (cliente && cliente !== 'sin' ? cliente : '') || clienteSel;
    };
    // Dónde se escribe la regla: toda la campaña si todo está pendiente y sin reglas por conjunto; si no, solo los conjuntos pendientes.
    const objetivos = (g) => {
      const pend = g.filas.filter(necesitaCanal);
      const todo = pend.length === g.filas.length && !g.filas.some((f) => f.alcance === 'conjunto');
      return todo ? [{ adset: null }] : pend.map((f) => ({ adset: f.adset || null }));
    };
    const siguiente = async () => {
      idx++; paso = 1; resp = ''; modo = 'global'; comUna = ''; porConjunto = {}; error = '';
      if (idx >= cola.length) { cerrarAsistente(); aviso = 'Listo: no quedan campañas por clasificar. Tocá "Recalcular ahora" para ver el efecto en las métricas, o se aplica solo con la actualización diaria.'; hayCambios = true; pintar(); return; }
      pintarAs();
    };
    const llamar = (camp, adset, accion, comunidad, cli, canal) => supabase.rpc('guardar_regla_campana', {
      p_campana: camp, p_adset: adset, p_accion: accion, p_comunidad: comunidad, p_motivo: null, p_por: nombrePor() || null, p_cliente: cli || null, p_canal: canal,
    });
    const guardarAs = async (g) => {
      const cli = clienteDe(g);
      if (!cli) { error = 'Elegí a qué cliente pertenece la campaña.'; return pintarAs(); }
      let llamadas = [];
      if (resp === 'no') llamadas = objetivos(g).map((o) => [o.adset, 'cuenta_global', null, cli, 'sin_manychat']);
      else if (modo === 'global') llamadas = objetivos(g).map((o) => [o.adset, 'cuenta_global', null, cli, 'manychat']);
      else if (modo === 'una') {
        if (!comUna) { error = 'Elegí la comunidad.'; return pintarAs(); }
        llamadas = objetivos(g).map((o) => [o.adset, 'cuenta', comUna, null, 'manychat']);
      } else {
        const pend = g.filas.filter((f) => necesitaCanal(f) && f.adset);
        if (pend.some((f) => !(porConjunto[f.adset] ?? comunidadSugerida(f.adset, comunidadesDe(cli))))) { error = 'Elegí una comunidad (o "Global") para cada conjunto.'; return pintarAs(); }
        llamadas = pend.map((f) => { const v = porConjunto[f.adset] ?? comunidadSugerida(f.adset, comunidadesDe(cli)); return v === 'g' ? [f.adset, 'cuenta_global', null, cli, 'manychat'] : [f.adset, 'cuenta', v, null, 'manychat']; });
      }
      trabajando = true; error = ''; pintarAs();
      for (const [adset, accion, com, cl, canal] of llamadas) {
        const { error: e } = await llamar(g.campana, adset, accion, com, cl, canal);
        if (e) { trabajando = false; error = 'No se pudo guardar: ' + e.message; await cargar(); return pintarAs(); }
      }
      trabajando = false;
      huboCambiosCampanas = true; state.pasoPrevioCampanas = null;
      await cargar();
      await siguiente();
    };
    const comunidadesDe = (cli) => comunidades.filter((c) => c.cliente_id === cli);
    const pintarAs = () => {
      const g = grupoActual();
      if (!g) { if (idx < cola.length - 1) { idx++; return pintarAs(); } return cerrarAsistente(); }
      const cli = clienteDe(g), coms = comunidadesDe(cli);
      const conjuntos = g.filas.filter((f) => f.adset);
      const radio = (nombre, valor, marcado, titulo, ayuda) => `<label style="display:flex; gap:10px; align-items:flex-start; border:1.5px solid ${marcado ? 'var(--accent)' : 'var(--border-strong)'}; background:${marcado ? 'var(--accent-dim)' : 'transparent'}; border-radius:var(--r-card); padding:10px 12px; cursor:pointer"><input type="radio" name="${nombre}" value="${valor}" ${marcado ? 'checked' : ''} style="margin-top:3px"><span><b>${titulo}</b><span class="sub" style="display:block; margin:2px 0 0">${ayuda}</span></span></label>`;
      const cab = `<div style="display:flex; justify-content:space-between; align-items:center; gap:10px"><span class="sub" style="margin:0; text-transform:uppercase; letter-spacing:.06em; font-weight:600">Paso ${paso} de 2 · campaña ${idx + 1} de ${cola.length}</span>${paso === 2 ? chipCanal(resp === 'si' ? 'manychat' : 'sin_manychat') : ''}</div>
        <div><div class="mono" style="font-size:12px; font-weight:600; word-break:break-all">${esc(g.campana)}</div><div class="sub" style="margin:2px 0 0">${conjuntos.length ? fmtInt(conjuntos.length) + ' conjuntos' : 'sin conjuntos'} · ${fmtMoney(g.gasto)} · ${fmtInt(g.conversaciones)} conversaciones · ${esc(fmtDia(g.desde))} → ${esc(fmtDia(g.hasta))}</div></div>`;
      let cuerpoAs = '', pie = '';
      if (paso === 1) {
        cuerpoAs = `<h2 id="canalTitulo" style="margin:0; font-size:17px">¿Esta campaña manda a la gente a un flow de ManyChat?</h2>
          ${radio('canalResp', 'si', resp === 'si', 'Sí, hay un flow', 'El anuncio abre WhatsApp o Instagram con un mensaje que dispara ManyChat.')}
          ${radio('canalResp', 'no', resp === 'no', 'No, no hay flow', 'Interacción, alcance, visitas al perfil o a una página.')}
          <details style="border:1.5px dashed var(--border-strong); border-radius:var(--r-card); padding:10px 12px"><summary style="font-weight:600; cursor:pointer">¿Cómo lo sé?</summary>
            <ul class="sub" style="margin:8px 0 0; padding-left:18px"><li>El objetivo de Meta es mensajes de WhatsApp o Instagram.</li><li>El anuncio lleva un código de zona en el mensaje.</li><li>Hay entradas en Data_Cruda en esas fechas.</li></ul></details>`;
        pie = `<button type="button" class="btn" data-as="despues">Decidir después</button><button type="button" class="btn btn-azul" data-as="sig" ${resp ? '' : 'disabled'}>Siguiente</button>`;
      } else if (resp === 'si') {
        const sinCli = !cli ? `<label class="sub" style="display:flex; flex-direction:column; gap:3px">Cliente<select id="asCliente"><option value="">Elegí un cliente</option>${clientes.map((c) => `<option value="${c.id}" ${clienteSel === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>` : '';
        const filasPorConjunto = modo === 'por_conjunto' ? `<div style="display:flex; flex-direction:column; gap:6px">${g.filas.filter((f) => necesitaCanal(f) && f.adset).map((f) => { const v = porConjunto[f.adset] ?? comunidadSugerida(f.adset, coms); return `<label style="display:flex; justify-content:space-between; align-items:center; gap:10px"><span class="mono" style="font-size:12px; word-break:break-all">${esc(f.adset)}</span><select data-as-conj="${esc(f.adset)}"><option value="">Elegí…</option><option value="g" ${v === 'g' ? 'selected' : ''}>Global del cliente</option>${coms.map((c) => `<option value="${c.id}" ${v === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>`; }).join('')}</div>` : '';
        cuerpoAs = `<h2 id="canalTitulo" style="margin:0; font-size:17px">¿A qué comunidad va su gasto?</h2>${sinCli}
          ${conjuntos.length > 1 ? radio('canalModo', 'por_conjunto', modo === 'por_conjunto', 'Por conjunto', 'Cada conjunto a su comunidad (por ejemplo BOEDO, DEVOTO, PALERMO). Sugerimos una por el nombre; revisala.') : ''}${filasPorConjunto}
          ${radio('canalModo', 'una', modo === 'una', 'Una comunidad', 'Toda la campaña a una sola.')}
          ${modo === 'una' ? `<select id="asUna"><option value="">Elegí la comunidad…</option>${coms.map((c) => `<option value="${c.id}" ${comUna === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>` : ''}
          ${radio('canalModo', 'global', modo === 'global', 'Global del cliente', 'El prospecto elige su comunidad dentro del flow. Va en la fila "Campañas globales".')}`;
        pie = `<button type="button" class="btn" data-as="atras">Atrás</button><button type="button" class="btn btn-azul" data-as="guardar" ${trabajando ? 'disabled' : ''}>${trabajando ? 'Guardando…' : 'Guardar'}</button>`;
      } else {
        const sinCli = !cli ? `<label class="sub" style="display:flex; flex-direction:column; gap:3px">Cliente<select id="asCliente"><option value="">Elegí un cliente</option>${clientes.map((c) => `<option value="${c.id}" ${clienteSel === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>` : '';
        cuerpoAs = `<h2 id="canalTitulo" style="margin:0; font-size:17px">Confirmá cómo se va a mostrar</h2>${sinCli}
          <div style="border:1.5px solid var(--border-strong); border-radius:var(--r-card); padding:12px; display:flex; flex-direction:column; gap:8px">
            <div><b>Va a un bloque aparte</b> en Control_Comunidades.</div>
            <div class="sub" style="margin:0">Se muestra: inversión, clics en el enlace, CTR y costo por clic.</div>
            <div class="sub" style="margin:0">No entra en: costo por mensaje, costo por miembro ni cobertura, ni en las filas de las comunidades.</div>
          </div>
          <div class="sub" style="margin:0">Se aplica a ${conjuntos.length ? fmtInt(conjuntos.length) + ' conjuntos de la campaña' : 'toda la campaña'}.</div>`;
        pie = `<button type="button" class="btn" data-as="atras">Atrás</button><button type="button" class="btn btn-azul" data-as="guardar" ${trabajando ? 'disabled' : ''}>${trabajando ? 'Guardando…' : 'Guardar'}</button>`;
      }
      ov.innerHTML = `<div style="background:var(--panel); border:1px solid var(--border-strong); border-radius:12px; padding:22px; width:min(560px, 100%); display:flex; flex-direction:column; gap:14px">
        ${cab}${cuerpoAs}${error ? `<div class="sub" role="alert" style="color:var(--danger); margin:0">${esc(error)}</div>` : ''}
        <div style="display:flex; justify-content:space-between; gap:10px">${pie}</div></div>`;
      ov.querySelectorAll('input[name="canalResp"]').forEach((r) => { r.onchange = () => { resp = r.value; pintarAs(); }; });
      ov.querySelectorAll('input[name="canalModo"]').forEach((r) => { r.onchange = () => { modo = r.value; pintarAs(); }; });
      if (ov.querySelector('#asUna')) ov.querySelector('#asUna').onchange = (e) => { comUna = e.target.value; };
      if (ov.querySelector('#asCliente')) ov.querySelector('#asCliente').onchange = (e) => { clienteSel = e.target.value; pintarAs(); };
      ov.querySelectorAll('[data-as-conj]').forEach((x) => { x.onchange = () => { porConjunto[x.dataset.asConj] = x.value; }; });
      const bt = (k) => ov.querySelector(`[data-as="${k}"]`);
      if (bt('despues')) bt('despues').onclick = siguiente;
      if (bt('sig')) bt('sig').onclick = () => { if (!resp) return; paso = 2; modo = (resp === 'si' && conjuntos.length > 1) ? 'por_conjunto' : 'global'; pintarAs(); };
      if (bt('atras')) bt('atras').onclick = () => { paso = 1; error = ''; pintarAs(); };
      if (bt('guardar')) bt('guardar').onclick = () => guardarAs(g);
      const primero = ov.querySelector('input[type="radio"]:checked') || ov.querySelector('input, select, button'); if (primero) primero.focus();
    };
    pintarAs();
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
      p_campana: sel.dataset.campana, p_adset: sel.dataset.adset || null, p_accion: accion.accion, p_comunidad: accion.comunidad, p_motivo: null, p_por: nombrePor() || null, p_cliente: accion.cliente || null, p_canal: accion.canal || null,
    });
    if (error) { aviso = 'No se pudo guardar: ' + error.message; hayCambios = false; await cargar(); return; }
    huboCambiosCampanas = true; state.pasoPrevioCampanas = null;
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
  if (opciones && opciones.clasificar) { const b = el('cpClasificar'); if (b) b.click(); }
}
