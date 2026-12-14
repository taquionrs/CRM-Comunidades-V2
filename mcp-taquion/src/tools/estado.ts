import { rpc, ErrorServicio } from "../http.js";
import type { Tool } from "../tool.js";

const tiempo = async <T>(f: () => Promise<T>) => { const t = Date.now(); try { await f(); return { ok: true, ms: Date.now() - t }; } catch (e) { return { ok: false, ms: Date.now() - t, error: e instanceof Error ? e.message : String(e) }; } };

export const estado: Tool = {
  name: "taquion_estado",
  description: "Dice qué claves del servidor están cargadas (sí/no, nunca su valor) y si Supabase y Windsor contestan. Usala primero si algo falla.",
  shape: {},
  async run(_a, ctx) {
    const c = ctx.config;
    const claves = { SUPABASE_URL: !!c.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: !!c.supabaseKey, WINDSOR_API_KEY: !!c.windsorKey };
    const servicios: Record<string, unknown> = {};
    servicios.supabase = claves.SUPABASE_URL && claves.SUPABASE_SERVICE_ROLE_KEY
      ? await tiempo(async () => { await rpc(ctx, "landings", "landings_admin", { p_op: "utm_list", p_args: { limit: 1 } }); })
      : { ok: false, error: "faltan claves" };
    servicios.windsor = c.windsorKey
      ? await tiempo(async () => {
          const r = await ctx.fetch(`https://onboard.windsor.ai/api/common/ds-accounts?datasource=facebook&api_key=${encodeURIComponent(c.windsorKey!)}`);
          if (!r.ok) throw new ErrorServicio(`Windsor ${r.status}`);
        })
      : { ok: false, error: "falta la clave" };
    return { version: "0.1.0", modo: "solo lectura (fase 1)", claves_cargadas: claves, servicios };
  },
};
