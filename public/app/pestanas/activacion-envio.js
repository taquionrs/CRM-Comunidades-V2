// Envío real de Activación (Email) (etapa 2): interruptor por cliente, pasos con confirmación y registro de lo hecho.
// Las condiciones de verdad se controlan en el servidor (supabase/functions/activacion-email/index.ts); esta pantalla solo guía y pide confirmar.
// Funciones puras arriba (tests/email-envio.test.mjs); pantalla abajo.
import { esc, fmtInt, fmtFechaAR } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { construirEmail, revisarBloques } from '../nucleo/email.js';

export const TIPOS_REGISTRO = { habilitar: 'Se encendió el envío real', deshabilitar: 'Se apagó el envío real', subida: 'Subida de contactos', prueba: 'Prueba enviada', envio: 'Campaña enviada', error: 'Error' };

/** Límite diario del plan Free de Mailchimp: avisar si la campaña lo supera (Mailchimp igual la rechazaría). */
export const LIMITE_DIARIO_FREE = 250;

/** La firma del email armado: si cambia después de preparar la campaña, hay que preparar de nuevo. */
export const firmaDeEmail = (asunto, html) => String(asunto ?? '').trim() + '\n' + String(html ?? '');

/** El texto escrito para confirmar tiene que ser exactamente la cantidad de destinatarios. */
export const confirmacionValida = (texto, destinatarios) => Number.isInteger(destinatarios) && destinatarios > 0 && String(texto ?? '').trim() === String(destinatarios);

/** Normaliza lo que devuelven las funciones de la base para el estado del envío. */
export function estadoDeEnvio(filas) {
  const f = Array.isArray(filas) ? filas[0] : null;
  return { habilitado: !!(f && f.habilitado === true), por: f?.habilitado_por || null, en: f?.habilitado_en || null };
}

/** Lo que se muestra del paso «Preparar envío»: cantidad, segmento, asunto y pendientes de Mailchimp. */
export function resumenDePreparacion(prep, asunto) {
  const n = Number.isInteger(prep?.destinatarios) ? prep.destinatarios : null;
  const avisos = [];
  if (n === null) avisos.push('Mailchimp no dijo a cuántas personas llegaría: no se puede confirmar el envío.');
  else if (n === 0) avisos.push('La campaña no tiene a quién llegar.');
  else if (n > LIMITE_DIARIO_FREE) avisos.push(`Son más de ${LIMITE_DIARIO_FREE} personas: el plan Free de Mailchimp no deja enviar tantos en un día.`);
  if (prep?.listo === false) avisos.push('El chequeo de Mailchimp tiene pendientes (abajo).');
  return { destinatarios: n, segmento: prep?.segmento || '', asunto: String(asunto ?? '').trim(), avisos, puedeConfirmar: n !== null && n > 0 };
}

export function htmlHistorial(filas) {
  const l = Array.isArray(filas) ? filas : [];
  if (!l.length) return '<div class="sub">Todavía no hay movimientos.</div>';
  return `<div class="tbl-wrap"><table><thead><tr><th>Cuándo</th><th>Qué</th><th>Quién</th><th>Asunto</th><th>Personas</th><th>Detalle</th></tr></thead><tbody>${l.map(f => `<tr>
    <td>${esc(fmtFechaAR(f.creado_en))}</td><td>${esc(TIPOS_REGISTRO[f.tipo] || f.tipo)}</td><td>${esc(f.usuario || '—')}</td><td>${esc(f.asunto || '')}</td><td>${f.destinatarios == null ? '' : esc(fmtInt(f.destinatarios))}</td><td>${esc(f.detalle || '')}</td></tr>`).join('')}</tbody></table></div>`;
}

export async function cargarEnvio() {
  if (!state.clienteId) return { envio: estadoDeEnvio(null), historial: [], envioError: false };
  const [e, h] = await Promise.all([
    supabase.rpc('activacion_envio_estado', { p_cliente: state.clienteId }),
    supabase.rpc('activacion_envio_historial', { p_cliente: state.clienteId, p_limite: 15 }),
  ]);
  return { envio: estadoDeEnvio(e.error ? null : e.data), historial: h.error ? [] : (h.data || []), envioError: !!(e.error || h.error) };
}

