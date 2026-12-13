// Activación (Email): lectura de Mailchimp (API Marketing v3) para decir en qué paso está el cliente. Solo lectura (GET): no escribe nada en Mailchimp.
// Sin Deno, se prueba con Node (tests/activacion-email-funcion.test.mjs). La clave (MAILCHIMP_API_KEY) nunca se devuelve ni se escribe en errores.

export const VARIABLE_CLAVE = "MAILCHIMP_API_KEY";
export const CAMPO_BARRIO = "BARRIO";

/** Servidor que va al final de la clave, por ejemplo "us21". Null si la clave no tiene ese formato. */
export function servidorDe(clave) {
  const m = /^[A-Za-z0-9]{16,}-([a-z]{2,4}\d{1,3})$/.exec(String(clave ?? "").trim());
  return m ? m[1] : null;
}
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const txt = (v) => (typeof v === "string" ? v : "");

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
