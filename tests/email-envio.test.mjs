// Pantalla del envío real de Activación (Email) (etapa 2): lo que se ve apagado y encendido, la confirmación y el historial. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { firmaDeEmail, confirmacionValida, estadoDeEnvio, resumenDePreparacion, htmlHistorial, renderEnvioReal, LIMITE_DIARIO_FREE } from "../public/app/pestanas/activacion-envio.js";
import { renderArmador } from "../public/app/pestanas/activacion-armador.js";

const MC = { conectado: true, audiencias: [{ id: "5e9693b5d5", nombre: "Ideas Growing", contactos: 2, tieneBarrio: true }] };

test("confirmar: hay que escribir exactamente la cantidad de destinatarios", () => {
  assert.equal(confirmacionValida("38", 38), true);
  assert.equal(confirmacionValida(" 38 ", 38), true);
  for (const [t, n] of [["37", 38], ["38", 37], ["", 38], ["treinta y ocho", 38], ["038", 38], ["38", 0], ["0", 0], ["38", null], ["38", 38.5]]) assert.equal(confirmacionValida(t, n), false, `${t}/${n}`);
});
test("firma: cambia si cambia el asunto o el contenido (obliga a preparar de nuevo)", () => {
  assert.equal(firmaDeEmail(" A ", "<p>x</p>"), firmaDeEmail("A", "<p>x</p>"));
  assert.notEqual(firmaDeEmail("A", "<p>x</p>"), firmaDeEmail("B", "<p>x</p>"));
  assert.notEqual(firmaDeEmail("A", "<p>x</p>"), firmaDeEmail("A", "<p>y</p>"));
});
test("estado: sin datos o con error, el envío está apagado", () => {
  assert.deepEqual(estadoDeEnvio(null), { habilitado: false, por: null, en: null });
  assert.deepEqual(estadoDeEnvio([]), { habilitado: false, por: null, en: null });
  assert.equal(estadoDeEnvio([{ habilitado: "true" }]).habilitado, false, "solo vale el true de verdad");
  assert.deepEqual(estadoDeEnvio([{ habilitado: true, habilitado_por: "a@b.com", habilitado_en: "2026-12-22T10:00:00Z" }]), { habilitado: true, por: "a@b.com", en: "2026-12-22T10:00:00Z" });
});
test("preparar: resume cantidad y segmento, y avisa lo que falta (sin cantidad, cero, más del límite, pendientes)", () => {
  const ok = resumenDePreparacion({ destinatarios: 38, segmento: "cliente:x", listo: true }, " Hola ");
  assert.deepEqual([ok.destinatarios, ok.segmento, ok.asunto, ok.avisos, ok.puedeConfirmar], [38, "cliente:x", "Hola", [], true]);
  assert.equal(resumenDePreparacion({ destinatarios: null }, "a").puedeConfirmar, false);
  assert.equal(resumenDePreparacion({ destinatarios: 0 }, "a").puedeConfirmar, false);
  assert.match(resumenDePreparacion({ destinatarios: LIMITE_DIARIO_FREE + 1, listo: true }, "a").avisos[0], /plan Free/);
  assert.equal(resumenDePreparacion({ destinatarios: LIMITE_DIARIO_FREE, listo: true }, "a").avisos.length, 0);
  assert.match(resumenDePreparacion({ destinatarios: 5, listo: false }, "a").avisos[0], /pendientes/);
});
test("historial: escapa el texto y muestra una frase clara por tipo", () => {
  assert.match(htmlHistorial([]), /Todavía no hay movimientos/);
  const h = htmlHistorial([{ creado_en: "2026-12-22T10:00:00Z", tipo: "envio", usuario: "a@b.com", asunto: "<b>Hola</b>", destinatarios: 38, detalle: null }, { creado_en: "2026-12-22T09:00:00Z", tipo: "error", usuario: null, detalle: "x" }]);
  assert.ok(h.includes("Campaña enviada") && h.includes("Error") && h.includes("&lt;b&gt;Hola&lt;/b&gt;") && !h.includes("<b>Hola</b>"));
});
test("apagado: se ofrece encenderlo, con la advertencia de Legal, y no hay ningún botón para subir ni enviar", () => {
  const h = renderEnvioReal({ mc: MC, envio: estadoDeEnvio(null), historial: [] });
  assert.ok(h.includes('id="envToggle"') && h.includes('data-habilitar="1"') && h.includes("Legal") && h.includes("Apagado"));
  for (const id of ["envSubir", "envPreparar", "envPrueba", "envEnviar"]) assert.ok(!h.includes(`id="${id}"`), id + " no debería estar con el envío apagado");
});
test("encendido: aparecen los pasos y el botón de enviar arranca deshabilitado", () => {
  const h = renderEnvioReal({ mc: MC, envio: { habilitado: true, por: "a@b.com", en: "2026-12-22T10:00:00Z" }, historial: [] });
  for (const id of ["envToggle", "envSubir", "envPreparar", "envPrueba", "envConfirmar", "envEnviar"]) assert.ok(h.includes(`id="${id}"`), id);
  assert.ok(h.includes('data-habilitar="0"') && h.includes("Encendido") && h.includes("a@b.com"));
  assert.match(h, /id="envEnviar" disabled/);
  assert.match(h, /id="envPaso3" style="display:none/, "la prueba y la confirmación recién aparecen al preparar");
});
test("encendido pero sin Mailchimp, o con error al leer: no hay pasos y se explica", () => {
  assert.match(renderEnvioReal({ mc: { conectado: false }, envio: { habilitado: true }, historial: [] }), /Mailchimp no está conectado/);
  const e = renderEnvioReal({ envioError: true });
  assert.ok(e.includes("db/087") && !e.includes("envToggle"));
});
test("el armador incluye el envío real", () => {
  assert.ok(renderArmador({ tema: null, mc: MC, envio: estadoDeEnvio(null), historial: [] }).includes("Envío real a la audiencia del cliente"));
});
