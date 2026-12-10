// Pruebas directas de public/app/util (formatos y CSV): son módulos nativos, se importan sin recortar nada. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { esc, fmtMoney, fmtInt, fmtPct, fmtMonedaTabla, fmtPctTabla, fmtEnteroTabla, fmtDia, fechaAr, soloDigitos, haceCuanto } from "../public/app/util/formato.js";
import { celdaCsv, celdaContacto } from "../public/app/util/csv.js";

test("esc escapa lo que podría ejecutarse y tolera vacíos", () => {
  assert.equal(esc(`<img src=x onerror="a('b')">&`), "&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;");
  assert.equal(esc(null), "");
  assert.equal(esc(undefined), "");
  assert.equal(esc(0), "0");
});

test("números y dinero con separadores argentinos; sin dato es raya", () => {
  assert.equal(fmtInt(1234567), "1.234.567");
  assert.equal(fmtInt(null), "—");
  assert.equal(fmtMoney(5401.4), "$5.401,4");
  assert.equal(fmtMoney(undefined), "—");
  assert.equal(fmtPct(12.34), "12.3%");
  assert.equal(fmtPct(null), "—");
  assert.equal(fmtMonedaTabla(5401.4), "$5.401,40");
  assert.equal(fmtMonedaTabla(0), "$0,00");
  assert.equal(fmtPctTabla(83.94), "83,9%");
  assert.equal(fmtEnteroTabla(1234.6), "1.235");
});

test("fechas: día, fecha de Buenos Aires y 'hace cuánto'", () => {
  assert.equal(fmtDia("2026-12-09"), "09/12/2026");
  assert.equal(fmtDia("2026-12-09T10:00:00Z"), "09/12/2026");
  assert.equal(fmtDia(null), "—");
  assert.equal(fechaAr("2026-12-09T02:30:00Z"), "2026-12-08 23:30:00");
  assert.equal(fechaAr(""), "");
  const ahora = Date.now();
  assert.match(haceCuanto(new Date(ahora - 5000).toISOString()), /^hace [4-6] s$/);
  assert.equal(haceCuanto(new Date(ahora - 5 * 60000).toISOString()), "hace 5 min");
  assert.equal(haceCuanto(new Date(ahora - 3 * 3600000).toISOString()), "hace 3 h");
  assert.equal(haceCuanto(new Date(ahora - 2 * 86400000).toISOString()), "hace 2 d");
});

test("solo dígitos", () => {
  assert.equal(soloDigitos("+54 9 11 5555-1234"), "5491155551234");
  assert.equal(soloDigitos(null), "");
});

test("CSV: todo entre comillas, sin fórmulas para Excel y teléfonos completos", () => {
  assert.equal(celdaCsv('di "hola"'), '"di ""hola"""');
  assert.equal(celdaCsv("=SUMA(A1)"), `"'=SUMA(A1)"`);
  assert.equal(celdaCsv("@usuario"), `"'@usuario"`);
  assert.equal(celdaCsv(null), '""');
  assert.equal(celdaContacto("5491155551234"), '="5491155551234"');
  assert.equal(celdaContacto("ig:123"), '"ig:123"');
});
