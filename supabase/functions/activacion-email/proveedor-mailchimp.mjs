// PROVEEDOR DE EMAIL: Mailchimp. Es el único archivo que conoce la API de Mailchimp; el resto de Activación (Email) habla con el contrato de logica.mjs.
// Activación (Email): Mailchimp (API Marketing v3). `leerEstado` solo lee (GET). `crearCampoBarrio` y `subirAudiencia` ESCRIBEN en Mailchimp:
// el campo BARRIO de una audiencia y las personas que aceptaron recibir emails (nunca da de alta de nuevo a quien se dio de baja). No envía campañas.
// Sin Deno, se prueba con Node (tests/activacion-email-funcion.test.mjs). La clave (MAILCHIMP_API_KEY) nunca se devuelve ni se escribe en errores.

export const VARIABLE_CLAVE = "MAILCHIMP_API_KEY";
export const CAMPO_BARRIO = "BARRIO";

/** Servidor que va al final de la clave, por ejemplo "us21". Null si la clave no tiene ese formato. */
export function servidorDe(clave) {
  const m = /^[A-Za-z0-9]{16,}-([a-z]{2,4}\d{1,3})$/.exec(String(clave ?? "").trim());
  return m ? m[1] : null;
}
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const txt = (v) => (typeof v === "string" ? v : "");

export function mensajeDeError(status, cuerpo) {
  const c = cuerpo && typeof cuerpo === "object" ? cuerpo : {};
  if (status === 401 || c.title === "API Key Invalid") return "Mailchimp no aceptó la clave. Revisá que esté completa (con el final -us21 o similar) y que no esté desactivada.";
  if (status === 403) return "Mailchimp rechazó el acceso (cuenta suspendida o clave sin permiso).";
  if (status === 429) return "Mailchimp pidió esperar (demasiados pedidos). Probá de nuevo en un minuto.";
  if (status >= 500) return `Mailchimp tuvo un problema de su lado (error ${status}). Probá de nuevo más tarde.`;
  const det = txt(c.detail) || txt(c.title);
  return `Mailchimp respondió con error ${status}${det ? `: ${det.slice(0, 160)}` : ""}.`;
}

/** Estado de la cuenta: audiencias (con si tienen el campo BARRIO) y las últimas campañas (borradores incluidos). */
export async function leerEstado(clave, fetchFn = fetch) {
  const k = String(clave ?? "").trim();
  if (!k) return { conectado: false, falta: VARIABLE_CLAVE, error: `Falta cargar la clave de Mailchimp (secreto ${VARIABLE_CLAVE} en Supabase).` };
  const dc = servidorDe(k);
  if (!dc) return { conectado: false, error: "La clave no tiene el formato de Mailchimp: tiene que terminar en un guion y el servidor, por ejemplo «…-us21»." };
  const base = `https://${dc}.api.mailchimp.com/3.0`;
  const headers = { Authorization: "Basic " + btoa("crm:" + k), Accept: "application/json" };
  const get = async (ruta) => {
    try {
      const r = await fetchFn(base + ruta, { headers, signal: AbortSignal.timeout(8000) });
      const d = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, d: d && typeof d === "object" ? d : {} } : { ok: false, error: mensajeDeError(r.status, d) };
    } catch (e) {
      return { ok: false, error: e?.name === "TimeoutError" ? "Mailchimp tardó demasiado en responder." : "No se pudo llegar a Mailchimp." };
    }
  };
  const raiz = await get("/?fields=account_name");
  if (!raiz.ok) return { conectado: false, error: raiz.error };
  const [listas, camps] = await Promise.all([
    get("/lists?count=20&fields=lists.id,lists.name,lists.stats.member_count"),
    get("/campaigns?count=5&sort_field=create_time&sort_dir=DESC&fields=campaigns.id,campaigns.status,campaigns.create_time,campaigns.send_time,campaigns.settings.title"),
  ]);
  if (!listas.ok) return { conectado: false, error: listas.error };
  if (!camps.ok) return { conectado: false, error: camps.error };
  const audiencias = await Promise.all((Array.isArray(listas.d.lists) ? listas.d.lists : []).map(async (x) => {
    const campos = await get(`/lists/${encodeURIComponent(txt(x.id))}/merge-fields?count=50&fields=merge_fields.tag`);
    const tags = campos.ok && Array.isArray(campos.d.merge_fields) ? campos.d.merge_fields.map((m) => txt(m.tag)) : null;
    return { id: txt(x.id), nombre: txt(x.name) || "Sin nombre", contactos: num(x.stats?.member_count) ?? 0, tieneBarrio: tags ? tags.includes(CAMPO_BARRIO) : null };
  }));
  const campanas = (Array.isArray(camps.d.campaigns) ? camps.d.campaigns : []).map((c) => ({
    id: txt(c.id), titulo: txt(c.settings?.title) || "Sin título", estado: txt(c.status), creada: txt(c.create_time) || null, enviada: txt(c.send_time) || null,
  }));
  return { conectado: true, cuenta: txt(raiz.d.account_name) || "Cuenta sin nombre", servidor: dc, audiencias, campanas };
}

