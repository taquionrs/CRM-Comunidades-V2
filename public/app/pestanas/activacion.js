// Pestaña Activación (Email): el recorrido para mandar una campaña de email por Mailchimp, con el próximo paso ideal.
// Etapa 1: dice en qué paso se está y qué sigue. Etapa 3 (prueba): una tarjeta para subir contactos de prueba y crear un borrador solo con los emails indicados; nunca envía.
// Funciones puras arriba (tests/panel-activacion.test.mjs); pantalla abajo.
import { esc, fmtInt } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { semanaActual } from './destacadas.js';

// Emails de prueba escritos a mano: separados por coma, punto y coma, espacio o salto de línea; sin repetidos y en minúsculas.
export const parsearEmails = (txt) => [...new Set(String(txt || '').split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean))];
export const MAX_PRUEBA = 5;
export const emailsDePruebaValidos = (lista) => Array.isArray(lista) && lista.length >= 1 && lista.length <= MAX_PRUEBA && lista.every(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
// El enlace del borrador solo se muestra si es https y de Mailchimp.
export const enlaceDeMailchimp = (u) => /^https:\/\/[a-z0-9]+\.admin\.mailchimp\.com\//.test(String(u || '')) ? String(u) : null;

export const ESTADO_PASO = { ok: 'Listo', siguiente: 'Siguiente paso', pendiente: 'Pendiente', futuro: 'Próximamente' };

// Cuántas personas del CRM podrían recibir emails: las que tienen email (el consentimiento se define aparte, con Legal).
export function resumenPersonas(contactos){
  const lista = Array.isArray(contactos) ? contactos : [];
  const conEmail = lista.filter(c => c.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email).trim()));
  const porBarrio = new Map();
  for (const c of conEmail) { const b = (c.barrio_vive || '').trim() || 'Sin barrio'; porBarrio.set(b, (porBarrio.get(b) || 0) + 1); }
  return { total: lista.length, conEmail: conEmail.length, porBarrio: [...porBarrio].sort((a, b) => b[1] - a[1]) };
}
// ¿Las destacadas aprobadas son de esta semana? (el contenido de la campaña sale de ahí).
export const destacadasDeLaSemana = (vigentes, ahora) => !!vigentes && vigentes.semana === semanaActual(ahora) && (vigentes.items || []).length > 0;

/**
 * Los pasos del recorrido y cuál es el siguiente. `mc` = respuesta de la función (o null si no se pudo consultar), `personas` = resumenPersonas,
 * `destacadas` = true si hay destacadas aprobadas de esta semana. El siguiente paso es el primero que no está listo y se puede hacer hoy.
 */
export function pasosActivacion({ mc, personas, destacadas }){
  const conectado = !!(mc && mc.conectado);
  const aud = conectado ? mc.audiencias : [];
  const conBarrio = aud.some(a => a.tieneBarrio === true);
  const pasos = [
    { key: 'conexion', titulo: 'Conectar Mailchimp', ok: conectado,
      detalle: conectado ? `Conectado a «${mc.cuenta}».` : (mc && mc.error) || 'No se pudo consultar Mailchimp.',
      accion: conectado ? '' : 'Cargá la clave MAILCHIMP_API_KEY como secreto de la función activacion-email en Supabase (la carga una persona, nunca por chat) y volvé a consultar.' },
    { key: 'audiencia', titulo: 'Tener una audiencia', ok: conectado && aud.length > 0, bloqueado: !conectado,
      detalle: conectado ? (aud.length ? `${aud.length} audiencia(s): ${aud.map(a => `${a.nombre} (${fmtInt(a.contactos)})`).join(' · ')}.` : 'La cuenta no tiene audiencias todavía.') : 'Depende de la conexión.',
      accion: 'Creá la audiencia en Mailchimp (una sola para todas las comunidades, separada por etiquetas).' },
    { key: 'barrio', titulo: 'Campo «barrio» en la audiencia', ok: conBarrio, bloqueado: !conectado || !aud.length,
      detalle: conBarrio ? 'La audiencia ya tiene el campo BARRIO.' : 'Falta el campo BARRIO, para armar envíos por barrio.',
      accion: 'En la próxima etapa el CRM lo crea solo; por ahora se puede crear a mano en Mailchimp (Audience › Settings › Audience fields, etiqueta BARRIO).' },
    { key: 'personas', titulo: 'Personas con email en el CRM', ok: personas.conEmail > 0,
      detalle: personas.conEmail ? `${fmtInt(personas.conEmail)} de ${fmtInt(personas.total)} personas tienen email.` : 'Todavía no hay personas con email.', accion: 'Los emails llegan por los formularios de las landings y la nominación.' },
    { key: 'consentimiento', titulo: 'Consentimiento para recibir emails', ok: false, futuro: true,
      detalle: 'El CRM todavía no guarda quién aceptó recibir emails.', accion: 'Hay que definirlo con Legal antes de enviar personas a Mailchimp: solo viaja quien aceptó (etapa 2).' },
    { key: 'contenido', titulo: 'Contenido: destacadas aprobadas de esta semana', ok: !!destacadas,
      detalle: destacadas ? 'Hay destacadas aprobadas esta semana: son el contenido de la edición.' : 'Todavía no hay destacadas aprobadas esta semana.', accion: 'Aprobalas en Crecimiento › Destacadas.' },
    { key: 'borrador', titulo: 'Crear la campaña como borrador en Mailchimp', ok: false, futuro: true,
      detalle: 'El CRM arma la campaña como borrador (nunca la envía). Por ahora solo en modo prueba, con la tarjeta de abajo.', accion: 'Probalo con tus emails de prueba; con personas reales falta el consentimiento.' },
    { key: 'envio', titulo: 'Probar y enviar', ok: false, futuro: true,
      detalle: 'La prueba y el envío los hacés vos desde Mailchimp.', accion: 'Después de revisar el borrador.' },
  ];
  let siguienteMarcado = false;
  for (const p of pasos) {
    p.estado = p.ok ? 'ok' : p.futuro ? 'futuro' : (!siguienteMarcado && !p.bloqueado) ? 'siguiente' : 'pendiente';
    if (p.estado === 'siguiente') siguienteMarcado = true;
  }
  return pasos;
}

