// Genera docs/reference/esquema-de-base-de-datos.md leyendo la base que arman TODAS las migraciones de db/ (Postgres local PGlite).
// Correr: node scripts/generar-esquema.mjs   (necesita npm install). No toca ninguna base real.
import fs from "node:fs";
import { nuevaBase, migraciones } from "../tests/db/harness.mjs";
import path from "node:path";

const S = "crm_comunidades_v2";
const db = await nuevaBase();
const q = async (sql, p = []) => (await db.query(sql, p)).rows;

// Migración que creó cada objeto (la primera que lo nombra en un create).
const archivos = migraciones().map((f) => ({ n: path.basename(f), t: fs.readFileSync(f, "utf8") }));
const origen = (re) => (archivos.find((a) => re.test(a.t)) || {}).n?.slice(0, 3) || "";
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

const tablas = await q(`select c.relname, obj_description(c.oid) d, c.relrowsecurity rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=$1 and c.relkind='r' order by 1`, [S]);
const vistas = await q(`select c.relname, obj_description(c.oid) d from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=$1 and c.relkind='v' order by 1`, [S]);
const funciones = await q(`select p.proname, pg_get_function_identity_arguments(p.oid) args, p.prosecdef sd, p.provolatile v, obj_description(p.oid) d
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname=$1 and p.prokind='f' order by 1, 2`, [S]);

let md = `# Referencia: esquema de base de datos

> **Generado automáticamente** desde las ${archivos.length} migraciones de [\`db/\`](../../db/) con \`node scripts/generar-esquema.mjs\` (Postgres local, sin tocar ninguna base real). Para actualizarlo después de una migración nueva, volver a correr el script. Los comentarios de cada tabla, vista y función son los que están escritos en las propias migraciones.
>
> Resumen: **${tablas.length} tablas, ${vistas.length} vistas y ${funciones.length} funciones** en el schema \`${S}\`. El schema vive en el mismo proyecto de Supabase que Pulso y que el schema \`landings\` de Norte-KPI, pero sin ninguna tabla propia compartida; el CRM **lee** \`landings\` (formularios, eventos, contenido publicado) desde las funciones de Marketing.

## Cómo está organizada la información

- **El cliente** es una cuenta de ManyChat con sus comunidades. **La persona** es \`(cliente_id, telefono_id)\`: \`telefono_id\` es el teléfono en dígitos (mínimo 8) o \`ig:<id>\` si vino por Instagram, así que **es un dato personal**. Dos clientes con el mismo teléfono son dos personas distintas.
- **Lo que entra:** eventos del bot (\`evento_crudo\`, solo se agrega), listas de miembros de los grupos (\`miembro_comunidad\`) y formularios de las landings (\`landings.form_submissions\`).
- **La atribución** es por primer contacto (vista \`evento_deduplicado\`). **El enriquecimiento** (nombre, email, barrio donde vive, etiquetas, estado) está en \`usuario_curado\`, con historial del estado.
- **Seguridad:** desde \`031\` toda tabla tiene RLS y no se lee nada sin sesión; los datos personales y la plata son solo del rol Marketing; el rol General ve conteos sin importes. Ver [configurar el login](../how-to/configurar-sso-cloudflare.md).

## Migraciones que no están (a propósito)
- **\`005_rls_por_cliente\`**: se borró. Pensaba restringir la lectura por cliente antes del login; quedó reemplazada por \`030\` (usuarios y SSO) y \`031\` (cerrar el acceso por rol), que cierran todo de una vez. Varios comentarios de migraciones viejas todavía la nombran como "futura".
- **\`033_objetivos_puesto\`**: se quitó (PR #63) junto con la pestaña Objetivos, porque nunca se aplicó. El número quedó libre.

## Tablas
`;
for (const t of tablas) {
  const cols = await q(`select a.attname col, format_type(a.atttypid, a.atttypmod) tipo, not a.attnotnull nul, pg_get_expr(d.adbin, d.adrelid) def, col_description(a.attrelid, a.attnum) com
    from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
    where a.attrelid = ($1||'.'||$2)::regclass and a.attnum > 0 and not a.attisdropped order by a.attnum`, [S, t.relname]);
  const pk = await q(`select a.attname from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum = any(i.indkey) where i.indrelid = ($1||'.'||$2)::regclass and i.indisprimary`, [S, t.relname]);
  const pks = new Set(pk.map((r) => r.attname));
  md += `\n### \`${t.relname}\` (${origen(new RegExp(`create table (if not exists )?${S}\\.${t.relname}\\b`, "i"))})\n`;
  if (t.d) md += `${esc(t.d)}\n`;
  md += `\n| Columna | Tipo | Notas |\n|---|---|---|\n`;
  for (const c of cols) {
    const notas = [pks.has(c.col) ? "PK" : "", c.nul ? "" : "no nulo", c.def ? `por defecto ${c.def}` : "", c.com || ""].filter(Boolean).join(" · ");
    md += `| \`${c.col}\` | ${esc(c.tipo)} | ${esc(notas)} |\n`;
  }
}
md += `\n## Vistas\n`;
for (const v of vistas) md += `\n- **\`${v.relname}\`** (${origen(new RegExp(`create (or replace )?view ${S}\\.${v.relname}\\b`, "i"))}) — ${esc(v.d) || "sin descripción"}`;
md += `\n\n## Funciones\n\n| Función | Desde | Qué hace |\n|---|---|---|\n`;
for (const f of funciones) {
  const marca = f.sd ? " 🔒" : "";
  md += `| \`${f.proname}(${esc(f.args)})\`${marca} | ${origen(new RegExp(`function ${S}\\.${f.proname}\\b`, "i"))} | ${esc(f.d) || "—"} |\n`;
}
md += `\n🔒 = corre con permisos del dueño (\`security definer\`) y valida el rol dentro de la función.\n`;
fs.writeFileSync(new URL("../docs/reference/esquema-de-base-de-datos.md", import.meta.url), md.replace(/\n/g, "\r\n"));
console.log(`tablas ${tablas.length}, vistas ${vistas.length}, funciones ${funciones.length}`);
