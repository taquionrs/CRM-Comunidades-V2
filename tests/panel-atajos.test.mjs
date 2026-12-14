// Período de 30 días como máximo y vistas guardadas de los filtros (nucleo/vistas-filtros.js y nucleo/periodo.js). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { hoyAR } from "../public/app/nucleo/periodo.js";
import * as V from "../public/app/nucleo/vistas-filtros.js";

test("hoyAR: usa la hora de Buenos Aires (no la de UTC)", () => {
  assert.equal(hoyAR(new Date("2026-10-14T02:30:00Z")), "2026-10-13");
  assert.equal(hoyAR(new Date("2026-10-14T03:00:00Z")), "2026-10-14");
  assert.equal(hoyAR(new Date("2026-01-01T01:00:00Z")), "2025-12-31");
});
test("sumarDias: cruza meses, años y el 29 de febrero sin errores", () => {
  assert.equal(V.sumarDias("2026-10-13", -6), "2026-10-07");
  assert.equal(V.sumarDias("2026-03-02", -6), "2026-02-24");
  assert.equal(V.sumarDias("2027-01-03", -6), "2026-12-28");
  assert.equal(V.sumarDias("2028-03-01", -1), "2028-02-29");
  assert.equal(V.sumarDias("2026-03-01", -1), "2026-02-28");
});
test("«últimos N días» incluye hoy y los N-1 anteriores; 7, 14 y 30", () => {
  assert.deepEqual(V.rangoUltimos("2026-10-13", 7), { desde: "2026-10-07", hasta: "2026-10-13" });
  assert.deepEqual(V.rangoUltimos("2026-10-13", 30), { desde: "2026-09-14", hasta: "2026-10-13" });
  for (const hoy of ["2026-10-13", "2026-03-02", "2028-03-01"]) for (const n of V.PERIODOS) assert.equal(V.diasEntre(V.rangoUltimos(hoy, n).desde, hoy), n);
  assert.deepEqual(V.PERIODOS, [7, 14, 30]);
});
test("sin fechas arranca en los últimos 30 días; nunca más de 30", () => {
  const hoy = "2026-12-13";
  assert.deepEqual(V.normalizarPeriodo(null, null, hoy), { desde: "2026-11-14", hasta: "2026-12-13", aviso: "", porDefecto: true });
  const largo = V.normalizarPeriodo("2026-01-01", "2026-12-13", hoy);
  assert.equal(largo.desde, "2026-11-14"); assert.equal(largo.hasta, "2026-12-13"); assert.match(largo.aviso, /máximo es de 30 días/);
  assert.equal(V.normalizarPeriodo("2026-12-01", null, hoy).hasta, hoy);
  assert.equal(V.normalizarPeriodo(null, "2026-12-10", hoy).desde, "2026-11-11");
  assert.deepEqual([V.normalizarPeriodo("2026-12-10", "2026-12-01", hoy).desde, V.normalizarPeriodo("2026-12-10", "2026-12-01", hoy).hasta], ["2026-12-01", "2026-12-10"]);
  assert.equal(V.normalizarPeriodo("2026-11-14", "2026-12-13", hoy).aviso, "");   // justo 30 días: vale
});
test("el período se declara: 30D, 7D o personalizado", () => {
  const hoy = "2026-12-13";
  assert.equal(V.periodoId("2026-11-14", hoy, hoy), "30");
  assert.equal(V.periodoId("2026-12-07", hoy, hoy), "7");
  assert.equal(V.periodoId("2026-12-01", "2026-12-10", hoy), "personalizado");
  assert.equal(V.etiquetaPeriodo("2026-11-14", hoy, hoy), "Últimos 30 días (14/11 al 13/12)");
  assert.equal(V.etiquetaPeriodo("2026-12-01", "2026-12-10", hoy), "Del 01/12 al 10/12 (10 días)");
});
const memoria = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };
test("vistas: se guardan por cliente, una sola es favorita y se pueden borrar", () => {
  const hoy = "2026-12-13", alm = memoria();
  const a = V.nuevaVista("  Cortado 30D ", { comunidad: "c1", canal: "todos", desde: "2026-11-14", hasta: hoy }, hoy, "a");
  const b = V.nuevaVista("Semana", { comunidad: null, canal: "instagram", desde: "2026-12-07", hasta: hoy }, hoy, "b");
  const c = V.nuevaVista("Diciembre", { comunidad: null, canal: "todos", desde: "2026-12-01", hasta: "2026-12-10" }, hoy, "c");
  assert.equal(a.nombre, "Cortado 30D"); assert.equal(a.periodo, 30); assert.equal(b.periodo, 7); assert.deepEqual(c.periodo, { desde: "2026-12-01", hasta: "2026-12-10" });
  assert.equal(V.nuevaVista("   ", {}, hoy), null);
  V.guardarVistas("k1", [a, b, c], alm);
  assert.equal(V.leerVistas("k1", alm).length, 3);
  assert.equal(V.leerVistas("k2", alm).length, 0);
  let vs = V.alternarFavorita(V.leerVistas("k1", alm), "b");
  assert.equal(V.favorita(vs).id, "b");
  vs = V.alternarFavorita(vs, "a");
  assert.deepEqual(vs.filter((v) => v.favorita).map((v) => v.id), ["a"]);
  assert.equal(V.favorita(V.alternarFavorita(vs, "a")), null);
  assert.deepEqual(V.quitarVista(vs, "b").map((v) => v.id), ["a", "c"]);
});
test("aplicar una vista relativa usa la fecha de hoy; una de fechas fijas, las suyas (máximo 30 días)", () => {
  const hoy = "2026-12-20";
  assert.deepEqual(V.filtrosDeVista({ comunidad: "c1", canal: "instagram", periodo: 7 }, hoy), { comunidad: "c1", canal: "instagram", desde: "2026-12-14", hasta: hoy });
  const fija = V.filtrosDeVista({ periodo: { desde: "2026-01-01", hasta: "2026-12-10" } }, hoy);
  assert.equal(V.diasEntre(fija.desde, fija.hasta), 30);
});
test("leerVistas descarta lo roto y no se cae sin almacén", () => {
  const alm = memoria(); alm.setItem("crm_v2_vistas_filtros:k", "esto no es json");
  assert.deepEqual(V.leerVistas("k", alm), []);
  alm.setItem("crm_v2_vistas_filtros:k", JSON.stringify([{ id: "x", nombre: "ok", periodo: 30 }, { id: "y", nombre: "mal", periodo: 99 }, null]));
  assert.deepEqual(V.leerVistas("k", alm).map((v) => v.id), ["x"]);
  assert.deepEqual(V.leerVistas("k", null), []);
});

