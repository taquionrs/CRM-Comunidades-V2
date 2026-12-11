// Asistencia a encuentros (db/062) en la pestaña Encuentros. Módulo nativo, se importa directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as api from "../public/app/pestanas/encuentros.js";

const E1 = { id: "e1", titulo: "Café de vecinos", barrio: "Palermo", fecha: "2026-11-12T17:00", lugar: "Plaza Serrano", cupo: 4 };
const R = (id, creado, nombre, tel) => ({ id, form_id: "enc-e1", creado_en: creado, answers: [{ label: "Nombre", value: nombre }, { label: "WhatsApp", value: tel }] });
const FILAS = [R("1", "2026-11-01T10:00:00Z", "Ana", "11 5555-1234"), R("3", "2026-11-03T10:00:00Z", "<b>Beto</b>", "11 4444-9999"), R("4", "2026-11-04T10:00:00Z", "Cata", "11 33")];
const DATA = (asistencia) => ({ paginas: [{ landing: "cortado-home", encuentros: [E1] }], filas: FILAS, truncado: false, asistencia });
const marcas = (...filas) => api.mapaAsistencia(filas.map(([clave, asistio]) => ({ landing: "cortado-home", encuentro_id: "e1", persona_clave: clave, asistio })));

test("cada anotado trae su clave de persona (últimos 10 dígitos); sin teléfono válido queda vacía", () => {
  const a = api.anotadosDe(E1, FILAS);
  assert.deepEqual(a.map((x) => x.clave), ["", "1144449999", "1155551234"]);
});

test("el resumen de asistencia cuenta sí, no y sin marcar; sin migración (null) no hay resumen", () => {
  const an = api.anotadosDe(E1, FILAS);
  const r = api.resumenAsistencia("cortado-home", E1, an, marcas(["1155551234", true], ["1144449999", false]));
  assert.deepEqual([r.si, r.no, r.sinMarcar, r.marcados, r.tasa], [1, 1, 1, 2, 50]);
  assert.equal(api.resumenAsistencia("cortado-home", E1, an, marcas()).tasa, null);
  assert.equal(api.resumenAsistencia("cortado-home", E1, an, null), null);
});

test("botones Sí / No: marcan la elección activa, llevan página, encuentro, persona y valor; sin teléfono no se puede", () => {
  const a = { clave: "1155551234" };
  const h = api.botonesAsistencia("cortado-home", "e1", a, marcas(["1155551234", true]));
  assert.ok(h.includes('data-enc-asiste="cortado-home|e1|1155551234|true"') && h.includes('data-enc-asiste="cortado-home|e1|1155551234|false"'));
  assert.ok(/btn-on[^>]*data-enc-asiste="cortado-home\|e1\|1155551234\|true"|data-enc-asiste="cortado-home\|e1\|1155551234\|true"[^>]*aria-pressed="true"/.test(h));
  assert.ok(api.botonesAsistencia("cortado-home", "e1", { clave: "" }, marcas()).includes("Sin un teléfono válido"));
});

test("la pantalla muestra la columna y el resumen de asistencia cuando está la migración, y no cuando falta", () => {
  const con = api.renderEncuentros(DATA(marcas(["1155551234", true], ["1144449999", false])), { abiertos: ["e1"] }, "2026-12-05T10:00");
  assert.ok(con.includes("¿Asistió?") && con.includes("Asistieron 1 de 2 marcados (50 %)") && con.includes("1 sin marcar") && con.includes("Asistencia (de 2 marcados)"));
  assert.ok(con.includes("&lt;b&gt;Beto&lt;/b&gt;") && !con.includes("<b>Beto</b>"));
  const sin = api.renderEncuentros(DATA(null), { abiertos: ["e1"] }, "2026-12-05T10:00");
  assert.ok(!sin.includes("¿Asistió?") && !sin.includes("data-enc-asiste") && !sin.includes("Asistencia (de"));
  const vacia = api.renderEncuentros(DATA(marcas()), { abiertos: [] }, "2026-12-05T10:00");
  assert.ok(vacia.includes("Asistencia (de 0 marcados)") && !vacia.includes("Asistieron"));
});

test("tocar el botón activo borra la marca (manda null) y la pestaña usa las dos funciones nuevas", () => {
  const src = readFileSync(new URL("../public/app/pestanas/encuentros.js", import.meta.url), "utf8");
  assert.ok(src.includes("ya === quiere ? null : quiere") && src.includes("supabase.rpc('marcar_asistencia'") && src.includes("supabase.rpc('asistencia_encuentros')"));
});