export function renderEnvioReal(d) {
  const hayMc = !!(d.mc && d.mc.conectado && (d.mc.audiencias || []).length);
  const e = d.envio || estadoDeEnvio(null);
  const cab = `<div style="margin-top:16px; padding-top:12px; border-top:2px solid var(--border)"><b>Envío real a la audiencia del cliente</b>`;
  if (d.envioError) return `${cab}<div class="sub" style="color:var(--warn)">No se pudo leer el estado del envío real (¿falta aplicar db/087?).</div></div>`;
  const estado = e.habilitado
    ? `<span class="pill pill-ok">Encendido</span> <span class="sub">por ${esc(e.por || '—')} el ${esc(e.en ? fmtFechaAR(e.en) : '—')}</span>`
    : '<span class="pill">Apagado</span> <span class="sub">No se puede subir ni mandar nada a la audiencia mientras esté apagado.</span>';
  const interruptor = `<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin:6px 0">${estado}
    <button type="button" class="btn ${e.habilitado ? '' : 'btn-azul'}" id="envToggle" data-habilitar="${e.habilitado ? '0' : '1'}">${e.habilitado ? 'Apagar el envío real' : 'Encender el envío real'}</button></div>
    ${e.habilitado ? '' : '<div class="sub">Encendelo solo cuando Legal haya validado la regla de consentimiento: con el envío real mandás emails a personas de verdad.</div>'}`;
  const pasos = !e.habilitado ? '' : !hayMc ? '<div class="sub" style="color:var(--warn)">Mailchimp no está conectado.</div>' : `
    <div style="display:grid; gap:8px; margin-top:8px; max-width:640px">
      <div class="sub"><b>1.</b> Subir a Mailchimp a las personas que aceptaron recibir emails (según la regla de consentimiento). Quien se dio de baja sigue de baja.</div>
      <div><button type="button" class="btn" id="envSubir">Subir contactos con consentimiento</button></div>
      <div class="sub"><b>2.</b> Preparar la campaña con el email armado, dirigida a todas las personas del cliente en la audiencia. Todavía no se envía.</div>
      <div><button type="button" class="btn btn-azul" id="envPreparar">Preparar el envío</button></div>
      <div id="envResumen" class="sub"></div>
      <div id="envPaso3" style="display:none; gap:8px">
        <div class="sub"><b>3.</b> Mandate una prueba de esta campaña a los emails de «Contactos de prueba» y revisá cómo llega. Es obligatorio antes de enviar.</div>
        <div><button type="button" class="btn" id="envPrueba">Mandar una prueba de este envío</button></div>
        <div class="sub"><b>4.</b> Para enviar a todas las personas, escribí la cantidad para confirmar.</div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap"><input id="envConfirmar" type="text" inputmode="numeric" autocomplete="off" style="width:110px" placeholder="Cantidad"><button type="button" class="btn btn-azul" id="envEnviar" disabled>Enviar ahora</button></div>
      </div>
    </div>`;
  return `${cab}${interruptor}${pasos}<div class="sub" id="envResultado" role="status" style="margin-top:6px"></div>
    <details style="margin-top:8px"><summary style="cursor:pointer"><b>Historial</b> <span class="sub">(quién hizo qué y cuándo)</span></summary><div style="margin-top:6px">${htmlHistorial(d.historial)}</div></details></div>`;
}