// ---- Tablas de Datos: mismo período de 30 días, mismo panel ----
import { state } from "../public/app/nucleo/estado.js";
import { filtroDatos, renderFiltrosDatos } from "../public/app/nucleo/filtros-datos.js";
test("el filtro de las tablas de Datos arranca en 30 días y no pasa de 90", () => {
  state.datosFiltro = null; state.clienteId = "sin-vistas-en-este-test";
  const f = filtroDatos();
  assert.equal(V.diasEntre(f.desde, f.hasta), 30);
  assert.equal(f.hasta, hoyAR());
  f.desde = "2020-01-01";
  assert.equal(V.diasEntre(filtroDatos().desde, filtroDatos().hasta), 90);
  assert.match(filtroDatos().aviso, /máximo es de 90 días/);
  assert.match(renderFiltrosDatos(filtroDatos(), null), /<option value="90"[^>]*>Últimos 90 días<\/option>/);
});
test("el panel de Datos lleva los ids de siempre (fd*), la línea «Mostrando» y no tiene «Todo el histórico»", () => {
  state.datosFiltro = null; state.clienteId = "sin-vistas-en-este-test";
  const h = renderFiltrosDatos(filtroDatos(), [{ id: "c1", nombre: "Cortado" }], "Nota de la pantalla.");
  for (const id of ["fdCom", "fdDesde", "fdHasta", "fdPeriodo", "fdVistaGuardar", "fdTreinta"]) assert.match(h, new RegExp(`id="${id}"`));
  assert.match(h, /Mostrando:<\/b> Últimos 30 días/);
  assert.match(h, /Nota de la pantalla\./);
  assert.doesNotMatch(h, /Todo el histórico/);
  assert.doesNotMatch(renderFiltrosDatos(filtroDatos(), null), /id="fdCom"/);   // Respuestas y Resumen no filtran por comunidad
});

// ---- Overview: el mismo panel que Control_Comunidades ----
import { renderFiltrosPeriodo } from "../public/app/nucleo/periodo.js";
const iso = (d) => new Date(Date.now() - 3 * 3600e3 + d * 864e5).toISOString().slice(0, 10);
test("Overview usa el panel de filtros (sin canal), con la línea «Mostrando» y la comunidad elegida", () => {
  state.clienteId = "sin-vistas-en-este-test";
  const h = renderFiltrosPeriodo([{ id: "c1", nombre: "Cortado" }, { id: "g", nombre: "Global", es_global: true }], "c1", iso(-29), iso(0), "");
  assert.match(h, /<aside class="panel-filtros"/);
  for (const id of ["selFiltroComunidad", "inpFechaDesde", "inpFechaHasta", "selPeriodo", "btnVistaGuardar", "btnPeriodo30"]) assert.match(h, new RegExp(`id="${id}"`));
  assert.doesNotMatch(h, /id="selCanal"/);
  assert.doesNotMatch(h, /Global<\/option>/);
  assert.match(h, /Mostrando:<\/b> Últimos 30 días \(\d\d\/\d\d al \d\d\/\d\d\) · Cortado/);
  assert.doesNotMatch(h, /Todo el histórico/);
});

test("Datos: los períodos de 60 y 90 días valen en Datos y el resto sigue en 30", () => {
  const hoy = "2026-12-13";
  assert.deepEqual(V.PERIODOS_DATOS, [7, 14, 30, 60, 90]);
  assert.equal(V.periodoId(V.rangoUltimos(hoy, 90).desde, hoy, hoy), "90");
  assert.equal(V.periodoId(V.rangoUltimos(hoy, 60).desde, hoy, hoy), "60");
  assert.equal(V.normalizarPeriodo(V.rangoUltimos(hoy, 90).desde, hoy, hoy, V.MAX_DIAS_DATOS).aviso, "");
  assert.ok(V.normalizarPeriodo("2026-01-01", hoy, hoy, V.MAX_DIAS_DATOS).aviso.includes("90 días"));
  assert.ok(V.normalizarPeriodo(V.rangoUltimos(hoy, 90).desde, hoy, hoy).aviso.includes("30 días"));
});
