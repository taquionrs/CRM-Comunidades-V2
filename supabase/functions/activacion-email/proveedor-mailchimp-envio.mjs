// Activación (Email), etapa 2: ENVÍO REAL a la audiencia de un cliente (Mailchimp). Este es el ÚNICO archivo del proyecto donde existe una llamada para
// enviar una campaña (`actions/send`); nunca se programa (no hay `schedule`). Quien lo llama (index.ts) es el responsable de las condiciones:
// interruptor del cliente encendido, usuario Marketing con sesión, prueba previa registrada, cantidad confirmada y campaña intacta.
// Un test (tests/activacion-email-funcion.test.mjs) vigila que esto no se desparrame a otros archivos.
import { IDENT, conexion, problemaDeHtml, servidorDe, slug, txt } from "./proveedor-mailchimp.mjs";

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** El segmento (etiqueta cliente:<slug>) de la audiencia con los contactos de ese cliente. */
export async function segmentoDeCliente({ clave, audiencia, clienteSlug, fetchFn = fetch }) {
  if (!IDENT.test(String(audiencia ?? ""))) return { ok: false, error: "La audiencia no es válida." };
  const etiqueta = `cliente:${slug(clienteSlug)}`;
  if (!slug(clienteSlug)) return { ok: false, error: "Falta el cliente." };
  const c = conexion(clave, fetchFn);
  if (c.error) return { ok: false, error: c.error };
  const r = await c.pedir("GET", `/lists/${audiencia}/segments?type=static&count=1000&fields=segments.id,segments.name,segments.member_count`);
  if (!r.ok) return { ok: false, error: r.error };
  const s = (Array.isArray(r.d.segments) ? r.d.segments : []).find((x) => txt(x.name) === etiqueta);
  if (!s) return { ok: false, error: `No hay contactos de este cliente en la audiencia (falta la etiqueta ${etiqueta}). Subí primero a las personas con consentimiento.` };
  return { ok: true, id: s.id, etiqueta, miembros: num(s.member_count) ?? 0 };
}

/**
 * Crea el BORRADOR de la campaña dirigida a todo el segmento del cliente (solo suscriptos: Mailchimp no manda a quien se dio de baja).
 * Devuelve cuántas personas la recibirían para confirmarlo en pantalla. No envía.
 */
export async function crearCampanaDeCliente({ clave, audiencia, clienteSlug, asunto, html, fetchFn = fetch }) {
  const subject = String(asunto ?? "").trim().slice(0, 150);
  if (!subject) return { ok: false, error: "Falta el asunto." };
  const pr = problemaDeHtml(html);
  if (pr) return { ok: false, error: pr };
  const seg = await segmentoDeCliente({ clave, audiencia, clienteSlug, fetchFn });
  if (!seg.ok) return seg;
  const c = conexion(clave, fetchFn);
  const aud = await c.pedir("GET", `/lists/${audiencia}?fields=campaign_defaults.from_name,campaign_defaults.from_email`);
  if (!aud.ok) return { ok: false, error: aud.error };
  const def = aud.d.campaign_defaults ?? {};
  if (!def.from_name || !def.from_email) return { ok: false, error: "La audiencia no tiene remitente por defecto en Mailchimp (nombre y email): cargalo en Audience › Settings › Audience name and defaults." };
  const camp = await c.pedir("POST", "/campaigns", {
    type: "regular",
    recipients: { list_id: audiencia, segment_opts: { saved_segment_id: seg.id } },
    settings: { subject_line: subject, title: `CRM ${seg.etiqueta} ${new Date().toISOString().slice(0, 16).replace("T", " ")}`.slice(0, 150), from_name: def.from_name, reply_to: def.from_email },
  });
  if (!camp.ok) return { ok: false, error: camp.error };
  const cont = await c.pedir("PUT", `/campaigns/${camp.d.id}/content`, { html });
  if (!cont.ok) return { ok: false, error: cont.error, campana: camp.d.id };
  const datos = await datosDeCampana({ clave, campana: camp.d.id, fetchFn });
  const chk = await c.pedir("GET", `/campaigns/${camp.d.id}/send-checklist`);
  const items = chk.ok && Array.isArray(chk.d.items) ? chk.d.items.filter((i) => i.type !== "success").map((i) => ({ tipo: txt(i.type), detalle: txt(i.details).slice(0, 200) })) : null;
  const dc = servidorDe(clave);
  return {
    ok: true, campana: camp.d.id, segmento: seg.etiqueta, destinatarios: datos.ok ? datos.destinatarios : null, listo: chk.ok ? chk.d.is_ready === true : null, problemas: items,
    enlace: camp.d.web_id ? `https://${dc}.admin.mailchimp.com/campaigns/edit?id=${camp.d.web_id}` : null,
  };
}

/** Lo que Mailchimp dice de una campaña: estado, a cuántas personas iría, a qué audiencia y segmento, asunto. */
export async function datosDeCampana({ clave, campana, fetchFn = fetch }) {
  if (!IDENT.test(String(campana ?? ""))) return { ok: false, error: "La campaña no es válida." };
  const c = conexion(clave, fetchFn);
  if (c.error) return { ok: false, error: c.error };
  const r = await c.pedir("GET", `/campaigns/${campana}?fields=id,status,settings.subject_line,recipients.list_id,recipients.segment_opts.saved_segment_id,recipients.recipient_count`);
  if (!r.ok) return { ok: false, error: r.error };
  return {
    ok: true, estado: txt(r.d.status), asunto: txt(r.d.settings?.subject_line), audiencia: txt(r.d.recipients?.list_id),
    segmentoId: r.d.recipients?.segment_opts?.saved_segment_id ?? null, destinatarios: num(r.d.recipients?.recipient_count),
  };
}

/** Manda la campaña YA. Sin programación. Mailchimp rechaza si no está lista o si se pasa del límite del plan. */
export async function enviarCampana({ clave, campana, fetchFn = fetch }) {
  if (!IDENT.test(String(campana ?? ""))) return { ok: false, error: "La campaña no es válida." };
  const c = conexion(clave, fetchFn);
  if (c.error) return { ok: false, error: c.error };
  const r = await c.pedir("POST", `/campaigns/${campana}/actions/send`);
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}
