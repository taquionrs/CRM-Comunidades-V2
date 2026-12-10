// Pruebas de la pestaña Respuestas_Formularios (bloque FORMULARIOS de public/index.html, db/052). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { html } from "./helpers/fuente.mjs";
import { nombrePagina } from "../public/app/util/paginas.js";
import { LIMITE_RECHAZADOS_FORM } from "../public/app/datos/consultas.js";
const ini = html.indexOf("/* FORMULARIOS:INICIO */");
const fin = html.indexOf("/* FORMULARIOS:FIN */");
assert.ok(ini >= 0 && fin > ini, "no se encontró el bloque FORMULARIOS en public/index.html");

// Las ayudas que el bloque usa (esc, formato de fechas y números, celdaCsv, kpiGrid…) se toman TAL CUAL de public/index.html.
const linea = (prefijo) => { const i = html.indexOf(prefijo); assert.ok(i >= 0, "falta en index.html: " + prefijo); return html.slice(i, html.indexOf("\n", i)); };
const funcion = (prefijo) => { const i = html.indexOf(prefijo); assert.ok(i >= 0, "falta en index.html: " + prefijo); return html.slice(i, html.indexOf("\n}\n", i) + 3); };
const ayudas = [
  linea("const esc = "), linea("const fmtInt = "), linea("const fmtFecha = "), linea("const fechaAr = "), linea("const soloDigitos = "),
  funcion("function celdaCsv(v){"), funcion("function haceCuanto(v){"), funcion("function kpiGrid(items){"),
].join("\n");
const api = new Function("LIMITE_RECHAZADOS_FORM", "nombrePagina", ayudas + "\n" + html.slice(ini, fin) + "\nreturn { nombrePagina, pillCrmForm, formulariosDeFilas, filtrarFormularios, resumenFormularios, columnasFormularios, origenFormulario, csvFormularios, renderFormularios, motivoRechazoForm, renderRechazadosFormularios, personasDeFilas, resumenPersonas, filtrarPersonas, csvPersonas, renderPersonas, ocultarMail, ocultarTel, nombreDePersona };")(LIMITE_RECHAZADOS_FORM, nombrePagina);

const R = (id, form, nombre, creado, answers, extra = {}) => ({ id, form_id: form, form_name: nombre, creado_en: creado, answers, ...extra });
const ahora = Date.parse("2026-12-03T12:00:00Z");
const FILAS = [
  R("1", "f_alta", "Alta en la comunidad", "2026-12-02T14:00:00Z", [{ label: "Nombre", value: "Ana" }, { label: "Teléfono", value: "11 5555-1234" }], { crm: "copiada", utm_source: "instagram", device: "mobile", country: "AR" }),
  R("2", "f_alta", "Alta en la comunidad", "2026-11-20T14:00:00Z", [{ label: "Nombre", value: "=HYPERLINK(\"http://x\")" }, { label: "Email", value: "b@b.com" }], { crm: "sin teléfono válido" }),
  R("3", "f_otro", "Contacto", "2026-12-01T10:00:00Z", [{ label: "Mensaje", value: "<script>alert(1)</script>" }], {}),
];

test("resumen: total, últimos 7 días, copiadas al CRM y con problema", () => {
  assert.deepEqual(api.resumenFormularios(FILAS, ahora), { total: 3, ultimos7: 2, copiadas: 1, conProblema: 1 });
  assert.deepEqual(api.resumenFormularios([], ahora), { total: 0, ultimos7: 0, copiadas: 0, conProblema: 0 });
  assert.equal(api.resumenFormularios([{ crm: "ya estaba (completada)", creado_en: "2026-12-02T00:00:00Z" }], ahora).copiadas, 1);
});

test("formularios distintos y filtro por formulario", () => {
  assert.deepEqual(api.formulariosDeFilas(FILAS).map((x) => [x.id, x.n]), [["f_alta", 2], ["f_otro", 1]]);
  assert.equal(api.filtrarFormularios(FILAS, "f_alta").length, 2);
  assert.equal(api.filtrarFormularios(FILAS, "").length, 3);
  assert.deepEqual(api.filtrarFormularios(null, "x"), []);
});

