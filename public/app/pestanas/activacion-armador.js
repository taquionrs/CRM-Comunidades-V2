// Armador de emails (Activación (Email)): el diseño del cliente + bloques simples + vista previa. Módulo de pantalla; la lógica pura está en nucleo/email.js.
// El armado se guarda solo en este navegador (por cliente) para no perderlo al cambiar de pestaña; el diseño del cliente se guarda en la base (email_tema).
import { esc } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { renderEnvioReal, wireEnvioReal } from './activacion-envio.js';
import { FUENTES, TIPOS_BLOQUE, normalizarTema, bloqueNuevo, bloquesIniciales, limpiarBloques, revisarBloques, construirEmail } from '../nucleo/email.js';

const CLAVE_LOCAL = (cliente) => `crm_email_armado_${cliente}`;
const COLORES = [['fondo', 'Fondo'], ['hoja', 'Hoja del email'], ['texto', 'Texto'], ['acento', 'Acento (títulos y botón)'], ['acento2', 'Acento 2 (separador)'], ['botonTexto', 'Texto del botón']];

export function leerArmado(cliente, almacen = globalThis.localStorage) {
  try {
    const o = JSON.parse(almacen.getItem(CLAVE_LOCAL(cliente)) || 'null');
    if (o && Array.isArray(o.bloques)) return { bloques: limpiarBloques(o.bloques), asunto: String(o.asunto ?? '').slice(0, 150) };
  } catch { /* sin armado guardado */ }
  return { bloques: bloquesIniciales(), asunto: '' };
}
export function guardarArmado(cliente, armado, almacen = globalThis.localStorage) {
  try { almacen.setItem(CLAVE_LOCAL(cliente), JSON.stringify({ bloques: armado.bloques, asunto: armado.asunto })); } catch { /* sin almacenamiento */ }
}

function campoBloque(b, i) {
  const inp = (campo, rotulo, tipo = 'text') => `<label class="sub" style="display:block">${esc(rotulo)}<br><input type="${tipo}" data-campo="${campo}" value="${esc(b[campo])}" maxlength="500" style="width:100%"></label>`;
  switch (b.tipo) {
    case 'titulo': return inp('texto', 'Título');
    case 'texto': return `<label class="sub" style="display:block">Texto (separá los párrafos con una línea en blanco)<br><textarea data-campo="texto" rows="4" maxlength="5000" style="width:100%">${esc(b.texto)}</textarea></label>`;
    case 'pie': return `<label class="sub" style="display:block">Nota al pie<br><textarea data-campo="texto" rows="2" maxlength="5000" style="width:100%">${esc(b.texto)}</textarea></label>`;
    case 'boton': return inp('texto', 'Texto del botón') + inp('url', 'Enlace (https://…)');
    case 'imagen': return inp('url', 'Dirección de la imagen (https://…, PNG o JPG)') + inp('alt', 'Descripción de la imagen') + inp('enlace', 'Enlace al hacer clic (opcional, https://…)');
    case 'encabezado': return '<div class="sub">Muestra el logo del cliente (se cambia en «Diseño del cliente»).</div>';
    default: return '';
  }
}

export function htmlBloques(bloques) {
  return bloques.map((b, i) => `<div class="arm-bloque" data-i="${i}" style="border:1px solid var(--border); border-radius:8px; padding:10px; margin-bottom:8px">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px"><b>${i + 1}. ${esc(TIPOS_BLOQUE[b.tipo].nombre)}</b>
      <span style="display:flex; gap:4px"><button type="button" class="btn" data-acc="subir" title="Subir" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn" data-acc="bajar" title="Bajar" ${i === bloques.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="btn" data-acc="borrar" title="Quitar">✕</button></span></div>
    ${campoBloque(b, i)}</div>`).join('') || '<div class="sub">No hay bloques: agregá uno.</div>';
}

function htmlTema(t) {
  return `<details style="margin:8px 0"><summary style="cursor:pointer"><b>Diseño del cliente</b> <span class="sub">(colores, tipografía y logo)</span></summary>
    <div style="display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:8px; margin-top:8px">
      ${COLORES.map(([k, n]) => `<label class="sub">${esc(n)}<br><input type="color" data-tema="${k}" value="${esc(t[k])}"></label>`).join('')}
      <label class="sub">Tipografía<br><select data-tema="fuente">${Object.entries(FUENTES).map(([k, f]) => `<option value="${k}" ${t.fuente === k ? 'selected' : ''}>${esc(f.nombre)}</option>`).join('')}</select></label>
      <label class="sub">Ancho del logo (px)<br><input type="number" min="60" max="400" data-tema="logoAncho" value="${t.logoAncho}"></label>
    </div>
    <label class="sub" style="display:block; margin-top:8px">Logo (https://…, PNG o JPG; el SVG no se ve en Gmail ni Outlook)<br><input type="text" data-tema="logo" value="${esc(t.logo)}" maxlength="500" style="width:100%; max-width:560px"></label>
    <div style="margin-top:8px"><button type="button" class="btn" id="armGuardarTema">Guardar diseño del cliente</button> <span class="sub" id="armTemaMsg" role="status"></span></div>
  </details>`;
}

