// Pestaña Resumen (db/061): crecimiento de la base de personas. Módulo nativo, se importa directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderResumen, variacion, armarSemanas, porcentaje, SEMANAS_MAX } from "../public/app/pestanas/resumen.js";
import { TABS, TAB_SUB } from "../public/app/nucleo/tabs.js";
import { tabsVisiblesDe } from "../public/app/nucleo/roles.js";
import { NOVEDADES } from "../public/app/nucleo/novedades.js";

const R = {
  desde: "2026-11-01", hasta: "2026-12-10", dias: 40, contactos: 604, altas: 120, altas_anterior: 100, activos_30: 302,
  por_origen: [{ origen: "Bot de WhatsApp", n: 70 }, { origen: "Instagram", n: 30 }, { origen: "Formulario web", n: 20 }],
  semanal: [{ semana: "2026-11-30", origen: "Bot de WhatsApp", n: 5 }, { semana: "2026-11-30", origen: "Instagram", n: 2 }, { semana: "2026-12-07", origen: "Bot de WhatsApp", n: 3 }],
  acumulado: [{ semana: "2026-11-23", total: 590 }, { semana: "2026-11-30", total: 597 }, { semana: "2026-12-07", total: 604 }],
  calidad: { personas: 604, con_telefono: 424, con_email: 7, con_barrio: 0, con_nombre: 500 },
};
const F = { comunidad: "", desde: "2026-11-01", hasta: "" };

test("la pestaña está en el menú, es solo de Marketing y tiene subtítulo y novedad", () => {
  assert.ok(TABS.some((t) => t.key === "resumen") && TAB_SUB.resumen);
  assert.ok(tabsVisiblesDe(TABS, { rol: "marketing", admin: false }).some((t) => t.key === "resumen"));
  assert.ok(!tabsVisiblesDe(TABS, { rol: "general", admin: false }).some((t) => t.key === "resumen"));
  assert.ok(NOVEDADES.some((n) => n.ruta === "resumen" && n.marketing === true));
});

test("variación contra el período anterior: sube, baja, igual, anterior en cero y sin comparación", () => {
  assert.equal(variacion(120, 100).signo, "▲");
  assert.match(variacion(120, 100).texto, /\+20 %/);
  assert.equal(variacion(80, 100).signo, "▼");
  assert.equal(variacion(100, 100).signo, "=");
  assert.match(variacion(5, 0).texto, /que tuvo 0/);
  assert.equal(variacion(0, 0).signo, "=");
  assert.equal(variacion(5, null), null);
});

test("las semanas salen con sus altas por origen, el acumulado y solo las últimas 26", () => {
  const s = armarSemanas(R.semanal, R.acumulado);
  assert.deepEqual(s.map((x) => [x.semana, x.total, x.acumulado]), [["2026-11-23", 0, 590], ["2026-11-30", 7, 597], ["2026-12-07", 3, 604]]);   // una semana sin altas igual aparece, con 0
  const muchas = Array.from({ length: 40 }, (_, i) => ({ semana: `2026-01-${String(i + 1).padStart(2, "0")}`, total: i }));
  assert.equal(armarSemanas([], muchas).length, SEMANAS_MAX);
  assert.equal(armarSemanas(null, null).length, 0);
  assert.equal(porcentaje(1, 3), 33);
  assert.equal(porcentaje(1, 0), 0);
});

test("se dibuja con los números, el origen, las semanas y la calidad de los datos", () => {
  const h = renderResumen(R, F);
  for (const t of ["604", "Altas por origen", "Altas por semana", "Calidad de la base", "Barrio donde vive", "▲", "+20 %", "Bot de WhatsApp", "70 %", "Últimos 30 días"]) assert.ok(h.includes(t), t);
  assert.ok(h.includes("Con actividad en los últimos 30 días") && h.includes("(50 %)"));   // 302 de 604
  assert.ok(h.includes('id="fdDesde"') && h.includes('id="fdLimpiar"'));
});

test("sin datos (migración sin aplicar) lo explica y deja el período; sin período anterior no inventa comparación", () => {
  const h = renderResumen(null, F);
  assert.ok(h.includes("db/061") && h.includes('id="fdDesde"'));
  const sin = renderResumen({ ...R, altas_anterior: null }, { comunidad: "", desde: "", hasta: "" });
  assert.ok(!sin.includes("vs. el período anterior"));
});

test("en main.js la pestaña pide los datos y los cablea", () => {
  const src = readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  assert.ok(src.includes("state.tab === 'resumen'") && src.includes("wireResumen(() => renderAll())"));
});

test("la asistencia a encuentros aparece en Resumen solo si hay marcas", () => {
  const con = renderResumen({ ...R, asistencia: { marcas: 10, asistieron: 7, personas: 6, encuentros: 3 } }, F);
  assert.ok(con.includes("Asistencia a encuentros") && con.includes("7 de 10") && con.includes("(70 %)") && con.includes("Personas distintas que asistieron"));
  assert.ok(!renderResumen({ ...R, asistencia: { marcas: 0, asistieron: 0, personas: 0, encuentros: 0 } }, F).includes("Asistencia a encuentros"));
  assert.ok(!renderResumen(R, F).includes("Asistencia a encuentros"));   // sin db/063 no hay clave: no se dibuja
});

test("la retención por mes de alta aparece en Resumen con sus porcentajes, y no si falta la migración", () => {
  const ret = [{ mes: "2026-10-01", personas: 100, entraron_grupo: 60, siguen_en_grupo: 45, salieron: 15, activos_30: 30 }, { mes: "2026-11-01", personas: 10, entraron_grupo: 0, siguen_en_grupo: 0, salieron: 0, activos_30: 10 }];
  const con = renderResumen({ ...R, retencion: ret }, F);
  assert.ok(con.includes("Retención por mes de alta") && con.includes("oct 2026") && con.includes("60 (60 %)") && con.includes("75 %") && con.includes("30 (30 %)"));
  assert.ok(con.includes("—"));                                        // sin nadie en un grupo no hay retención que calcular
  assert.ok(!renderResumen({ ...R, retencion: null }, F).includes("Retención por mes de alta"));
  assert.ok(!renderResumen({ ...R, retencion: [] }, F).includes("Retención por mes de alta"));
});
