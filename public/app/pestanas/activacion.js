// Pestaña Activación (Email): el recorrido para mandar una campaña de email por Mailchimp, con el próximo paso ideal.
// Etapa 1: dice en qué paso se está (conexión, audiencia, campo barrio, personas con email, destacadas listas) y qué sigue. Solo lee: no envía nada.
// Funciones puras arriba (tests/panel-activacion.test.mjs); pantalla abajo.
import { esc, fmtInt } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { semanaActual } from './destacadas.js';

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
      detalle: 'El CRM armará la campaña como borrador (nunca la envía).', accion: 'Etapa 3.' },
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
    ${d.sinContactos ? '<div class="sub" style="color:var(--warn)">No se pudieron leer las personas del CRM.</div>' : barrios || '<div class="sub">Sin datos.</div>'}</div>`;
}

export function wireActivacion(recargar){
  const b = document.getElementById('actRefresh');
  if (b) b.onclick = () => recargar();
}
