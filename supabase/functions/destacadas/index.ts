// Destacadas de la semana: lee las publicaciones de Instagram y YouTube de un cliente y redacta el texto de cada banner con IA.
// No guarda nada: aprobar y publicar lo hace la base (crm_comunidades_v2.aprobar_destacadas, db/073) con la sesión de quien aprueba.
//
// POST { "accion": "leer", "cliente": "<uuid>", "semana": "AAAA-MM-DD" (un lunes) }
//   → { semana, landing, barrios, vigentes, metrica, candidatas: [...], avisos: [...] }   (Instagram + YouTube de esa semana, ordenadas por vistas)
// POST { "accion": "redactar", "cliente": "<uuid>", "texto": "...", "tipo": "reel" }
//   → { titulo, resumen, barrio, modelo }   (propuesta con IA; hay que revisarla)
//
// Secretos (de la función, nunca se devuelven): IG_ACCESS_TOKEN__<SLUG> y IG_USER_ID__<SLUG> (por página, SLUG = la página en mayúsculas con _),
// YOUTUBE_API_KEY, OPENROUTER_API_KEY (opcional OPENROUTER_MODEL). Sin alguno de ellos, esa parte avisa qué falta y el resto sigue.
// Seguridad: exige la sesión de un usuario Marketing (_shared/acceso.mjs) o la clave de servicio.
//
// Deploy: supabase functions deploy destacadas --use-api --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { exigirMarketing } from "../_shared/acceso.mjs";
import { candidatasDe, leerInstagram, leerYouTube, redactarConIA, semanaValida, MAX_TEXTO_IA } from "./logica.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ACCESO = { supabaseUrl: SUPABASE_URL, anonKey: Deno.env.get("SUPABASE_ANON_KEY")!, serviceKey: SERVICE_ROLE_KEY, aceptarServicio: true };
const ENV = Deno.env.toObject();

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no soportado, usar POST" }, 405);
  const acceso = await exigirMarketing(req, ACCESO);
  if (!acceso.ok) return json({ error: acceso.error }, acceso.status);

  let c: { accion?: string; cliente?: string; semana?: string; texto?: string; tipo?: string };
  try { c = await req.json(); } catch { return json({ error: "El cuerpo tiene que ser un JSON" }, 400); }
  if (!UUID.test(String(c.cliente ?? ""))) return json({ error: "Falta el cliente." }, 400);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: cfg, error } = await admin.schema("crm_comunidades_v2").rpc("destacadas_de_cliente", { p_cliente: c.cliente });
  if (error) return json({ error: "No se pudo leer la configuración de Destacadas." }, 500);
  if (!cfg) return json({ error: "Este cliente no usa Destacadas." }, 404);

  if (c.accion === "redactar") {
    const r = await redactarConIA({ texto: String(c.texto ?? "").slice(0, MAX_TEXTO_IA), tipo: String(c.tipo ?? "").slice(0, 20), barrios: cfg.barrios, comunidad: cfg.landing }, { env: ENV });
    return r.ok ? json({ titulo: r.titulo, resumen: r.resumen, barrio: r.barrio, modelo: r.modelo }) : json({ error: r.error }, 422);
  }
  if (c.accion === "leer") {
    const semana = String(c.semana ?? "");
    if (!semanaValida(semana)) return json({ error: "La semana tiene que ser un lunes (AAAA-MM-DD)." }, 400);
    const [ig, yt] = await Promise.all([
      leerInstagram({ slug: cfg.landing, lunes: semana, env: ENV }),
      cfg.youtube_canal ? leerYouTube({ canal: cfg.youtube_canal, lunes: semana, env: ENV }) : Promise.resolve(null),
    ]);
    const avisos: string[] = [];
    const todas = [];
    for (const [nombre, r] of [["Instagram", ig], ["YouTube", yt]] as const) {
      if (!r) continue;
      if (r.ok) { todas.push(...r.publicaciones); avisos.push(...r.avisos); } else avisos.push(`${nombre}: ${r.error}`);
    }
    if (!ig.ok && (!yt || !yt.ok)) return json({ error: avisos.join(" ") || "No se pudo leer ninguna red." }, 502);
    const { candidatas, metrica } = candidatasDe(todas, cfg.barrios);
    return json({ semana, landing: cfg.landing, barrios: cfg.barrios, vigentes: cfg.vigentes, metrica, candidatas, avisos,
                  redes: { instagram: ig.ok, youtube: yt ? yt.ok : null } });
  }
  return json({ error: "Acción no válida (leer o redactar)." }, 400);
});
