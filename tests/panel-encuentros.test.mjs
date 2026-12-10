// Pruebas de la pestaña Encuentros (bloque ENCUENTROS de public/index.html, db/056). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { html, indexHtml, modulos } from "./helpers/fuente.mjs";
import { LIMITE_CRUDO } from "../public/app/datos/consultas.js";
const bloque = (nombre) => {
  const ini = html.indexOf(`/* ${nombre}:INICIO */`), fin = html.indexOf(`/* ${nombre}:FIN */`);
  assert.ok(ini >= 0 && fin > ini, `no se encontró el bloque ${nombre} en public/index.html`);
  return html.slice(ini, fin);
};
const linea = (prefijo) => { const i = html.indexOf(prefijo); assert.ok(i >= 0, "falta en index.html: " + prefijo); return html.slice(i, html.indexOf("\n", i)); };
const funcion = (prefijo) => { const i = html.indexOf(prefijo); assert.ok(i >= 0, "falta en index.html: " + prefijo); return html.slice(i, html.indexOf("\n}\n", i) + 3); };
const ayudas = [
  linea("const esc = "), linea("const soloDigitos = "), linea("const fmtInt = "), linea("const fmtFecha = "), linea("const fechaAr = "),
  funcion("function celdaCsv(v){"), funcion("function haceCuanto(v){"), funcion("function kpiGrid(items){"),
].join("\n");
// nombrePagina vive en el bloque FORMULARIOS: se toma tal cual.
const api = new Function(ayudas + "\n" + linea("const NOMBRE_PAGINA = ") + "\n" + linea("const nombrePagina = ") + "\n" + bloque("ENCUENTROS") +
  "\nreturn { anotadosDe, fechaLargaEncuentro, mensajeRecordatorio, linkWhatsApp, csvAnotados, ordenarEncuentros, hoyAr, resumenEncuentros, renderEncuentros };")();

const E1 = { id: "e1", titulo: "Café de vecinos", barrio: "Palermo", fecha: "2026-12-12T17:00", lugar: "Plaza Serrano", cupo: 4 };
const E2 = { id: "e2", titulo: "Ronda de historias", barrio: "Villa Crespo", fecha: "2026-11-20T19:30", lugar: "", cupo: 10 };
const R = (id, form, creado, nombre, tel) => ({ id, form_id: form, creado_en: creado, answers: [{ label: "Nombre", value: nombre }, { label: "WhatsApp", value: tel }] });
const FILAS = [
  R("1", "enc-e1", "2026-12-01T10:00:00Z", "Ana", "11 5555-1234"),
  R("2", "enc-e1", "2026-12-02T10:00:00Z", "Ana (otra vez)", "011 5555 1234"),
  R("3", "enc-e1", "2026-12-03T10:00:00Z", "<b>Beto</b>", "11 4444-9999"),
  R("4", "enc-e2", "2026-11-10T10:00:00Z", "Cata", "11 3333-0000"),
  R("5", "f_alta", "2026-12-03T10:00:00Z", "Otro formulario", "11 1111-1111"),
];

test("anotados: solo los del encuentro, sin repetir el mismo WhatsApp, del más nuevo al más viejo", () => {
  const a = api.anotadosDe(E1, FILAS);
  assert.deepEqual(a.map((x) => x.nombre), ["<b>Beto</b>", "Ana (otra vez)"]);
  assert.deepEqual(api.anotadosDe(E2, FILAS).map((x) => x.nombre), ["Cata"]);
  assert.deepEqual(api.anotadosDe({ id: "nada" }, FILAS), []);
});

test("fecha larga y mensaje de recordatorio", () => {
  assert.equal(api.fechaLargaEncuentro("2026-12-12T17:00"), "sábado 12 de diciembre, 17 h");
  assert.equal(api.fechaLargaEncuentro("2026-11-20T19:30"), "viernes 20 de noviembre, 19:30 h");
  assert.equal(api.mensajeRecordatorio(E1), "¡Hola! Te recordamos que te anotaste a “Café de vecinos” (Palermo): sábado 12 de diciembre, 17 h, Plaza Serrano. ¡Te esperamos!");
  assert.doesNotMatch(api.mensajeRecordatorio(E2), /, \. /);
});

test("link de WhatsApp: agrega 549 a un número local y deja el texto codificado", () => {
  assert.match(api.linkWhatsApp("11 5555-1234", "Hola a todos"), /^https:\/\/wa\.me\/54911\d+\?text=Hola%20a%20todos$/);
  assert.match(api.linkWhatsApp("+54 9 11 5555-1234", "x"), /^https:\/\/wa\.me\/5491155551234\?text=x$/);
});

test("próximos primero (por fecha), pasados al final (el más reciente primero); hoy es la hora de Argentina", () => {
  const o = api.ordenarEncuentros([E2, E1], "2026-12-05T10:00");
  assert.deepEqual(o.proximos.map((e) => e.id), ["e1"]);
  assert.deepEqual(o.pasados.map((e) => e.id), ["e2"]);
  assert.equal(api.hoyAr(Date.parse("2026-12-05T01:30:00Z")), "2026-12-04T22:30");
});

