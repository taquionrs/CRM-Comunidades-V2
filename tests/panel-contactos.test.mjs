// Pestaña Contactos (db/059): una fila por persona. Módulo nativo, se importa directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filtrarContactos, resumenContactos, renderContactos, renderListaContactos, csvContactos, POR_PAGINA } from "../public/app/pestanas/contactos.js";
import { TABS, TAB_SUB } from "../public/app/nucleo/tabs.js";
import { tabsVisiblesDe } from "../public/app/nucleo/roles.js";
import { NOVEDADES } from "../public/app/nucleo/novedades.js";

const c = (o = {}) => ({ persona_clave: "1155551234", telefono: "5491155551234", nombre: "Ana Pérez", email: "ana@mail.com", barrio_vive: "Boedo",
  origenes: ["Bot de WhatsApp", "Formulario web", "Lista de miembros"], primer_origen: "Bot de WhatsApp", primera_fecha: "2026-12-01T13:00:00Z", ultima_fecha: "2026-12-05T13:00:00Z",
  registros: 3, comunidad_atribuida: "Boedo", en_grupo: ["Boedo"], ...o });
const FILAS = [c(), c({ persona_clave: "ig:77777", telefono: "ig:77777", nombre: null, email: null, barrio_vive: null, origenes: ["Instagram"], primer_origen: "Instagram", registros: 1, comunidad_atribuida: "Palermo", en_grupo: [] })];
const F = { comunidad: "", desde: "", hasta: "" };
const EST = { busqueda: "", origen: "todos", soloGrupo: false, pagina: 1 };

test("la pestaña está en el menú, es solo de Marketing y tiene subtítulo y novedad", () => {
  assert.ok(TABS.some((t) => t.key === "contactos") && TAB_SUB.contactos);
  assert.ok(tabsVisiblesDe(TABS, { rol: "marketing", admin: false }).some((t) => t.key === "contactos"));
  assert.ok(!tabsVisiblesDe(TABS, { rol: "general", admin: false }).some((t) => t.key === "contactos"));
  assert.ok(NOVEDADES.some((n) => n.ruta === "contactos" && n.marketing === true));
});

test("filtra por texto (sin tildes ni mayúsculas), por origen y por quienes siguen en un grupo", () => {
  assert.equal(filtrarContactos(FILAS, { busqueda: "perez" }).length, 1);
  assert.equal(filtrarContactos(FILAS, { busqueda: "BOEDO" }).length, 1);
  assert.equal(filtrarContactos(FILAS, { busqueda: "ig:77777" }).length, 1);
  assert.equal(filtrarContactos(FILAS, { origen: "Instagram" }).length, 1);
  assert.equal(filtrarContactos(FILAS, { origen: "Formulario web" }).length, 1);
  assert.equal(filtrarContactos(FILAS, { soloGrupo: true }).length, 1);
  assert.equal(filtrarContactos(null, {}).length, 0);
});

test("el resumen cuenta personas, las de más de un origen, las que siguen en un grupo y las que tienen barrio", () => {
  const r = resumenContactos(FILAS);
  assert.deepEqual([r.personas, r.enVarios, r.enGrupo, r.conBarrio], [2, 1, 1, 1]);
  assert.equal(r.porOrigen["Instagram"], 1);
});

test("se dibuja con filtros, un botón por origen, la persona, sus orígenes y el primero; escapa el HTML", () => {
  const h = renderContactos([c({ nombre: "<b>X</b>" }), ...FILAS], [{ id: "c1", nombre: "Boedo" }], F, EST);
  assert.ok(h.includes("Todos (3)") && h.includes('data-cont-origen="Instagram"') && h.includes("Barrio donde vive") && h.includes("Primero: Bot de WhatsApp"));
  assert.ok(h.includes("Sin nombre") && !h.includes("<b>X</b>") && h.includes("&lt;b&gt;X&lt;/b&gt;"));
});

test("sin datos (migración sin aplicar) lo explica; sin personas muestra un aviso", () => {
  assert.ok(renderContactos(null, [], F, EST).includes("db/059"));
  assert.ok(renderListaContactos([], EST).includes("Sin personas en el período"));
  assert.ok(renderListaContactos(FILAS, { ...EST, busqueda: "zzz" }).includes("Nadie coincide"));
});

test("pagina de a 25 y no se pasa de la última página", () => {
  const muchas = Array.from({ length: POR_PAGINA + 3 }, (_, i) => c({ persona_clave: "k" + i, nombre: "P" + i }));
  assert.ok(renderListaContactos(muchas, EST).includes("página 1 de 2"));
  assert.ok(renderListaContactos(muchas, { ...EST, pagina: 9 }).includes("página 2 de 2"));
});

test("el CSV trae una línea por persona con el teléfono protegido para Excel y los orígenes separados por |", () => {
  const csv = csvContactos(FILAS);
  const lineas = csv.trim().split("\r\n");
  assert.equal(lineas.length, 3);
  assert.ok(lineas[1].includes('="5491155551234"') && lineas[1].includes("Bot de WhatsApp | Formulario web | Lista de miembros"));
});

test("en main.js la pestaña pide los datos y los cablea", () => {
  const src = readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  assert.ok(src.includes("state.tab === 'contactos'") && src.includes("wireContactos(filas, () => renderAll())"));
});
