// Lectura para Pulso: la «Vista general» de Pulso es una copia de LECTURA de este CRM. Pulso llama acá con un token propio y de solo
// lectura; la función llama a las funciones de base con su clave de servicio. Contrato, seguridad y errores: ver logica.mjs y
// docs/reference/contrato-json-pulso-lectura.md.
//
// Variable propia (secreto de la función, nunca se devuelve): PULSO_LECTURA_TOKEN. Sin ella la función queda CERRADA (503).
// Pulso guarda el mismo valor como CRM_PULSO_TOKEN. Lo carga una persona; no se pega en chats ni en PRs.
//
// Deploy: supabase functions deploy pulso-lectura --use-api --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { atender, crearLimitador } from "./logica.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TOKEN = (Deno.env.get("PULSO_LECTURA_TOKEN") ?? "").trim();

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const db = admin.schema("crm_comunidades_v2");
const limitador = crearLimitador();

const leer = async (q: PromiseLike<{ data: any; error: any }>) => {
  const { data, error } = await q;
  if (error) throw new Error("db");
  return data ?? [];
};

const deps = {
  token: TOKEN,
  limitador,
  ahora: () => new Date(),
  semaforo: () => leer(db.rpc("semaforo_clientes")),
  buscarCliente: async (slug: string) => (await leer(db.from("cliente").select("id").eq("slug", slug).eq("activo", true).limit(1)))[0] ?? null,
  consultar: (recurso: string, a: { cliente: string; desde: string; hasta: string; comunidad: string | null }) => {
    if (recurso === "video") return leer(db.rpc("video_por_anuncio", { p_cliente: a.cliente, p_desde: a.desde, p_hasta: a.hasta, p_comunidad: a.comunidad }));
    if (recurso === "embudo") return leer(db.rpc("embudo_cliente", { p_cliente: a.cliente, p_desde: a.desde, p_hasta: a.hasta }));
    return leer(db.rpc("eventos_landing_cliente", { p_cliente: a.cliente, p_desde: a.desde, p_hasta: a.hasta }));
  },
  ultimoDiaMeta: async (clienteId: string) =>
    (await leer(db.from("meta_ads_anuncio_metrica").select("fecha").eq("cliente_id", clienteId).order("fecha", { ascending: false }).limit(1)))[0]?.fecha ?? null,
};

Deno.serve(async (req) => {
  const r = await atender(req, deps);
  // Sin CORS a propósito: la llama el servidor de Pulso, no un navegador.
  return new Response(JSON.stringify(r.cuerpo), { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
