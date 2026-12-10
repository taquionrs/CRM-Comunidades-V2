// Overview: tabla "Miembros nuevos por semana, por comunidad" con + / − contra la semana anterior. Módulo nativo, se importa directo.
import test from "node:test";
import assert from "node:assert/strict";
import { armarMiembrosSemanales, renderMiembrosSemanales, signoVs, SEMANAS_MOSTRADAS } from "../public/app/pestanas/miembros-semanales.js";
import { readFileSync } from "node:fs";

const SEM = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"];
const filas = (nombre, id, ns) => SEM.map((s, i) => ({ comunidad_id: id, nombre, semana_inicio: s, nuevos: ns[i] }));

test("signoVs: + si entraron más, − si menos, = si igual, vacío sin semana anterior", () => {
  assert.equal(signoVs(5, 3), "+");
  assert.equal(signoVs(2, 3), "−");
  assert.equal(signoVs(3, 3), "=");
  assert.equal(signoVs(3, null), "");
});

test("muestra las últimas 5 semanas y compara la primera con la que quedó afuera", () => {
  const t = armarMiembrosSemanales([...filas("Boedo", "b", [4, 6, 3, 3, 8, 1]), ...filas("Palermo", "p", [0, 0, 2, 5, 5, 0])]);
  assert.equal(SEMANAS_MOSTRADAS, 5);
  assert.deepEqual(t.semanas, SEM.slice(1));
  const boedo = t.comunidades.find((c) => c.nombre === "Boedo");
  assert.deepEqual(boedo.celdas.map((c) => c.n), [6, 3, 3, 8, 1]);
  assert.deepEqual(boedo.celdas.map((c) => c.signo), ["+", "−", "=", "+", "−"]);   // la primera (6) se compara con la semana oculta (4)
  assert.deepEqual(t.totales.map((c) => c.n), [6, 5, 8, 13, 1]);
  assert.deepEqual(t.totales.map((c) => c.signo), ["+", "−", "+", "+", "−"]);
});

test("con una sola semana de datos no hay signos", () => {
  const t = armarMiembrosSemanales([{ comunidad_id: "b", nombre: "Boedo", semana_inicio: SEM[0], nuevos: 3 }]);
  assert.deepEqual(t.comunidades[0].celdas, [{ n: 3, signo: "" }]);
});

test("sin filas no devuelve tabla (Overview se ve igual que antes)", () => {
  assert.equal(renderMiembrosSemanales([]), "");
  assert.equal(renderMiembrosSemanales(null), "");
});

test("la tabla escribe el nombre escapado, la fecha dd/mm y marca la semana en curso", () => {
  const h = renderMiembrosSemanales(filas("<b>Boedo</b>", "b", [1, 2, 3, 4, 5, 6]));
  assert.ok(h.includes("Miembros nuevos por semana, por comunidad"));
  assert.ok(!h.includes("<b>Boedo</b>") && h.includes("&lt;b&gt;Boedo"));
  assert.ok(h.includes("<th>09/11</th>") && h.includes("07/12"));
  assert.ok(h.includes("(en curso)"));
  assert.ok(h.includes(">+</span>"));
});

test("db/057 solo devuelve conteos (sin teléfonos), excluye ocultas y exige usuario del CRM", () => {
  const sql = readFileSync(new URL("../db/057_miembros_nuevos_por_semana.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("returns table (comunidad_id uuid, nombre text, semana_inicio date, nuevos int)"));
  assert.ok(!/telefono_id\s*,|returns table[^)]*telefono/i.test(sql));
  assert.ok(sql.includes("not c.oculta"));
  assert.ok(sql.includes("es_usuario_crm()"));
  assert.ok(sql.includes("revoke all on function crm_comunidades_v2.miembros_nuevos_por_semana(uuid, int) from public, anon"));
});
