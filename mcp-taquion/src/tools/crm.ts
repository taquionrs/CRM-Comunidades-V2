import { z } from "zod";
import { rpc, seleccionar, ErrorServicio, type Ctx } from "../http.js";
import type { Tool } from "../tool.js";

const ESQUEMA = "crm_comunidades_v2";

async function clientes(ctx: Ctx): Promise<{ id: string; nombre: string; slug: string; activo: boolean }[]> {
  return (await seleccionar(ctx, ESQUEMA, "cliente", "select=id,nombre,slug,activo&order=nombre")) ?? [];
}

/** Acepta el slug ("el-enjambre"), el nombre o el id del cliente. */
export async function resolverCliente(ctx: Ctx, ref: string): Promise<string> {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)) return ref;
  const norm = (s: string) => s.trim().toLowerCase();
  const c = (await clientes(ctx)).find((x) => norm(x.slug) === norm(ref) || norm(x.nombre) === norm(ref));
  if (!c) throw new ErrorServicio(`No encontré el cliente "${ref}". Probá con crm_clientes para ver los que hay.`);
  return c.id;
}

const cliente = z.string().describe("Cliente: slug (el-enjambre), nombre o id");

export const crmClientes: Tool = {
  name: "crm_clientes",
  description: "Clientes dados de alta en el CRM de comunidades (nombre, slug, si está activo).",
  shape: {},
  async run(_a, ctx) { return clientes(ctx); },
};

export const crmRespuestasFormularios: Tool = {
  name: "crm_respuestas_formularios",
  description: "Respuestas de formularios tal como las ve el CRM, de TODAS las páginas. Para cruzar con brujula_respuestas_formularios y ver si falta alguna.",
  shape: {
    desde: z.string().optional().describe("Fecha AAAA-MM-DD"),
    hasta: z.string().optional().describe("Fecha AAAA-MM-DD"),
    limite: z.number().int().min(1).max(200).optional().describe("Máximo de filas (por defecto 30)"),
  },
  personal: true,
  async run(a, ctx) {
    const filas: any[] = (await rpc(ctx, ESQUEMA, "respuestas_formularios_todas", { p_desde: a.desde ?? null, p_hasta: a.hasta ?? null, p_limite: a.limite ?? 30 })) ?? [];
    const porPagina: Record<string, number> = {};
    for (const f of filas) porPagina[f.landing] = (porPagina[f.landing] ?? 0) + 1;
    return { total_devuelto: filas.length, por_pagina: porPagina, respuestas: filas };
  },
};

export const crmResumen: Tool = {
  name: "crm_resumen",
  description: "Resumen del CRM de un cliente en un rango de fechas (personas, ingresos, miembros, etc.).",
  shape: { cliente, desde: z.string().optional(), hasta: z.string().optional() },
  async run(a, ctx) {
    return rpc(ctx, ESQUEMA, "resumen_crm", { p_cliente: await resolverCliente(ctx, a.cliente), p_desde: a.desde ?? null, p_hasta: a.hasta ?? null });
  },
};

export const crmFrescuraMiembros: Tool = {
  name: "crm_frescura_miembros",
  description: "Cuándo fue la última carga de miembros de cada comunidad de un cliente (para saber si toca cargar).",
  shape: { cliente },
  async run(a, ctx) {
    return rpc(ctx, ESQUEMA, "frescura_miembros", { p_cliente: await resolverCliente(ctx, a.cliente) });
  },
};