// ---------- Escritura (la pide una persona, con confirmación en la pantalla) ----------
export const IDENT = /^[A-Za-z0-9]{4,20}$/;
export function conexion(clave, fetchFn) {
  const k = String(clave ?? "").trim();
  if (!k) return { error: `Falta cargar la clave de Mailchimp (secreto ${VARIABLE_CLAVE} en Supabase).` };
  const dc = servidorDe(k);
  if (!dc) return { error: "La clave no tiene el formato de Mailchimp: tiene que terminar en un guion y el servidor, por ejemplo «…-us21»." };
  const base = `https://${dc}.api.mailchimp.com/3.0`;
  const headers = { Authorization: "Basic " + btoa("crm:" + k), Accept: "application/json", "Content-Type": "application/json" };
  const pedir = async (metodo, ruta, cuerpo) => {
    try {
      const r = await fetchFn(base + ruta, { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), signal: AbortSignal.timeout(30000) });
      const d = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, d: d && typeof d === "object" ? d : {} } : { ok: false, status: r.status, d, error: mensajeDeError(r.status, d) };
    } catch (e) {
      return { ok: false, error: e?.name === "TimeoutError" ? "Mailchimp tardó demasiado en responder." : "No se pudo llegar a Mailchimp." };
    }
  };
  return { pedir };
}

/** Crea el campo BARRIO (texto) en la audiencia. Si ya existe, no hace nada. */
export async function crearCampoBarrio({ clave, audiencia, fetchFn = fetch }) {
  if (!IDENT.test(String(audiencia ?? ""))) return { ok: false, error: "La audiencia no es válida." };
  const c = conexion(clave, fetchFn);
  if (c.error) return { ok: false, error: c.error };
  const ruta = `/lists/${audiencia}/merge-fields`;
  const ya = await c.pedir("GET", `${ruta}?count=50&fields=merge_fields.tag`);
  if (!ya.ok) return { ok: false, error: ya.error };
  if ((ya.d.merge_fields ?? []).some((m) => m.tag === CAMPO_BARRIO)) return { ok: true, yaExistia: true };
  const r = await c.pedir("POST", ruta, { tag: CAMPO_BARRIO, name: "Barrio", type: "text", required: false, public: false });
  return r.ok ? { ok: true, yaExistia: false } : { ok: false, error: r.error };
}

export const slug = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const TANDA = 500;

/**
 * Sube a la audiencia las personas que aceptaron (`destinatarios`: email, nombre, barrio). Reglas: solo se da de alta a quien es nuevo
 * (status_if_new = subscribed); quien ya está —incluso si se dio de baja— conserva su estado, así nunca se re-suscribe a nadie.
 * Etiquetas: cliente:<slug> y barrio:<barrio>. Devuelve solo cantidades (nunca emails).
 */
