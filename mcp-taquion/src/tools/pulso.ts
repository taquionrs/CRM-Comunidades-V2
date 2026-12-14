import { z } from "zod";
import { ErrorServicio } from "../http.js";
import type { Tool } from "../tool.js";

const FIELDS = "account_id,account_name,campaign_id,campaign,spend,impressions,clicks";
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export const agregar = (filas: any[], porCampana: boolean) => {
  const mapa = new Map<string, any>();
  for (const r of filas) {
    const cuenta = String(r.account_name ?? r.account_id ?? "?");
    const campana = porCampana ? String(r.campaign ?? r.campaign_id ?? "?").trim() : undefined;
    const k = cuenta + "|" + (campana ?? "");
    const a = mapa.get(k) ?? { cuenta, ...(porCampana ? { campana } : {}), gasto: 0, impresiones: 0, clics: 0 };
    a.gasto += Number(r.spend) || 0; a.impresiones += Number(r.impressions) || 0; a.clics += Number(r.clicks) || 0;
    mapa.set(k, a);
  }
  return [...mapa.values()].map((a) => ({ ...a, gasto: Math.round(a.gasto * 100) / 100 })).sort((x, y) => y.gasto - x.gasto);
};

export const consumoPauta: Tool = {
  name: "pulso_consumo_pauta",
  description: "Consumo de pauta de Meta (gasto, impresiones, clics) por cuenta, o por campaña si se pide, en un rango de fechas. Lee Windsor.ai en vivo, igual que Pulso. Puede tardar si el rango es nuevo.",
  shape: {
    desde: z.string().regex(FECHA).describe("AAAA-MM-DD"),
    hasta: z.string().regex(FECHA).describe("AAAA-MM-DD"),
    por_campana: z.boolean().optional().describe("true = detalle por campaña"),
    cuenta: z.string().optional().describe("Texto para filtrar por nombre de cuenta"),
  },
  async run(a, ctx) {
    if (!ctx.config.windsorKey) throw new ErrorServicio("Falta WINDSOR_API_KEY en el .env del servidor.");
    const params = new URLSearchParams({ api_key: ctx.config.windsorKey, fields: FIELDS, date_from: a.desde, date_to: a.hasta });
    const res = await ctx.fetch(`https://connectors.windsor.ai/facebook?${params}`, { signal: AbortSignal.timeout(90_000) });
    if (!res.ok) throw new ErrorServicio(`Windsor ${res.status}`);
    const json: any = await res.json();
    const filas: any[] = Array.isArray(json) ? json : json?.data;
    if (!Array.isArray(filas)) throw new ErrorServicio("Respuesta inesperada de Windsor.");
    let lista = agregar(filas, !!a.por_campana);
    if (a.cuenta) lista = lista.filter((x) => x.cuenta.toLowerCase().includes(String(a.cuenta).toLowerCase()));
    return { rango: `${a.desde} a ${a.hasta}`, moneda: "la de cada cuenta", gasto_total: Math.round(lista.reduce((s, x) => s + x.gasto, 0) * 100) / 100, filas: lista.slice(0, 100) };
  },
};