export function wireEnvioReal(d, arm, tema, { invocar, parsear, emailsOk, enlace: enlaceDe, max } = {}, recargar) {
  const el = (id) => document.getElementById(id);
  if (!el('envToggle') || !invocar) return;
  const mostrar = (html, mal) => { const r = el('envResultado'); r.style.color = mal ? 'var(--warn)' : ''; r.innerHTML = html; };
  const cliente = state.clienteId;

  el('envToggle').onclick = async (ev) => {
    const encender = ev.currentTarget.dataset.habilitar === '1';
    const msg = encender
      ? 'Vas a ENCENDER el envío real de este cliente: se van a poder subir contactos reales y mandar emails a la audiencia. Hacelo solo si Legal ya validó la regla de consentimiento. ¿Seguimos?'
      : 'Vas a APAGAR el envío real de este cliente. ¿Seguimos?';
    if (!window.confirm(msg)) return;
    ev.currentTarget.disabled = true; mostrar('Guardando…');
    const r = await supabase.rpc('activacion_envio_habilitar', { p_cliente: cliente, p_habilitar: encender });
    if (r.error) { ev.currentTarget.disabled = false; return mostrar(esc(r.error.message), true); }
    recargar();
  };
  if (!el('envPreparar')) return;

  let prep = null;   // { campana, destinatarios, firma }
  const bloquear = (v) => { for (const id of ['envSubir', 'envPreparar', 'envPrueba', 'envEnviar']) { const b = el(id); if (b) b.disabled = v; } };
  const refrescarEnviar = () => { const b = el('envEnviar'); if (b) b.disabled = !(prep && confirmacionValida(el('envConfirmar').value, prep.destinatarios)); };
  el('envConfirmar').oninput = refrescarEnviar;

  el('envSubir').onclick = async () => {
    if (!window.confirm('Esto sube a la audiencia de Mailchimp a las personas de este cliente que aceptaron recibir emails. Quien ya está (o se dio de baja) conserva su estado. ¿Seguimos?')) return;
    bloquear(true); mostrar('Subiendo…');
    try {
      const r = await invocar({ accion: 'subir', audiencia: el('actAud').value, cliente });
      if (r.error) return mostrar(esc(r.error), true);
      mostrar(`Listo: ${fmtInt(r.data.nuevos)} nuevo(s), ${fmtInt(r.data.actualizados)} ya estaban, ${fmtInt(r.data.errores)} con error.`);
    } finally { bloquear(false); refrescarEnviar(); }
  };

  el('envPreparar').onclick = async () => {
    const asunto = String(arm.asunto || '').trim();
    if (!asunto) return mostrar('Escribí el asunto del email.', true);
    const problemas = revisarBloques(arm.bloques);
    if (problemas.length) return mostrar('Antes de preparar:<ul>' + problemas.map(p => `<li>${esc(p)}</li>`).join('') + '</ul>', true);
    const html = construirEmail(tema, arm.bloques);
    bloquear(true); mostrar('Preparando…'); prep = null; el('envPaso3').style.display = 'none';
    try {
      const r = await invocar({ accion: 'preparar_envio', audiencia: el('actAud').value, cliente, asunto, html });
      if (r.error) return mostrar(esc(r.error), true);
      const res = resumenDePreparacion(r.data, asunto);
      const link = enlaceDe(r.data.enlace);
      const pend = (r.data.problemas || []).map(p => `<li>${esc(p.detalle || p.tipo)}</li>`).join('');
      el('envResumen').innerHTML = `<div style="border:1px solid var(--border); border-radius:8px; padding:10px; color:var(--text)">
        <div><b>${res.destinatarios === null ? '—' : esc(fmtInt(res.destinatarios))} persona(s)</b> recibirían este email.</div>
        <div class="sub">Destinatarios: todas las personas del cliente en la audiencia (${esc(res.segmento)}), solo suscriptas.</div>
        <div class="sub">Asunto: ${esc(res.asunto)}</div>
        ${link ? `<div class="sub"><a href="${esc(link)}" target="_blank" rel="noopener">Ver la campaña en Mailchimp</a></div>` : ''}
        ${res.avisos.map(a => `<div style="color:var(--warn)">${esc(a)}</div>`).join('')}${pend ? `<ul>${pend}</ul>` : ''}</div>`;
      mostrar('Campaña preparada (no se envió). Falta la prueba y la confirmación.');
      if (res.puedeConfirmar) { prep = { campana: r.data.campana, destinatarios: res.destinatarios, firma: firmaDeEmail(asunto, html) }; el('envPaso3').style.display = 'grid'; el('envConfirmar').value = ''; }
    } finally { bloquear(false); refrescarEnviar(); }
  };

  el('envPrueba').onclick = async () => {
    if (!prep) return;
    const lista = parsear(el('actEmails').value);
    if (!emailsOk(lista)) return mostrar(`Escribí de 1 a ${max} emails válidos en «Contactos de prueba».`, true);
    if (!window.confirm(`Esto manda UN email de prueba a ${lista.length} email(s). No se envía a la audiencia. ¿Seguimos?`)) return;
    bloquear(true); mostrar('Enviando la prueba…');
    try {
      const r = await invocar({ accion: 'enviar_prueba', campana: prep.campana, emails: lista, cliente });
      if (r.error) return mostrar(esc(r.error), true);
      mostrar(`Prueba enviada a ${lista.length} email(s). Revisala (y el spam) antes de enviar.`);
    } finally { bloquear(false); refrescarEnviar(); }
  };

  el('envEnviar').onclick = async () => {
    if (!prep) return;
    if (firmaDeEmail(arm.asunto, construirEmail(tema, arm.bloques)) !== prep.firma) return mostrar('Cambiaste el email después de preparar la campaña: prepará el envío de nuevo.', true);
    if (!confirmacionValida(el('envConfirmar').value, prep.destinatarios)) return mostrar('La cantidad escrita no coincide.', true);
    if (!window.confirm(`ÚLTIMA CONFIRMACIÓN: se envía «${String(arm.asunto).trim()}» a ${prep.destinatarios} persona(s) de verdad. No se puede deshacer. ¿Enviar?`)) return;
    bloquear(true); mostrar('Enviando…');
    const enviada = prep; prep = null;
    try {
      const r = await invocar({ accion: 'enviar_campana', cliente, campana: enviada.campana, confirmar: enviada.destinatarios });
      if (r.error) { prep = enviada; return mostrar(esc(r.error), true); }
      el('envPaso3').style.display = 'none';
      mostrar(`Enviado a ${fmtInt(r.data.destinatarios)} persona(s). Quedó en el historial.`);
      recargar();
    } finally { bloquear(false); refrescarEnviar(); }
  };
}