export async function loadActivacion(){
  const [mc, cs, dest] = await Promise.all([
    supabase.functions.invoke('activacion-email', { body: { accion: 'estado' } }),
    supabase.rpc('contactos_unificados', { p_cliente: state.clienteId, p_desde: null, p_hasta: null, p_limite: 20000 }),
    supabase.rpc('destacadas_de_cliente', { p_cliente: state.clienteId }),
  ]);
  let estado = mc.data || null;
  if (mc.error) {
    let msg = mc.error.message;
    try { const j = await mc.error.context.json(); if (j && j.error) msg = j.error; } catch { /* sin detalle */ }
    estado = { conectado: false, error: /not found|404|Failed to send/i.test(msg) ? 'La función activacion-email todavía no está desplegada en Supabase.' : msg };
  }
  return { mc: estado, personas: resumenPersonas(cs.error ? [] : cs.data), destacadas: destacadasDeLaSemana(dest.error || !dest.data ? null : dest.data.vigentes), sinContactos: !!cs.error };
}

export function renderActivacion(d){
  const pasos = pasosActivacion(d);
  const sig = pasos.find(p => p.estado === 'siguiente');
  const marca = { ok: '✓', siguiente: '→', pendiente: '·', futuro: '…' };
  const clase = { ok: 'pill-ok', siguiente: 'pill-warn', pendiente: '', futuro: '' };
  const barrios = d.personas.porBarrio.slice(0, 8).map(([b, n]) => `<span class="pill">${esc(b)} · ${fmtInt(n)}</span>`).join(' ');
  return `<div class="card"><h3>Próximo paso</h3>
    ${sig ? `<div style="font-size:15px; font-weight:700; margin-bottom:6px">${esc(sig.titulo)}</div><div class="sub">${esc(sig.detalle)}</div><div class="sub"><b>Qué hacer:</b> ${esc(sig.accion)}</div>`
      : '<div class="sub">No hay pasos para hacer hoy: lo que sigue (consentimiento y borrador) llega en las próximas etapas.</div>'}
    <button type="button" class="btn btn-azul" id="actRefresh">Volver a consultar</button></div>
  <div class="card"><h3>Recorrido de una campaña de email</h3><div class="sub">El CRM prepara la campaña y la deja como borrador en Mailchimp. La prueba y el envío los hacés vos desde Mailchimp.</div>
    ${pasos.map((p, i) => `<div class="act-paso" style="display:flex; gap:10px; padding:8px 0; border-top:1px solid var(--border)">
      <span class="pill ${clase[p.estado]}" style="min-width:104px; justify-content:center">${marca[p.estado]} ${esc(ESTADO_PASO[p.estado])}</span>
      <div style="flex:1"><b>${i + 1}. ${esc(p.titulo)}</b><div class="sub" style="margin:2px 0 0">${esc(p.detalle)}</div></div></div>`).join('')}</div>
  <div class="card"><h3>Quiénes podrían recibir</h3><div class="sub">Personas del CRM con email, por barrio donde viven. Todavía no se envía nadie: falta el consentimiento.</div>
    ${d.sinContactos ? '<div class="sub" style="color:var(--warn)">No se pudieron leer las personas del CRM.</div>' : barrios || '<div class="sub">Sin datos.</div>'}</div>${tarjetaPrueba(d)}`;
}

