// Activación (Email): estado de la conexión con Mailchimp para el CRM (Crecimiento › Activación (Email)).
// Lee el estado, crea el campo BARRIO y sube a la audiencia a quienes aceptaron recibir emails. La campaña como BORRADOR llega en la etapa 3. Nunca envía.
//
// POST { "accion": "estado" } → { conectado, cuenta, servidor, audiencias: [{ id, nombre, contactos, tieneBarrio }], campanas: [...] }
//                               o { conectado: false, falta?, error }
// POST { "accion": "campo_barrio", "audiencia": "<id>" } → { ok, yaExistia }                       (ESCRIBE en Mailchimp: crea el campo BARRIO)
// Modo prueba: sumar "emails": [hasta 5] sube SOLO a esos emails (no lee a nadie del CRM).
// POST { "accion": "subir", "audiencia": "<id>", "cliente": "<uuid>" } → { ok, enviados, nuevos, actualizados, errores }
//   (ESCRIBE en Mailchimp: sube a quienes aceptaron, según crm_comunidades_v2.activacion_destinatarios; el servidor arma la lista, no el navegador)
//
// Secreto: MAILCHIMP_API_KEY (formato «xxxxxxxx-us21»); lo carga una persona en Supabase, nunca por chat. No se devuelve ni se registra.
// Seguridad: exige la sesión de un usuario Marketing (_shared/acceso.mjs) o la clave de servicio.
//
// Deploy: supabase functions deploy activacion-email --use-api --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { exigirMarketing } from "../_shared/acceso.mjs";
import { destinatariosDePrueba, proveedorDe } from "./logica.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ACCESO = { supabaseUrl: SUPABASE_URL, anonKey: Deno.env.get("SUPABASE_ANON_KEY")!, serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, aceptarServicio: true };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  // Proveedor de email: por omisión Mailchimp. Para cambiarlo, secreto EMAIL_PROVEEDOR (ver logica.mjs) sin tocar el resto.
  const P = proveedorDe(Deno.env.get("EMAIL_PROVEEDOR"));
  if (!P) return json({ error: "El proveedor de email configurado (EMAIL_PROVEEDOR) no existe." }, 500);
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no soportado, usar POST" }, 405);
  const acceso = await exigirMarketing(req, ACCESO);
  if (!acceso.ok) return json({ error: acceso.error }, acceso.status);
  let c: { accion?: string; audiencia?: string; cliente?: string; emails?: string[]; asunto?: string; titulo?: string; texto?: string };
  try { c = await req.json(); } catch { return json({ error: "El cuerpo tiene que ser un JSON" }, 400); }
  if (c.accion === "estado") return json(await P.leerEstado(Deno.env.get(P.VARIABLE_CLAVE)));
  if (c.accion === "campo_barrio") {
    const r = await P.crearCampoBarrio({ clave: Deno.env.get(P.VARIABLE_CLAVE), audiencia: c.audiencia });
    return r.ok ? json(r) : json({ error: r.error }, 422);
  }
  if (c.accion === "borrador") {
    // Borrador de prueba: solo a los emails indicados (máx. 5). Nunca envía.
    const r = await P.crearBorrador({ clave: Deno.env.get(P.VARIABLE_CLAVE), audiencia: c.audiencia, emails: c.emails, asunto: c.asunto, titulo: c.titulo, texto: c.texto, html: c.html });
    return r.ok ? json(r) : json({ error: r.error }, 422);
  }
  if (c.accion === "enviar_prueba") {
    // Un email de PRUEBA del borrador a los emails indicados (máx. 5). No es el envío de la campaña.
    const r = await P.enviarPrueba({ clave: Deno.env.get(P.VARIABLE_CLAVE), campana: c.campana, emails: c.emails });
    return r.ok ? json(r) : json({ error: r.error }, 422);
  }
  if (c.accion === "subir") {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(c.cliente ?? ""))) return json({ error: "Falta el cliente." }, 400);
    // MODO PRUEBA: con "emails" se sube SOLO a esas personas (máx. 5), sin leer a nadie del CRM.
    if (c.emails !== undefined) {
      const p = destinatariosDePrueba(c.emails);
      if (!p.ok) return json({ error: p.error }, 400);
      const slugCli = (await createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } }).schema("crm_comunidades_v2").from("cliente").select("slug").eq("id", c.cliente).maybeSingle()).data?.slug;
      const r = await P.subirAudiencia({ clave: Deno.env.get(P.VARIABLE_CLAVE), audiencia: c.audiencia, destinatarios: p.destinatarios, clienteSlug: slugCli });
      return r.ok ? json({ ...r, prueba: true }) : json({ error: r.error }, 422);
    }
    const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await admin.schema("crm_comunidades_v2").rpc("activacion_destinatarios", { p_cliente: c.cliente });
    if (error) return json({ error: "No se pudo leer quiénes aceptaron recibir emails (¿falta aplicar db/074?)." }, 500);
    const { data: cli } = await admin.schema("crm_comunidades_v2").from("cliente").select("slug").eq("id", c.cliente).maybeSingle();
    const r = await P.subirAudiencia({ clave: Deno.env.get(P.VARIABLE_CLAVE), audiencia: c.audiencia, destinatarios: data ?? [], clienteSlug: cli?.slug });
    return r.ok ? json(r) : json({ error: r.error }, 422);
  }
  return json({ error: "Acción no válida (estado, campo_barrio, subir, borrador o enviar_prueba)." }, 400);
});
