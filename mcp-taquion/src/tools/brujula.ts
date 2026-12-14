import { z } from "zod";
import { rpc } from "../http.js";
import type { Tool } from "../tool.js";

const admin = (ctx: any, op: string, args: Record<string, unknown> = {}) => rpc(ctx, "public", "landings_admin", { p_op: op, p_args: args });

/** Las páginas publicadas (mismo catálogo que Brújula, admin/lib/catalog.ts). */
export const PAGINAS: Record<string, string> = {
  "la-escapada": "https://landing-la-escapada.netlify.app",
  "cortado-en-jarrito": "https://landing-cortado-en-jarrito.netlify.app",
  "cortado-home": "https://home-cortado-en-jarrito.netlify.app",
  "el-enjambre": "https://landing-el-enjambre.netlify.app",
  "la-comunidad": "https://landing-la-comunidad.netlify.app",
};

export const respuestasFormularios: Tool = {
  name: "brujula_respuestas_formularios",
  description: "Respuestas de formularios guardadas por Brújula (llegadas desde las landings). Filtra por página (slug), formulario y fecha. Sirve para verificar que las respuestas lleguen. Más nuevas primero.",
  shape: {
    landing: z.string().optional().describe("Slug de la página, p. ej. el-enjambre"),
    form_id: z.string().optional(),
    desde: z.string().optional().describe("Fecha ISO, p. ej. 2026-12-14"),
    limite: z.number().int().min(1).max(200).optional().describe("Máximo de filas (por defecto 30)"),
  },
  personal: true,
  async run(a, ctx) {
    const filas: any[] = (await admin(ctx, "forms_list", { landing: a.landing ?? null, form_id: a.form_id ?? null, desde: a.desde ?? null, limit: a.limite ?? 30 })) ?? [];
    const porPagina: Record<string, number> = {};
    for (const f of filas) porPagina[f.landing] = (porPagina[f.landing] ?? 0) + 1;
    return { total_devuelto: filas.length, por_pagina: porPagina, respuestas: filas };
  },
};

export const tests: Tool = {
  name: "brujula_tests",
  description: "Tests A/B de Brújula (en curso, pausados, terminados) con página, lugar probado y fechas.",
  shape: { estado: z.string().optional().describe("Filtrar por estado, p. ej. running") },
  async run(a, ctx) {
    const filas: any[] = (await admin(ctx, "experiments")) ?? [];
    const lista = a.estado ? filas.filter((x) => x.status === a.estado) : filas;
    return lista.map((x) => ({ key: x.key, nombre: x.name, landing: x.landing, lugar: x.slot, estado: x.status, objetivo: x.goal_event, creado: x.created_at, termina: x.ends_at }));
  },
};

export const linksUtm: Tool = {
  name: "brujula_links_utm",
  description: "Links con UTMs registrados en Brújula, filtrables por página y campaña.",
  shape: { landing: z.string().optional(), campana: z.string().optional(), limite: z.number().int().min(1).max(200).optional() },
  async run(a, ctx) {
    let filas: any[] = (await admin(ctx, "utm_list")) ?? [];
    if (a.landing) filas = filas.filter((u) => u.landing === a.landing);
    if (a.campana) filas = filas.filter((u) => String(u.campaign ?? "").toLowerCase().includes(String(a.campana).toLowerCase()));
    return { total: filas.length, links: filas.slice(0, a.limite ?? 50) };
  },
};

export const estadoPaginas: Tool = {
  name: "brujula_estado_paginas",
  description: "Comprueba si cada página publicada (landings y home) responde, y cuánto tarda. No usa claves.",
  shape: { slug: z.string().optional().describe("Una sola página; sin esto revisa todas") },
  async run(a, ctx) {
    const lista = Object.entries(PAGINAS).filter(([s]) => !a.slug || s === a.slug);
    return Promise.all(lista.map(async ([slug, url]) => {
      const t = Date.now();
      try {
        const r = await ctx.fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "follow" });
        return { slug, url, responde: r.ok, http: r.status, ms: Date.now() - t };
      } catch (e) {
        return { slug, url, responde: false, error: e instanceof Error ? e.message : String(e), ms: Date.now() - t };
      }
    }));
  },
};
