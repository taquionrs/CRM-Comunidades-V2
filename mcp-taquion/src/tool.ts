import type { z } from "zod";
import type { Ctx } from "./http.js";
import { enmascarar } from "./privacidad.js";

export type Tool = {
  name: string;
  description: string;
  shape: z.ZodRawShape;
  /** Devuelve datos; el servidor los convierte en texto, enmascara y recorta. */
  run: (args: any, ctx: Ctx) => Promise<unknown>;
  /** true si la respuesta puede traer datos personales (se enmascaran salvo completo=true). */
  personal?: boolean;
};

const LIMITE = 60_000; // caracteres por respuesta

export function formatear(datos: unknown, personal: boolean, completo: boolean): string {
  const d = personal && !completo ? enmascarar(datos) : datos;
  const txt = JSON.stringify(d, null, 1);
  return txt.length > LIMITE ? txt.slice(0, LIMITE) + `\n… recortado (${txt.length} caracteres). Pedí menos filas o un rango más corto.` : txt;
}