export async function subirAudiencia({ clave, audiencia, destinatarios, clienteSlug, fetchFn = fetch }) {
  if (!IDENT.test(String(audiencia ?? ""))) return { ok: false, error: "La audiencia no es válida." };
  const lista = (destinatarios ?? []).filter((d) => d && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(d.email ?? "")));
  if (!lista.length) return { ok: false, error: "No hay personas con consentimiento para subir." };
  const c = conexion(clave, fetchFn);
  if (c.error) return { ok: false, error: c.error };
  const campos = await c.pedir("GET", `/lists/${audiencia}/merge-fields?count=50&fields=merge_fields.tag`);
  if (!campos.ok) return { ok: false, error: campos.error };
  if (!(campos.d.merge_fields ?? []).some((m) => m.tag === CAMPO_BARRIO)) return { ok: false, error: "A la audiencia le falta el campo BARRIO. Creálo primero (paso 3)." };
  const total = { nuevos: 0, actualizados: 0, errores: 0, enviados: lista.length };
  for (let i = 0; i < lista.length; i += TANDA) {
    const members = lista.slice(i, i + TANDA).map((d) => {
      const nombre = String(d.nombre ?? "").trim();
      const [nom, ...ape] = nombre.split(/\s+/);
      const barrio = String(d.barrio ?? "").trim();
      return {
        email_address: String(d.email).trim().toLowerCase(), status_if_new: "subscribed",
        merge_fields: { ...(nom ? { FNAME: nom } : {}), ...(ape.length ? { LNAME: ape.join(" ") } : {}), [CAMPO_BARRIO]: barrio },
        tags: [clienteSlug ? `cliente:${slug(clienteSlug)}` : null, barrio ? `barrio:${slug(barrio)}` : null].filter(Boolean),
      };
    });
    const r = await c.pedir("POST", `/lists/${audiencia}`, { members, update_existing: true });
    if (!r.ok) return { ok: false, error: r.error, ...total };
    total.nuevos += Number(r.d.total_created ?? 0);
    total.actualizados += Number(r.d.total_updated ?? 0);
    total.errores += Number(r.d.error_count ?? 0);
  }
  return { ok: true, ...total };
}

