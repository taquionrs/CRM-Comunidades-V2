// Activación (Email): estado de la conexión con Mailchimp para el CRM (Crecimiento › Activación (Email)).
// Etapa 1: solo LEE (GET). Más adelante: preparar la audiencia y crear la campaña como BORRADOR (nunca envía).
//
// POST { "accion": "estado" } → { conectado, cuenta, servidor, audiencias: [{ id, nombre, contactos, tieneBarrio }], campanas: [...] }
//                               o { conectado: false, falta?, error }
//
// Secreto: MAILCHIMP_API_KEY (formato «xxxxxxxx-us21»); lo carga una persona en Supabase, nunca por chat. No se devuelve ni se registra.
// Seguridad: exige la sesión de un usuario Marketing (_shared/acceso.mjs) o la clave de servicio.
//
// Deploy: supabase functions deploy activacion-email --use-api --no-verify-jwt

import { exigirMarketing } from "../_shared/acceso.mjs";
import { leerEstado, VARIABLE_CLAVE } from "./logica.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ACCESO = { supabaseUrl: SUPABASE_URL, anonKey: Deno.env.get("SUPABASE_ANON_KEY")!, serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, aceptarServicio: true };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no soportado, usar POST" }, 405);
  const acceso = await exigirMarketing(req, ACCESO);
  if (!acceso.ok) return json({ error: acceso.error }, acceso.status);
  let c: { accion?: string };
  try { c = await req.json(); } catch { return json({ error: "El cuerpo tiene que ser un JSON" }, 400); }
  if (c.accion === "estado") return json(await leerEstado(Deno.env.get(VARIABLE_CLAVE)));
  return json({ error: "Acción no válida (estado)." }, 400);
});