test("columnas: una por pregunta, en orden de aparición, sin repetir", () => {
  assert.deepEqual(api.columnasFormularios(FILAS), ["Nombre", "Teléfono", "Email", "Mensaje"]);
});

test("origen: UTMs, Referido o Directo", () => {
  assert.equal(api.origenFormulario({ utm_source: "instagram", utm_medium: "bio" }), "instagram · bio");
  assert.equal(api.origenFormulario({ referrer: "https://x" }), "Referido");
  assert.equal(api.origenFormulario({}), "Directo");
});

test("la etiqueta del CRM: verde si se copió, ámbar si hubo un problema, guion si el formulario no copia", () => {
  assert.match(api.pillCrmForm("copiada"), /pill-ok/);
  assert.match(api.pillCrmForm("ya estaba (completada)"), /pill-ok/);
  assert.match(api.pillCrmForm("sin teléfono válido"), /badge-warn/);
  assert.match(api.pillCrmForm("error: algo"), /badge-warn/);
  assert.match(api.pillCrmForm(null), /class="na"/);
});

test("el CSV lleva una columna por pregunta y neutraliza las fórmulas de Excel", () => {
  const csv = api.csvFormularios(FILAS);
  const lineas = csv.trim().split("\r\n");
  assert.equal(lineas.length, 4);
  assert.equal(lineas[0], '"Fecha y hora (AR)";"Fecha y hora (UTC)";"Formulario";"Nombre";"Teléfono";"Email";"Mensaje";"utm_source";"utm_medium";"utm_campaign";"utm_content";"Dispositivo";"País";"En el CRM"');
  assert.match(lineas[1], /"Alta en la comunidad";"Ana";"11 5555-1234";"";"";"instagram"/);
  assert.match(lineas[1], /"mobile";"AR";"copiada"$/);
  assert.ok(lineas[2].includes(`"'=HYPERLINK(""http://x"")"`), "la fórmula debe llevar comilla simple adelante");
});

test("la pantalla muestra las respuestas, escapa el HTML y avisa si no hay nada", () => {
  const h = api.renderFormularios(FILAS, "", { desde: "", hasta: "" }, 1000);
  assert.ok(h.includes("Ana") && h.includes("copiada"));
  assert.ok(!h.includes("<script>alert(1)</script>"), "el HTML de una respuesta no debe ejecutarse");
  assert.ok(h.includes("&lt;script&gt;"));
  assert.ok(h.includes('data-form-filtro="f_alta"'), "con más de un formulario hay botones para filtrar");
  const vacio = api.renderFormularios([], "", { desde: "", hasta: "" }, 1000);
  assert.match(vacio, /Todavía no hay respuestas/);
  assert.ok(!vacio.includes("data-form-filtro"));
});

test("con tantas filas como el límite avisa que la lista está recortada", () => {
  assert.match(api.renderFormularios(FILAS, "", { desde: "", hasta: "" }, 3), /más nuevas/);
  assert.ok(!api.renderFormularios(FILAS, "", { desde: "", hasta: "" }, 1000).includes("más nuevas"));
});