export function renderArmador(d) {
  const tema = normalizarTema(d.tema);
  const hayMc = !!(d.mc && d.mc.conectado && (d.mc.audiencias || []).length);
  const sinTema = !d.tema;
  const arm = leerArmado(state.clienteId);
  return `<div class="card" id="actArmador"><h3>Armar el email</h3>
    <div class="sub">Armá el email con cajas simples; la vista previa se actualiza sola y usa el diseño del cliente${tema.nombre ? ` (${esc(tema.nombre)})` : ''}. Lo que armás queda guardado en este navegador.</div>
    ${d.temaError ? `<div class="sub" style="color:var(--warn)">No se pudo leer el diseño del cliente (¿falta aplicar db/086?). Se usa un diseño básico.</div>` : sinTema ? '<div class="sub" style="color:var(--warn)">Este cliente todavía no tiene diseño guardado: se usa uno básico. Editalo en «Diseño del cliente» y guardalo.</div>' : ''}
    ${htmlTema(tema)}
    <div style="display:flex; gap:16px; flex-wrap:wrap; align-items:flex-start; margin-top:8px">
      <div style="flex:1 1 340px; min-width:300px">
        <label class="sub" style="display:block; margin-bottom:8px">Asunto del email<br><input id="armAsunto" type="text" maxlength="150" value="${esc(arm.asunto)}" style="width:100%"></label>
        <div id="armBloques">${htmlBloques(arm.bloques)}</div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px">${Object.entries(TIPOS_BLOQUE).map(([k, v]) => `<button type="button" class="btn" data-agregar="${k}">+ ${esc(v.nombre)}</button>`).join('')}</div>
        <div style="margin-top:8px"><button type="button" class="btn" id="armReiniciar">Empezar de nuevo</button></div>
        <div style="margin-top:14px; padding-top:10px; border-top:1px solid var(--border)"><b>Mandar a Mailchimp</b>
          ${hayMc ? `<div class="sub">Usa la audiencia y los emails de «Contactos de prueba». Crea un borrador solo para esos emails: no se envía a nadie más.</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px"><button type="button" class="btn btn-azul" id="armBorrador">Crear borrador con este email</button><button type="button" class="btn" id="armPrueba" disabled>Enviarme una prueba</button></div>`
          : '<div class="sub" style="color:var(--warn)">Mailchimp no está conectado: se puede armar y ver el email, pero no crear el borrador.</div>'}
          <div class="sub" id="armResultado" role="status" style="margin-top:6px"></div></div>
        ${renderEnvioReal(d)}
      </div>
      <div style="flex:1 1 380px; min-width:300px"><div class="sub" style="margin-bottom:4px">Vista previa</div>
        <iframe id="armVista" title="Vista previa del email" sandbox="" style="width:100%; height:680px; border:1px solid var(--border); border-radius:8px; background:#fff"></iframe></div>
    </div></div>`;
}

export function wireArmador(d, recargar, ayudas = {}) {
  const caja = document.getElementById('actArmador');
  if (!caja) return;
  const cliente = state.clienteId;
  const arm = leerArmado(cliente);
  const tema = { ...normalizarTema(d.tema) };
  const el = (id) => document.getElementById(id);
  const pintarVista = () => { el('armVista').srcdoc = construirEmail(tema, arm.bloques, { vista: true }); };
  const guardar = () => guardarArmado(cliente, arm);
  const pintarBloques = () => { el('armBloques').innerHTML = htmlBloques(arm.bloques); pintarVista(); guardar(); };
  pintarVista();

  el('armAsunto').oninput = (e) => { arm.asunto = e.target.value; guardar(); };
  caja.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.campo) {
      const i = Number(t.closest('.arm-bloque')?.dataset.i);
      if (arm.bloques[i]) { arm.bloques[i][t.dataset.campo] = t.value; pintarVista(); guardar(); }
    } else if (t.dataset && t.dataset.tema) {
      tema[t.dataset.tema] = t.type === 'number' ? Number(t.value) : t.value;
      pintarVista();
    }
  });
  caja.addEventListener('change', (e) => {
    if (e.target.dataset && e.target.dataset.tema === 'fuente') { tema.fuente = e.target.value; pintarVista(); }
  });
  caja.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.agregar) { const n = bloqueNuevo(b.dataset.agregar); if (n) { arm.bloques.push(n); pintarBloques(); } return; }
    const i = Number(b.closest('.arm-bloque')?.dataset.i);
    if (b.dataset.acc === 'borrar') arm.bloques.splice(i, 1);
    else if (b.dataset.acc === 'subir' && i > 0) [arm.bloques[i - 1], arm.bloques[i]] = [arm.bloques[i], arm.bloques[i - 1]];
    else if (b.dataset.acc === 'bajar' && i < arm.bloques.length - 1) [arm.bloques[i + 1], arm.bloques[i]] = [arm.bloques[i], arm.bloques[i + 1]];
    else return;
    pintarBloques();
  });
  el('armReiniciar').onclick = () => {
    if (!window.confirm('¿Empezar de nuevo? Se pierde el email armado.')) return;
    arm.bloques = bloquesIniciales(); arm.asunto = ''; el('armAsunto').value = ''; pintarBloques();
  };
  el('armGuardarTema').onclick = async (e) => {
    const msg = el('armTemaMsg');
    if (!cliente) { msg.textContent = 'Elegí un cliente.'; return; }
    e.currentTarget.disabled = true; msg.style.color = ''; msg.textContent = 'Guardando…';
    const limpio = normalizarTema(tema);
    const r = await supabase.from('email_tema').upsert({ cliente_id: cliente, tema: limpio, actualizado_en: new Date().toISOString() }, { onConflict: 'cliente_id' });
    e.currentTarget.disabled = false;
    if (r.error) { msg.style.color = 'var(--warn)'; msg.textContent = 'No se pudo guardar: ' + r.error.message; return; }
    msg.textContent = 'Diseño guardado.';
  };
  wireEnvio(arm, tema, ayudas);
  wireEnvioReal(d, arm, tema, ayudas, recargar);
}

// Borrador en Mailchimp con el email armado y, después, un email de prueba a los emails de «Contactos de prueba». Nunca envía la campaña.
function wireEnvio(arm, tema, { invocar, parsear, emailsOk, enlace: enlaceDe, max } = {}) {
  const el = (id) => document.getElementById(id);
  const bBorrador = el('armBorrador'), bPrueba = el('armPrueba');
  if (!bBorrador || !invocar) return;
  const mostrar = (html, mal) => { const r = el('armResultado'); r.style.color = mal ? 'var(--warn)' : ''; r.innerHTML = html; };
  let campana = null, destinatarios = [];
  bBorrador.onclick = async () => {
    const lista = parsear(el('actEmails').value);
    if (!emailsOk(lista)) { mostrar(`Escribí de 1 a ${max} emails válidos en «Contactos de prueba».`, true); return; }
    const asunto = String(arm.asunto || '').trim();
    if (!asunto) { mostrar('Escribí el asunto del email.', true); return; }
    const problemas = revisarBloques(arm.bloques);
    if (problemas.length) { mostrar('Antes de crear el borrador:<ul>' + problemas.map(p => `<li>${esc(p)}</li>`).join('') + '</ul>', true); return; }
    if (!window.confirm(`Esto crea un BORRADOR de campaña en Mailchimp dirigido solo a ${lista.length} email(s). No se envía. ¿Seguimos?`)) return;
    bBorrador.disabled = true; bPrueba.disabled = true; mostrar('Trabajando…');
    try {
      const r = await invocar({ accion: 'borrador', audiencia: el('actAud').value, emails: lista, asunto, html: construirEmail(tema, arm.bloques) });
      if (r.error) return mostrar(esc(r.error), true);
      campana = r.data.campana; destinatarios = lista; bPrueba.disabled = !campana;
      const enlace = enlaceDe(r.data.enlace);
      const pend = (r.data.problemas || []).map(p => `<li>${esc(p.detalle || p.tipo)}</li>`).join('');
      mostrar(`Borrador creado (no se envió). ${enlace ? `<a href="${esc(enlace)}" target="_blank" rel="noopener">Abrirlo en Mailchimp</a>.` : ''} Chequeo de Mailchimp: ${r.data.listo === true ? 'listo para enviar' : r.data.listo === false ? 'tiene pendientes' : 'no se pudo chequear'}.${pend ? `<ul>${pend}</ul>` : ''} Con «Enviarme una prueba» te llega una copia para ver cómo se ve.`);
    } finally { bBorrador.disabled = false; }
  };
  bPrueba.onclick = async () => {
    if (!campana) return;
    if (!window.confirm(`Esto manda UN email de prueba a ${destinatarios.length} email(s). No se envía a la audiencia. ¿Seguimos?`)) return;
    bPrueba.disabled = true; mostrar('Enviando la prueba…');
    try {
      const r = await invocar({ accion: 'enviar_prueba', campana, emails: destinatarios });
      if (r.error) return mostrar(esc(r.error), true);
      mostrar(`Prueba enviada a ${destinatarios.length} email(s). Revisá la bandeja (y el spam).`);
    } finally { bPrueba.disabled = false; }
  };
}