// ---------- Borrador de campaña (etapa 3). NUNCA envía la campaña: no existe ninguna llamada a /actions/send ni a /actions/schedule en este archivo. ----------
// Lo único que se manda es un email de PRUEBA (/actions/test) a los emails indicados (máx. 5), para ver cómo llega.
const escHtml = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Contenido HTML sencillo para el borrador. Lleva el enlace de baja y la dirección de la audiencia, que Mailchimp exige para poder enviar. */
export function htmlDeBorrador({ titulo, texto }) {
  const parrafos = String(texto ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map((p) => `<p style="margin:0 0 14px">${escHtml(p).replace(/\n/g, "<br>")}</p>`).join("");
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#222"><div style="max-width:560px;margin:0 auto;background:#fff;padding:28px;border-radius:8px"><h1 style="font-size:22px;margin:0 0 16px">${escHtml(titulo)}</h1>${parrafos}</div><div style="max-width:560px;margin:14px auto 0;font-size:12px;color:#777;text-align:center">*|LIST:ADDRESS|*<br><a href="*|UNSUB|*">Cancelar suscripción</a></div></body></html>`;
}

/**
 * Crea un BORRADOR de campaña dirigido SOLO a los `emails` indicados (segmento estático nuevo), con el remitente por defecto de la audiencia,
 * le pone contenido y corre el chequeo de «listo para enviar». Devuelve el id, el enlace para abrirlo en Mailchimp y los problemas del chequeo.
 * No envía ni programa nada.
 */
/** Valida el HTML armado en el panel (armador de emails): tamaño, sin scripts y con lo que Mailchimp exige para poder enviar. Devuelve el texto de error o null. */
export function problemaDeHtml(html) {
  if (typeof html !== "string" || !html.trim()) return "El email armado está vacío.";
  if (html.length > 200000) return "El email armado es demasiado grande (máximo 200 KB).";
  if (/<script|javascript:|\son[a-z]+\s*=/i.test(html)) return "El email armado no puede llevar scripts.";
  if (!html.includes("*|UNSUB|*") || !html.includes("*|LIST:ADDRESS|*")) return "Al email le faltan el enlace de baja y la dirección de la audiencia (los exige Mailchimp).";
  return null;
}

export async function crearBorrador({ clave, audiencia, emails, asunto, titulo, texto, html, fetchFn = fetch }) {
  if (!IDENT.test(String(audiencia ?? ""))) return { ok: false, error: "La audiencia no es válida." };
  const lista = [...new Set((emails ?? []).map((e) => String(e ?? "").trim().toLowerCase()))];
  if (!lista.length || lista.length > 5 || lista.some((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) return { ok: false, error: "El borrador de prueba necesita de 1 a 5 emails válidos." };
  const subject = String(asunto ?? "").trim().slice(0, 150), tit = (String(titulo ?? "").trim() || (html !== undefined ? String(asunto ?? "").trim() : "")).slice(0, 150);
  if (!subject || !tit) return { ok: false, error: "Faltan el asunto y el título." };
  if (html !== undefined) { const pr = problemaDeHtml(html); if (pr) return { ok: false, error: pr }; }
  const c = conexion(clave, fetchFn);
  if (c.error) return { ok: false, error: c.error };

  const aud = await c.pedir("GET", `/lists/${audiencia}?fields=campaign_defaults.from_name,campaign_defaults.from_email,campaign_defaults.language`);
  if (!aud.ok) return { ok: false, error: aud.error };
  const def = aud.d.campaign_defaults ?? {};
  if (!def.from_name || !def.from_email) return { ok: false, error: "La audiencia no tiene remitente por defecto en Mailchimp (nombre y email): cargalo en Audience › Settings › Audience name and defaults." };

  const seg = await c.pedir("POST", `/lists/${audiencia}/segments`, { name: `CRM prueba ${new Date().toISOString().slice(0, 16).replace("T", " ")}`, static_segment: lista });
  if (!seg.ok) return { ok: false, error: seg.error };
  const camp = await c.pedir("POST", "/campaigns", {
    type: "regular",
    recipients: { list_id: audiencia, segment_opts: { saved_segment_id: seg.d.id } },
    settings: { subject_line: subject, title: tit, from_name: def.from_name, reply_to: def.from_email },
  });
  if (!camp.ok) return { ok: false, error: camp.error };
  const cont = await c.pedir("PUT", `/campaigns/${camp.d.id}/content`, { html: html !== undefined ? html : htmlDeBorrador({ titulo: tit, texto }) });
  if (!cont.ok) return { ok: false, error: cont.error, campana: camp.d.id };
  const chk = await c.pedir("GET", `/campaigns/${camp.d.id}/send-checklist`);
  const items = chk.ok && Array.isArray(chk.d.items) ? chk.d.items.filter((i) => i.type !== "success").map((i) => ({ tipo: txt(i.type), detalle: txt(i.details).slice(0, 200) })) : null;
  const dc = servidorDe(clave);
  return { ok: true, campana: camp.d.id, enlace: camp.d.web_id ? `https://${dc}.admin.mailchimp.com/campaigns/edit?id=${camp.d.web_id}` : null, destinatarios: lista.length, listo: chk.ok ? chk.d.is_ready === true : null, problemas: items, estado: txt(camp.d.status) || "save" };
}

/**
 * Manda un email de PRUEBA de un borrador a los `emails` indicados (máx. 5), para ver cómo llega. No es el envío de la campaña:
 * no llega a la audiencia y no se programa nada.
 */
export async function enviarPrueba({ clave, campana, emails, fetchFn = fetch }) {
  if (!IDENT.test(String(campana ?? ""))) return { ok: false, error: "La campaña no es válida." };
  const lista = [...new Set((emails ?? []).map((e) => String(e ?? "").trim().toLowerCase()))];
  if (!lista.length || lista.length > 5 || lista.some((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) return { ok: false, error: "La prueba necesita de 1 a 5 emails válidos." };
  const c = conexion(clave, fetchFn);
  if (c.error) return { ok: false, error: c.error };
  const r = await c.pedir("POST", `/campaigns/${campana}/actions/test`, { test_emails: lista, send_type: "html" });
  if (!r.ok) return { ok: false, error: r.error };
  return { ok: true, enviados: lista.length };
}
