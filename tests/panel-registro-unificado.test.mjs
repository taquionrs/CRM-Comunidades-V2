// Data_Cruda: "Todas las fuentes, con su origen" (db/058). Módulo nativo, se importa directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ORIGENES, filtrarPorOrigen, resumenRegistro, renderRegistroUnificado, MAX_FILAS_REGISTRO } from "../public/app/pestanas/registro-unificado.js";

const f = (origen, clave, tel, extra = {}) => ({ fecha: "2026-12-05T13:00:00Z", origen, persona_clave: clave, telefono: tel, comunidad: null, detalle: "d", referencia: Math.random().toString(), ...extra });
const FILAS = [
  f("Bot de WhatsApp", "1155551234", "5491155551234", { comunidad: "Boedo" }),
  f("Lista de miembros", "1155551234", "5491155551234", { comunidad: "Boedo" }),
  f("Formulario web", "1155551234", "5491155551234"),
  f("Instagram", "ig:77777", "ig:77777"),
  f("Formulario web", null, null),
];

test("el resumen cuenta registros, personas distintas, personas en más de un origen y registros sin teléfono", () => {
  const r = resumenRegistro(FILAS);
  assert.equal(r.hechos, 5);
  assert.equal(r.personas, 2);              // 1155551234 e ig:77777
  assert.equal(r.enVariosOrigenes, 1);      // solo la del teléfono pasó por tres orígenes
  assert.equal(r.sinClave, 1);
  assert.equal(r.porOrigen["Formulario web"], 2);
});

test("filtrar por origen deja solo ese origen; «todos» o vacío deja todo", () => {
  assert.equal(filtrarPorOrigen(FILAS, "Instagram").length, 1);
  assert.equal(filtrarPorOrigen(FILAS, "todos").length, 5);
  assert.equal(filtrarPorOrigen(FILAS, "").length, 5);
  assert.equal(filtrarPorOrigen(null, "Instagram").length, 0);
});

test("se dibuja con un chip por origen y su conteo, la columna Origen y los datos escapados", () => {
  const h = renderRegistroUnificado([...FILAS, f("Formulario web", null, null, { detalle: "<b>x</b>" })], "todos");
  assert.ok(h.includes("Todas las fuentes, con su origen") && h.includes("<th>Origen</th>"));
  for (const [k] of ORIGENES) assert.ok(h.includes(`data-reg-origen="${k}"`), k);
  assert.ok(h.includes("Formulario web (3)") && h.includes("Instagram (1)"));
  assert.ok(!h.includes("<b>x</b>") && h.includes("&lt;b&gt;x&lt;/b&gt;"));
});

test("con un origen elegido solo se ven esas filas; sin filas muestra un aviso; null explica que falta la migración", () => {
  const h = renderRegistroUnificado(FILAS, "Instagram");
  assert.ok(h.includes("ig:77777") && !h.includes("Entrada al flow"));
  assert.ok(renderRegistroUnificado([], "todos").includes("Sin registros en el período"));
  assert.ok(renderRegistroUnificado(null).includes("db/058"));
});

test("muestra como máximo 200 filas y avisa", () => {
  const muchas = Array.from({ length: MAX_FILAS_REGISTRO + 5 }, (_, i) => f("Bot de WhatsApp", "k" + i, "549110000" + String(i).padStart(4, "0")));
  const h = renderRegistroUnificado(muchas, "todos");
  assert.ok(h.includes(`Mostrando los ${MAX_FILAS_REGISTRO} más recientes`));
});

test("en Data_Cruda solo se pide con rol Marketing y va antes de Contactos repetidos", () => {
  const src = readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  assert.ok(/esMarketing\(\) \? await loadRegistroUnificado\(fd\) : undefined/.test(src));
  assert.ok(src.indexOf("renderRegistroUnificado(registro") < src.indexOf("renderRepetidos(repetidos"));
});