test("la pestaña es solo de Marketing y está en el menú, el subtítulo y las novedades", () => {
  assert.match(html, /TABS_SOLO_MARKETING = \[[^\]]*'formularios'/);
  assert.match(html, /\{ key:'formularios', label:'Respuestas_Formularios' \}/);
  assert.match(html, /formularios:'Lo que la gente completó/);
  assert.match(html, /id: '2026-12-02-respuestas-de-formularios'[\s\S]{0,200}marketing: true, ruta: 'formularios'/);
});

const RECH = [
  { id: "a", tipo: "form_descartado", motivo: "campo_trampa_completo", creado_en: "2026-12-02T18:50:00Z", device: "desktop", country: "AR" },
  { id: "b", tipo: "form_descartado", motivo: "demasiado_rapido_300ms", creado_en: "2026-12-02T18:40:00Z", device: "mobile" },
  { id: "c", tipo: "form_error", motivo: "400: Tenés que aceptar la casilla de autorización para enviar el formulario.", creado_en: "2026-12-02T18:30:00Z" },
];

test("motivos de los envíos rechazados en lenguaje simple", () => {
  assert.match(api.motivoRechazoForm("form_descartado", "campo_trampa_completo"), /campo oculto anti-robots.*autocompletado/);
  assert.match(api.motivoRechazoForm("form_descartado", "sin_interaccion"), /ningún clic, toque ni tecla/);
  assert.match(api.motivoRechazoForm("form_descartado", "demasiado_rapido_300ms"), /300 ms.*menos de 0,8 s/);
  assert.equal(api.motivoRechazoForm("form_error", "400: Revisá el teléfono en “Teléfono”."), "Revisá el teléfono en “Teléfono”. (código 400)");
  assert.equal(api.motivoRechazoForm("form_error", "algo raro"), "algo raro");
  assert.equal(api.motivoRechazoForm("form_error", null), "Sin detalle");
});

test("la sección de envíos rechazados cuenta descartados y con error, y escapa el HTML", () => {
  const h = api.renderRechazadosFormularios(RECH);
  assert.match(h, /Envíos rechazados \(3\)/);
  assert.match(h, /Descartado<\/b> \(2\)/);
  assert.match(h, /Con error<\/b> \(1\)/);
  assert.ok(h.includes("Tenés que aceptar la casilla"));
  const raro = api.renderRechazadosFormularios([{ tipo: "form_error", motivo: "400: <img src=x onerror=alert(1)>", creado_en: "2026-12-02T18:30:00Z" }]);
  assert.ok(!raro.includes("<img src=x"));
});

test("sin rechazados lo dice; si no se pudo cargar avisa sin romper las respuestas; la pantalla la incluye solo si se pide", () => {
  assert.match(api.renderRechazadosFormularios([]), /es lo esperado si todo funciona/);
  assert.match(api.renderRechazadosFormularios(null), /No se pudieron cargar/);
  const f = { desde: "", hasta: "" };
  assert.ok(!api.renderFormularios(FILAS, "", f, 1000).includes("Envíos rechazados"));
  assert.ok(api.renderFormularios(FILAS, "", f, 1000, RECH).includes("Envíos rechazados (3)"));
  assert.ok(api.renderFormularios(FILAS, "", f, 1000, null).includes("No se pudieron cargar"));
});

// ---- Personas (una fila por persona, agrupando los envíos de los formularios) ----
const PF = [
  R("p1", "f_alta", "Sumate a tu barrio", "2026-12-01T10:00:00Z", [{ label: "Barrio", value: "Belgrano" }, { label: "Nombre", value: "Julián Romero" }, { label: "Teléfono", value: "+54 9 11 5555 9054" }, { label: "Email", value: "julian.romero@mail.com" }]),
  R("p2", "f_news", "Pop-up de newsletter", "2026-12-02T10:00:00Z", [{ label: "Email", value: "Julian.Romero@mail.com" }, { label: "Teléfono", value: "11 5555 9054" }]),
  R("p3", "f_news", "Pop-up de newsletter", "2026-11-10T10:00:00Z", [{ label: "Email", value: "sofia@mail.com" }]),
  R("p4", "f_alta", "Sumate a tu barrio", "2026-12-02T12:00:00Z", [{ label: "Barrio", value: "Palermo" }, { label: "Nombre", value: "Martín" }, { label: "Teléfono", value: "abc" }]),
];

test("personas: agrupa por teléfono (aunque cambie el formato) y por email; el resto queda suelto", () => {
  const p = api.personasDeFilas(PF);
  assert.equal(p.length, 3);
  const j = p.find((x) => x.nombre === "Julián Romero");
  assert.equal(j.envios.length, 2);
  assert.equal(j.barrio, "Belgrano");
  assert.equal(j.newsletter, true);
  assert.equal(j.whatsapp, true);
  assert.equal(p.find((x) => x.nombre === "Martín").whatsapp, false);
  assert.equal(p.find((x) => x.email === "sofia@mail.com").newsletter, true);
  assert.deepEqual(api.personasDeFilas(null), []);
});

test("personas: orden por última actividad, resumen y filtros", () => {
  const p = api.personasDeFilas(PF);
  assert.equal(p[0].nombre, "Martín");
  assert.deepEqual(api.resumenPersonas(p, ahora), { total: 3, newsletter: 2, whatsapp: 1, nuevas7: 2 });
  assert.equal(api.filtrarPersonas(p, { barrio: "Palermo" }).length, 1);
  assert.equal(api.filtrarPersonas(p, { q: "SOFIA" }).length, 1);
  assert.equal(api.filtrarPersonas(p, {}).length, 3);
});

test("personas: datos ocultos en la ficha, nombre de reemplazo y CSV seguro", () => {
  assert.equal(api.ocultarMail("julian.romero@mail.com"), "julian.…@…");
  assert.equal(api.ocultarTel("+54 9 11 5555 9054"), "+5491••••9054");
  assert.equal(api.nombreDePersona({ nombre: "", email: "sofia@mail.com" }), "sofia");
  const csv = api.csvPersonas(api.personasDeFilas([R("x", "f", "Alta", "2026-12-02T10:00:00Z", [{ label: "Nombre", value: "=HYPERLINK(1)" }, { label: "Email", value: "a@b.com" }])]));
  assert.ok(csv.includes("'=HYPERLINK(1)"));
});

test("personas: el HTML escapa lo que escribe la gente y muestra la ficha elegida", () => {
  const filas = [R("e1", "f", "Alta", "2026-12-02T10:00:00Z", [{ label: "Nombre", value: "<img src=x onerror=alert(1)>" }, { label: "Email", value: "x@y.com" }])];
  const per = api.personasDeFilas(filas);
  const h = api.renderPersonas(per, { sel: per[0].key });
  assert.ok(!h.includes("<img src=x"));
  assert.ok(h.includes("Línea de tiempo"));
  assert.ok(api.renderPersonas([], {}).includes("Todavía no hay personas"));
});

test("renderFormularios conserva todo lo anterior y suma la sección Personas", () => {
  const h = api.renderFormularios(FILAS, "", { desde: "", hasta: "" }, 1000, []);
  for (const t of ["Respuestas de los formularios de la landing", "Envíos rechazados", "Descargar CSV", "personasBox"]) assert.ok(h.includes(t), t);
});

test("todas las páginas: nombre legible de cada página, con el identificador como respaldo", () => {
  assert.equal(api.nombrePagina("la-escapada"), "La Escapada");
  assert.equal(api.nombrePagina("cortado-home"), "Cortado en Jarrito · Home");
  assert.equal(api.nombrePagina("pagina-nueva"), "pagina-nueva");
  assert.equal(api.nombrePagina(null), "—");
});

test("todas las páginas: la tabla suma la columna Página y el botón Borrar; sin ese modo, la columna no está", () => {
  const f = { desde: "", hasta: "" };
  const con = api.renderFormularios(FILAS.map((x) => ({ ...x, landing: "la-escapada" })), "", f, 1000, undefined, {}, true);
  assert.match(con, /<th>Página<\/th>/);
  assert.match(con, /La Escapada/);
  assert.match(con, /data-form-borrar="1"/);
  assert.match(con, /data-form-alcance="todas"/);
  const sin = api.renderFormularios(FILAS, "", f, 1000, undefined, {}, false);
  assert.doesNotMatch(sin, /<th>Página<\/th>/);
  assert.match(sin, /data-form-borrar="1"/);
});

test("todas las páginas: el CSV agrega la columna Página solo cuando se pide", () => {
  const filas = FILAS.map((x) => ({ ...x, landing: "el-enjambre" }));
  assert.match(api.csvFormularios(filas, true).split(String.fromCharCode(13, 10))[0], /^"Fecha y hora \(AR\)";"Fecha y hora \(UTC\)";"Página";"Formulario"/);
  assert.match(api.csvFormularios(filas).split(String.fromCharCode(13, 10))[0], /^"Fecha y hora \(AR\)";"Fecha y hora \(UTC\)";"Formulario"/);
  assert.match(api.csvFormularios(filas, true).split(String.fromCharCode(13, 10))[1], /;"El Enjambre";/);
});
