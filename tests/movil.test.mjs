// Versión celular: barra inferior (Personas, Activación, Reportes, Más) y aviso tipo iOS.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { botonesMovil, aperturaMovil, esPantallaMovil, renderBarraMovil, renderAvisoMas, esCelular, TEXTO_AVISO } from "../public/app/nucleo/movil.js";

const todas = ["overview", "contactos", "control", "activacion", "usuarios"].map(key => ({ key }));
const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

test("la barra lleva Personas, Activación y Reportes, y apunta a pantallas que existen", () => {
  assert.deepEqual(botonesMovil(todas).map(b => b.label), ["Personas", "Activación", "Reportes"]);
  assert.deepEqual(botonesMovil(todas).map(b => b.tab), ["contactos", "activacion", "control"]);
});
test("solo muestra lo que el rol y el menú de la persona permiten ver", () => {
  assert.deepEqual(botonesMovil([{ key: "contactos" }]).map(b => b.key), ["personas"]);
  assert.deepEqual(botonesMovil([]), []);
});
test("en el celular abre en la última pantalla si es de la barra; si no, en la primera de la barra", () => {
  assert.equal(aperturaMovil("control", todas), "control");
  assert.equal(aperturaMovil("resumen", todas), "contactos");
  assert.equal(aperturaMovil("resumen", [{ key: "overview" }]), "resumen");   // sin botones posibles no cambia nada
  assert.ok(esPantallaMovil("activacion") && !esPantallaMovil("resumen"));
});
test("la barra marca la pantalla actual y siempre termina con «Más»", () => {
  const h = renderBarraMovil("activacion", todas);
  assert.match(h, /data-bm="activacion"[^>]*aria-current="page"/);
  assert.equal((h.match(/aria-current/g) || []).length, 1);
  assert.match(h, /data-bm-mas[^]*Más<\/span><\/button>$/);
});
test("el aviso dice que hay que conectarse desde una computadora de Taquion", () => {
  assert.match(TEXTO_AVISO.detalle, /computadora de Taquion/);
  const h = renderAvisoMas();
  assert.match(h, /role="alertdialog"/);
  assert.match(h, /data-aviso-ok/);
});
test("fuera del navegador no se considera celular", () => { assert.equal(esCelular(null), false); });
test("el CSS muestra la barra y el aviso solo hasta 768 px, y oculta el menú de costado", () => {
  assert.ok(html.includes(".barra-movil, .aviso-ios{display:none}"));
  const i = html.indexOf("/* CELULAR (barra inferior)");
  const b = html.slice(i, html.indexOf("</style>", i));
  assert.ok(b.includes("@media (max-width:768px){"));
  assert.match(b, /\.navlist, \.nav-fijo\{display:none\}/);
  assert.match(b, /\.barra-movil\{display:flex; position:fixed;[^}]*bottom:0/);
  assert.match(html, /<nav class="barra-movil" id="barraMovil"/);
  assert.match(html, /id="avisoMas" hidden/);
});

// ---- Personas tipo agenda (celular) ----
import { renderAgendaContactos, inicialDe, colorDeAvatar, renderListaContactos } from "../public/app/pestanas/contactos.js";
test("la agenda muestra inicial, nombre, teléfono y dónde vive, y cada fila abre la ficha", () => {
  const h = renderAgendaContactos([{ persona_clave: "p1", nombre: "Álvaro Pérez", telefono: "+5491155550000", barrio_vive: "Palermo", comunidad_atribuida: "Cortado" }]);
  assert.match(h, /data-cont-ficha="p1"/);
  assert.match(h, /ag-avatar[^>]*>A<\/span>/);
  assert.match(h, /Álvaro Pérez/); assert.match(h, /\+5491155550000/); assert.match(h, /Palermo · Cortado/);
});
test("sin nombre ni teléfono la agenda no se rompe, y la inicial es siempre una letra, un número o «#»", () => {
  const h = renderAgendaContactos([{ persona_clave: "p2", email: "a@b.com" }]);
  assert.match(h, /Sin nombre/); assert.match(h, /a@b\.com/);
  assert.equal(inicialDe(""), "#"); assert.equal(inicialDe("¿?"), "#"); assert.equal(inicialDe("érica"), "E");
  assert.equal(colorDeAvatar("Ana"), colorDeAvatar("Ana"));
  assert.match(renderAgendaContactos([]), /Sin personas/);
});
test("la lista lleva la agenda y la tabla; el CSS muestra una u otra según el ancho", () => {
  const h = renderListaContactos([{ persona_clave: "p1", nombre: "Ana", telefono: "1" }], { pagina: 1 });
  assert.match(h, /class="cont-agenda"/); assert.match(h, /class="tbl-wrap cont-tabla"/);
  assert.ok(html.includes(".cont-agenda{display:none}"));
  assert.match(html, /@media \(max-width:768px\)\{\s*\.cont-tabla\{display:none\}/);
});

// ---- Activación y Reportes en el celular ----
test("Activación y Reportes: pasos en columna y herramientas de escritorio ocultas solo en pantalla chica", () => {
  const i = html.indexOf("/* CELULAR: Activación (pasos en columna)");
  assert.ok(i > 0);
  const b = html.slice(i, html.indexOf("</style>", i));
  assert.ok(b.includes("@media (max-width:768px){"));
  assert.match(b, /\.act-paso\{flex-direction:column/);
  assert.match(b, /\.barra-acciones #btnMetaVivo\{display:none\}/);
  assert.match(b, /#btnReporteSemanal[^{]*\{width:100%\}/);
  assert.ok(readFileSync(new URL("../public/app/pestanas/activacion.js", import.meta.url), "utf8").includes('class="act-paso"'));
});
