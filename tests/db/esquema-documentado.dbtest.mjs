// La referencia del esquema no puede quedar vieja: lista TODAS las tablas, vistas y funciones que crean las migraciones.
// Si falla: correr `node scripts/generar-esquema.mjs` y subir el archivo regenerado.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nuevaBase } from "./harness.mjs";

const S = "crm_comunidades_v2";
test("docs/reference/esquema-de-base-de-datos.md menciona cada tabla, vista y función de la base", async () => {
  const db = await nuevaBase();
  const doc = readFileSync(new URL("../../docs/reference/esquema-de-base-de-datos.md", import.meta.url), "utf8");
  const { rows } = await db.query(`
    select 'tabla' k, c.relname n from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname=$1 and c.relkind='r'
    union all select 'vista', c.relname from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname=$1 and c.relkind='v'
    union all select 'función', p.proname from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname=$1 and p.prokind='f'`, [S]);
  const faltan = rows.filter((r) => !doc.includes("`" + r.n)).map((r) => `${r.k} ${r.n}`);
  assert.deepEqual(faltan, [], "Falta documentar: " + faltan.join(", ") + " → node scripts/generar-esquema.mjs");
  const n = (k) => new Set(rows.filter((r) => r.k === k).map((r) => r.n)).size;
  assert.ok(doc.includes(`**${n("tabla")} tablas, ${n("vista")} vistas y `), "el resumen del principio no coincide con la base");
});
