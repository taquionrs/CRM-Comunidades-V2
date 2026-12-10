// El CRM carga supabase-js desde una copia propia (public/vendor), no desde esm.sh. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const vendor = new URL("../public/vendor/supabase-js.mjs", import.meta.url);

test("index.html importa supabase-js de la copia local y no de esm.sh", () => {
  assert.match(html, /import \{ createClient \} from '\.\/vendor\/supabase-js\.mjs';/);
  assert.doesNotMatch(html, /import \{ createClient \} from 'https:/);
});

test("la copia local existe, exporta createClient y declara su versión", async () => {
  assert.ok(fs.existsSync(vendor), "falta public/vendor/supabase-js.mjs (npm run vendor)");
  const txt = fs.readFileSync(vendor, "utf8");
  assert.match(txt.slice(0, 200), /@supabase\/supabase-js \d+\.\d+\.\d+/);
  const m = await import(vendor.href);
  assert.equal(typeof m.createClient, "function");
  const c = m.createClient("https://ejemplo.supabase.co", "clave-de-prueba", { db: { schema: "crm_comunidades_v2" } });
  assert.equal(typeof c.rpc, "function");
  assert.equal(typeof c.from, "function");
});
