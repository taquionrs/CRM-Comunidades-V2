// Pestaña Activación (Email): pasos y próximo paso ideal, pantalla y conexión con el menú.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as A from "../public/app/pestanas/activacion.js";
import { areaDe } from "../public/app/nucleo/areas.js";
import { TABS, TAB_SUB } from "../public/app/nucleo/tabs.js";
import { TABS_SOLO_MARKETING } from "../public/app/nucleo/roles.js";

const leer = (r) => fs.readFileSync(new URL(r, import.meta.url), "utf8");
const personas = (n = 0) => A.resumenPersonas(Array.from({ length: n }, (_, i) => ({ email: `p${i}@x.com`, barrio_vive: i % 2 ? "Boedo" : "" })));
const siguiente = (o) => (A.pasosActivacion(o).find((p) => p.estado === "siguiente") || {}).key;
const mcOk = (aud) => ({ conectado: true, cuenta: "Taquion", audiencias: aud });

test("la pestaña está en Crecimiento, solo Marketing, llamada Activación (Email)", () => {
  assert.ok(TABS.some((t) => t.key === "activacion" && t.label === "Activación (Email)"));
  assert.ok(TAB_SUB.activacion);
  assert.equal(areaDe("activacion").key, "crecimiento");
  assert.ok(TABS_SOLO_MARKETING.includes("activacion"));
});
test("personas con email: ignora vacíos y emails inválidos, cuenta por barrio", () => {
  const r = A.resumenPersonas([{ email: "a@x.com", barrio_vive: "Boedo" }, { email: "mal" }, { email: "" }, { email: "b@x.com" }, { email: "c@x.com", barrio_vive: "Boedo" }]);
  assert.equal(r.total, 5);
  assert.equal(r.conEmail, 3);
  assert.deepEqual(r.porBarrio, [["Boedo", 2], ["Sin barrio", 1]]);
  assert.equal(A.resumenPersonas(null).conEmail, 0);
});
test("destacadas de la semana: solo si son de esta semana y tienen items", () => {
  const ahora = new Date("2026-12-10T15:00:00Z");
  assert.ok(A.destacadasDeLaSemana({ semana: "2026-12-07", items: [{}] }, ahora));
  assert.ok(!A.destacadasDeLaSemana({ semana: "2026-11-30", items: [{}] }, ahora));
  assert.ok(!A.destacadasDeLaSemana({ semana: "2026-12-07", items: [] }, ahora));
  assert.ok(!A.destacadasDeLaSemana(null, ahora));
});
test("próximo paso ideal: conexión → audiencia → campo barrio → personas → contenido", () => {
  assert.equal(siguiente({ mc: { conectado: false, error: "x" }, personas: personas(3), destacadas: true }), "conexion");
  assert.equal(siguiente({ mc: mcOk([]), personas: personas(3), destacadas: true }), "audiencia");
  assert.equal(siguiente({ mc: mcOk([{ id: "1", nombre: "A", contactos: 5, tieneBarrio: false }]), personas: personas(3), destacadas: true }), "barrio");
  const bien = mcOk([{ id: "1", nombre: "A", contactos: 5, tieneBarrio: true }]);
  assert.equal(siguiente({ mc: bien, personas: personas(0), destacadas: true }), "personas");
  assert.equal(siguiente({ mc: bien, personas: personas(3), destacadas: false }), "contenido");
  assert.equal(siguiente({ mc: bien, personas: personas(3), destacadas: true }), undefined, "lo que queda es de próximas etapas");
});
test("los pasos de después de la conexión no son «siguiente» si falta la conexión, y consentimiento/borrador/envío son próximos", () => {
  const p = A.pasosActivacion({ mc: null, personas: personas(2), destacadas: false });
  const por = Object.fromEntries(p.map((x) => [x.key, x.estado]));
  assert.equal(por.conexion, "siguiente");
  assert.equal(por.audiencia, "pendiente");
  assert.equal(por.consentimiento, "futuro");
  assert.equal(por.borrador, "futuro");
  assert.equal(por.envio, "futuro");
});
test("pantalla: muestra el próximo paso y escapa el texto; la función solo lee", () => {
  const html = A.renderActivacion({ mc: { conectado: false, error: "<script>x</script>" }, personas: personas(2), destacadas: false });
  assert.match(html, /Próximo paso/);
  assert.match(html, /Conectar Mailchimp/);
  assert.ok(!html.includes("<script>x"));
  assert.match(html, /id="actRefresh"/);
  const fn = leer("../supabase/functions/activacion-email/index.ts") + leer("../supabase/functions/activacion-email/proveedor-mailchimp.mjs");
  assert.match(fn, /exigirMarketing\(req, ACCESO\)/);
  assert.match(fn, /status_if_new/);
  assert.match(leer("../public/app/main.js"), /state\.tab === 'activacion'/);
});

test("prueba en el panel: emails escritos a mano, enlace solo de Mailchimp y tarjeta solo con la conexión hecha", () => {
  assert.deepEqual(A.parsearEmails(" A@x.com, b@y.com;\n a@x.com  "), ["a@x.com", "b@y.com"]);
  assert.equal(A.emailsDePruebaValidos(["a@x.com"]), true);
  assert.equal(A.emailsDePruebaValidos([]), false);
  assert.equal(A.emailsDePruebaValidos(["a@x.com", "b@x.com", "c@x.com", "d@x.com", "e@x.com", "f@x.com"]), false);
  assert.equal(A.emailsDePruebaValidos(["sin-arroba"]), false);
  assert.equal(A.enlaceDeMailchimp("https://us2.admin.mailchimp.com/campaigns/edit?id=1"), "https://us2.admin.mailchimp.com/campaigns/edit?id=1");
  assert.equal(A.enlaceDeMailchimp("https://malo.com/x"), null);
  assert.equal(A.enlaceDeMailchimp("javascript:alert(1)"), null);
  const base = { personas: { total: 0, conEmail: 0, porBarrio: [] }, destacadas: false };
  assert.ok(!A.renderActivacion({ ...base, mc: { conectado: false, error: "x" } }).includes("actPrueba"));
  const con = A.renderActivacion({ ...base, mc: { conectado: true, cuenta: "C", audiencias: [{ id: "a1", nombre: "<b>Aud</b>", contactos: 0, tieneBarrio: false }], campanas: [] } });
  assert.ok(con.includes('id="actPrueba"') && con.includes('id="armBorrador"') && con.includes('id="actCampoBarrio"'));
  assert.ok(!con.includes("<b>Aud</b>"), "el nombre de la audiencia va escapado");
  const sinCampo = A.renderActivacion({ ...base, mc: { conectado: true, cuenta: "C", audiencias: [{ id: "a1", nombre: "Aud", contactos: 0, tieneBarrio: true }], campanas: [] } });
  assert.ok(!sinCampo.includes("actCampoBarrio"));
});