test("CSV de anotados: encabezado, filas y protección de celdas que empiezan con =", () => {
  const csv = api.csvAnotados(E1, [{ nombre: "=cmd", whatsapp: "11 5555-1234", fecha: "2026-12-02T10:00:00Z" }]);
  const lineas = csv.split(String.fromCharCode(13, 10));
  assert.equal(lineas[0], '"Encuentro";"Nombre";"WhatsApp";"Se anotó (AR)"');
  assert.match(lineas[1], /^"Café de vecinos";"'=cmd";"11 5555-1234";/);
});

test("pantalla: barra de lugares, anotados escapados, ya pasaron aparte y botones", () => {
  const data = { paginas: [{ landing: "cortado-home", encuentros: [E1, E2] }], filas: FILAS };
  const h = api.renderEncuentros(data, { abiertos: ["e1"] }, "2026-12-05T10:00");
  assert.match(h, /Café de vecinos/);
  assert.match(h, /2 de 4 lugares/);
  assert.match(h, /Ya pasaron/);
  assert.match(h, /1 de 10 lugares/);
  assert.match(h, /data-enc-csv="e1"/);
  assert.match(h, /data-enc-copiar="e1"/);
  assert.match(h, /&lt;b&gt;Beto&lt;\/b&gt;/);
  assert.doesNotMatch(h, /<b>Beto<\/b>/);
  assert.match(h, /wa\.me\//);
  const cerrado = api.renderEncuentros(data, {}, "2026-12-05T10:00");
  assert.doesNotMatch(cerrado, /wa\.me\//);
  assert.match(cerrado, /Ver los 2 anotados/);
});

test("pantalla: completo cuando se llena el cupo; sin encuentros publicados explica dónde se cargan", () => {
  const lleno = api.renderEncuentros({ paginas: [{ landing: "cortado-home", encuentros: [{ ...E1, cupo: 2 }] }], filas: FILAS }, {}, "2026-12-05T10:00");
  assert.match(lleno, /2 de 2 lugares<\/b> · completo/);
  const vacio = api.renderEncuentros({ paginas: [], filas: [] }, {}, "2026-12-05T10:00");
  assert.match(vacio, /Todavía no hay encuentros publicados/);
  assert.match(vacio, /Norte-KPI/);
});

test("pantalla: con varias páginas ofrece el selector y muestra la elegida", () => {
  const data = { paginas: [{ landing: "cortado-home", encuentros: [E1] }, { landing: "la-escapada", encuentros: [E2] }], filas: FILAS };
  const h = api.renderEncuentros(data, { pagina: "la-escapada" }, "2026-12-05T10:00");
  assert.match(h, /id="encPagina"/);
  assert.match(h, /<option value="la-escapada" selected>La Escapada<\/option>/);
  assert.match(h, /Ronda de historias/);
  assert.doesNotMatch(h, /Café de vecinos/);
});

test("el script completo del CRM (index.html y public/app) no tiene errores de sintaxis ni declaraciones repetidas (rompía todo el CRM)", () => {
  const re = /<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g;
  const trozos = [];
  let m;
  while ((m = re.exec(indexHtml))) trozos.push({ nombre: "index.html", texto: m[1] });
  for (const mod of modulos) trozos.push({ nombre: mod.ruta, texto: mod.texto });
  assert.ok(modulos.some((x) => x.ruta === "app/main.js"), "falta public/app/main.js");
  assert.match(indexHtml, /<script type="module" src="app\/main\.js"><\/script>/);
  for (const t of trozos) assert.doesNotThrow(() => new Function(t.texto.replace(/^\s*import[^\n]*\n/gm, "").replace(/^export\s+/gm, "").replace(/\bawait\b/g, "(0,0)||")), "sintaxis de " + t.nombre);
});

test("avisos de límite: aparecen solo cuando la lista llega al máximo y escapan el texto", () => {
  const NL = String.fromCharCode(10);
  const trozo = html.slice(html.indexOf("const LIMITE_ENVIOS_PLANILLA"), html.indexOf("// Respuestas de los formularios de la landing"));
  const f = new Function("LIMITE_CRUDO", ayudas + NL + trozo + NL + "return { avisoLimite, LIMITE_ENCUENTROS };")(LIMITE_CRUDO);
  assert.equal(f.avisoLimite(199, LIMITE_CRUDO, "Aceptados"), "");
  assert.match(f.avisoLimite(200, LIMITE_CRUDO, "Aceptados"), /Aceptados: llegó al límite de 200 filas/);
  assert.match(f.avisoLimite(20000, f.LIMITE_ENCUENTROS, "<b>x</b>"), /&lt;b&gt;x&lt;\/b&gt;.*20\.000/);
});