// Prueba con contactos de prueba: escribe en Mailchimp solo con los emails indicados y nunca envía la campaña.
function tarjetaPrueba(d){
  const mc = d.mc;
  if (!mc || !mc.conectado || !(mc.audiencias || []).length) return '';
  const aud = mc.audiencias;
  const falta = aud.some(a => a.tieneBarrio !== true);
  return `<div class="card" id="actPrueba"><h3>Prueba con contactos de prueba</h3>
    <div class="sub">Escribe en Mailchimp solo con los emails que indiques (máximo ${MAX_PRUEBA}). No toca a ninguna persona del CRM y nunca envía la campaña: el envío lo hacés vos desde Mailchimp.</div>
    <div style="display:grid; gap:8px; max-width:560px; margin-top:8px">
      <label class="sub">Audiencia<br><select id="actAud">${aud.map(a => `<option value="${esc(a.id)}">${esc(a.nombre)} (${fmtInt(a.contactos)} contactos)</option>`).join('')}</select></label>
      <label class="sub">Emails de prueba (separados por coma o salto de línea)<br><textarea id="actEmails" rows="2" style="width:100%" placeholder="tu.nombre@empresa.com"></textarea></label>
      <div style="display:flex; gap:8px; flex-wrap:wrap">${falta ? '<button type="button" class="btn" id="actCampoBarrio">Crear campo BARRIO</button>' : ''}<button type="button" class="btn" id="actSubirPrueba">Subir contactos de prueba</button></div>
      <label class="sub">Asunto<br><input id="actAsunto" type="text" maxlength="150" style="width:100%" value="Prueba del CRM"></label>
      <label class="sub">Título<br><input id="actTitulo" type="text" maxlength="150" style="width:100%" value="Prueba del CRM"></label>
      <label class="sub">Texto (separá los párrafos con una línea en blanco)<br><textarea id="actTexto" rows="4" style="width:100%">Este es un borrador de prueba creado desde el CRM.</textarea></label>
      <div><button type="button" class="btn btn-azul" id="actBorrador">Crear borrador de prueba</button></div>
      <div class="sub" id="actResultado" role="status"></div>
    </div></div>`;
}

export function wireActivacion(recargar){
  const b = document.getElementById('actRefresh');
  if (b) b.onclick = () => recargar();
  if (!document.getElementById('actPrueba')) return;
  const el = (id) => document.getElementById(id);
  const mostrar = (html, mal) => { const r = el('actResultado'); r.style.color = mal ? 'var(--warn)' : ''; r.innerHTML = html; };
  const invocar = async (body) => {
    const r = await supabase.functions.invoke('activacion-email', { body });
    if (r.error) {
      let msg = r.error.message;
      try { const j = await r.error.context.json(); if (j && j.error) msg = j.error; } catch { /* sin detalle */ }
      return { error: msg };
    }
    return { data: r.data };
  };
  // Cada acción pide confirmar (escribe en Mailchimp) y bloquea el botón mientras trabaja.
  const accion = (id, pideEmails, confirmar, ejecutar) => {
    const btn = el(id);
    if (!btn) return;
    btn.onclick = async () => {
      const lista = parsearEmails(el('actEmails').value);
      if (pideEmails && !emailsDePruebaValidos(lista)) { mostrar(`Escribí de 1 a ${MAX_PRUEBA} emails válidos.`, true); return; }
      if (!window.confirm(confirmar(lista))) return;
      btn.disabled = true; mostrar('Trabajando…');
      try { await ejecutar(lista); } finally { btn.disabled = false; }
    };
  };
  accion('actCampoBarrio', false, () => 'Esto crea el campo BARRIO en la audiencia de Mailchimp. ¿Seguimos?', async () => {
    const r = await invocar({ accion: 'campo_barrio', audiencia: el('actAud').value });
    if (r.error) return mostrar(esc(r.error), true);
    mostrar(r.data.yaExistia ? 'El campo BARRIO ya existía.' : 'Campo BARRIO creado.');
    recargar();
  });
  accion('actSubirPrueba', true, (l) => `Esto sube ${l.length} contacto(s) de prueba a la audiencia de Mailchimp (no toca a nadie más). ¿Seguimos?`, async (lista) => {
    const r = await invocar({ accion: 'subir', audiencia: el('actAud').value, cliente: state.clienteId, emails: lista });
    if (r.error) return mostrar(esc(r.error), true);
    mostrar(`Listo: ${fmtInt(r.data.nuevos)} nuevo(s), ${fmtInt(r.data.actualizados)} actualizado(s), ${fmtInt(r.data.errores)} con error. Quien ya se dio de baja sigue dado de baja.`);
  });
  accion('actBorrador', true, (l) => `Esto crea un BORRADOR de campaña en Mailchimp dirigido solo a ${l.length} email(s). No se envía. ¿Seguimos?`, async (lista) => {
    const r = await invocar({ accion: 'borrador', audiencia: el('actAud').value, emails: lista, asunto: el('actAsunto').value, titulo: el('actTitulo').value, texto: el('actTexto').value });
    if (r.error) return mostrar(esc(r.error), true);
    const d = r.data, enlace = enlaceDeMailchimp(d.enlace);
    const problemas = (d.problemas || []).map(p => `<li>${esc(p.detalle || p.tipo)}</li>`).join('');
    mostrar(`Borrador creado (no se envió). ${enlace ? `<a href="${esc(enlace)}" target="_blank" rel="noopener">Abrirlo en Mailchimp</a>.` : ''} Chequeo de Mailchimp: ${d.listo === true ? 'listo para enviar' : d.listo === false ? 'tiene pendientes' : 'sin resultado'}.${problemas ? `<ul>${problemas}</ul>` : ''}`);
  });
}
