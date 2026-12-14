import type { Config } from "./config.js";

export type Fetch = typeof fetch;
export type Ctx = { config: Config; fetch: Fetch };

export class ErrorServicio extends Error {}

function exigirSupabase(c: Config) {
  if (!c.supabaseUrl || !c.supabaseKey) throw new ErrorServicio("Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el .env del servidor.");
  return { url: c.supabaseUrl, key: c.supabaseKey };
}

async function leer(res: Response) {
  const texto = await res.text();
  if (!res.ok) throw new ErrorServicio(`Supabase ${res.status}: ${texto.slice(0, 300).replace(/eyJ[\w.-]+/g, "[clave]")}`);
  return texto ? JSON.parse(texto) : null;
}

/** Llama a una función de la base (rpc). `schema` es el esquema donde vive la función. */
export async function rpc(ctx: Ctx, schema: string, fn: string, args: Record<string, unknown> = {}) {
  const { url, key } = exigirSupabase(ctx.config);
  const res = await ctx.fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Content-Profile": schema, "Accept-Profile": schema },
    body: JSON.stringify(args),
  });
  return leer(res);
}

/** Lectura simple de una tabla (solo GET). */
export async function seleccionar(ctx: Ctx, schema: string, tabla: string, query: string) {
  const { url, key } = exigirSupabase(ctx.config);
  const res = await ctx.fetch(`${url}/rest/v1/${tabla}?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Accept-Profile": schema },
  });
  return leer(res);
}
