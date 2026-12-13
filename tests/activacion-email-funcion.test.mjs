// Función activacion-email: lectura de Mailchimp con un servidor falso. Nunca muestra la clave.
import test from "node:test";
import assert from "node:assert/strict";
import { leerEstado, servidorDe, mensajeDeError } from "../supabase/functions/activacion-email/logica.mjs";

const CLAVE = "claveDePruebaNoReal1234567890-us21"; // inventada, sin formato real
const resp = (d, status = 200) => ({ ok: status < 400, status, json: async () => d });

test("servidor de la clave y mensajes de error legibles", () => {
  assert.equal(servidorDe(CLAVE), "us21");
  assert.equal(servidorDe("corta"), null);
  assert.match(mensajeDeError(401, {}), /no aceptó la clave/);
  assert.match(mensajeDeError(429, {}), /esperar/);
});
test("sin clave o con clave mal formada avisa qué falta", async () => {
  const a = await leerEstado("");
  assert.equal(a.conectado, false);
  assert.equal(a.falta, "MAILCHIMP_API_KEY");
  assert.match((await leerEstado("xyz")).error, /formato/);
});
test("lee cuenta, audiencias (con campo BARRIO) y campañas, solo con GET", async () => {
  const metodos = [];
  const fetchFn = async (url, o) => {
    metodos.push(o.method || "GET");
    assert.ok(url.startsWith("https://us21.api.mailchimp.com/3.0"));
    if (url.includes("/merge-fields")) return resp({ merge_fields: url.includes("/lists/L1/") ? [{ tag: "FNAME" }, { tag: "BARRIO" }] : [{ tag: "FNAME" }] });
    if (url.includes("/lists?")) return resp({ lists: [{ id: "L1", name: "Cortado", stats: { member_count: 120 } }, { id: "L2", name: "Otra", stats: { member_count: 3 } }] });
    if (url.includes("/campaigns?")) return resp({ campaigns: [{ id: "C1", status: "save", create_time: "2026-12-10T10:00:00+00:00", settings: { title: "Edición 1" } }] });
    return resp({ account_name: "Taquion" });
  };
  const r = await leerEstado(CLAVE, fetchFn);
  assert.equal(r.conectado, true);
  assert.equal(r.cuenta, "Taquion");
  assert.deepEqual(r.audiencias.map((a) => [a.id, a.contactos, a.tieneBarrio]), [["L1", 120, true], ["L2", 3, false]]);
  assert.deepEqual(r.campanas[0], { id: "C1", titulo: "Edición 1", estado: "save", creada: "2026-12-10T10:00:00+00:00", enviada: null });
  assert.ok(metodos.every((m) => m === "GET"));
  assert.ok(!JSON.stringify(r).includes(CLAVE));
});
test("clave rechazada por Mailchimp: no conectado, sin filtrar la clave", async () => {
  const r = await leerEstado(CLAVE, async () => resp({ title: "API Key Invalid" }, 401));
  assert.equal(r.conectado, false);
  assert.match(r.error, /no aceptó la clave/);
  assert.ok(!JSON.stringify(r).includes(CLAVE));
});
