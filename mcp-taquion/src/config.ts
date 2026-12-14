import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Config = { supabaseUrl?: string; supabaseKey?: string; windsorKey?: string };

/** Lee un archivo .env simple (CLAVE=valor). Sin comillas obligatorias, ignora comentarios. */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const linea of text.split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || linea.trim().startsWith("#")) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

export function envFilePath(env = process.env): string {
  return env.TAQUION_MCP_ENV || path.join(os.homedir(), ".taquion-mcp", ".env");
}

/** Las variables del proceso mandan; el archivo completa lo que falte. */
export function loadConfig(env = process.env, file = envFilePath(env)): Config {
  let archivo: Record<string, string> = {};
  try { archivo = parseEnv(fs.readFileSync(file, "utf8")); } catch { /* sin archivo: se usa solo el entorno */ }
  const g = (k: string) => (env[k] || archivo[k] || "").trim() || undefined;
  return { supabaseUrl: g("SUPABASE_URL")?.replace(/\/+$/, ""), supabaseKey: g("SUPABASE_SERVICE_ROLE_KEY"), windsorKey: g("WINDSOR_API_KEY") };
}
