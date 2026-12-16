// Pruebas de lo que muestra el panel según el rol (bloque ROLES de public/index.html). Quien decide es la base
// (db/031, probado en tests/db): esto verifica que el panel no ofrezca pestañas, columnas ni botones que no corresponden.
// Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { html } from "./helpers/fuente.mjs";
import { esMarketingDe, esAdminDe, tabsVisiblesDe } from "../public/app/nucleo/roles.js";
const TABS = [
  { key: "overview" }, { key: "control" }, { key: "atribucion" }, { key: "base_limpia" }, { key: "dedup" }, { key: "crudo" },
];
const api = (acceso) => ({ tabsVisibles: () => tabsVisiblesDe(TABS, acceso), esMarketing: () => esMarketingDe(acceso), esAdmin: () => esAdminDe(acceso) });
const claves = (a) => api(a).tabsVisibles().map((t) => t.key);

test("General ve Overview, Control_Comunidades y Atribución; nada con datos personales", () => {
  assert.deepEqual(claves({ rol: "general", admin: false }), ["overview", "control", "atribucion"]);
});

test("Marketing ve todas las pestañas; Usuarios solo si es administrador", () => {
  assert.deepEqual(claves({ rol: "marketing", admin: false }), ["overview", "control", "atribucion", "base_limpia", "dedup", "crudo"]);
  assert.deepEqual(claves({ rol: "marketing", admin: true }).at(-1), "usuarios");
  assert.deepEqual(claves({ rol: "general", admin: true }), ["overview", "control", "atribucion", "usuarios"]);
});

test("login: cada motivo por el que la función de ingreso puede decir que no tiene su mensaje, también los de Taquion Gluon (db/077)", () => {
  // Los códigos salen de decidirIngreso (supabase/functions/_shared/equipo.mjs) y vuelven al panel como #sso_error=<código>.
  for (const codigo of ["dominio", "sin_alta", "sin_acceso", "sin_verificar"]) assert.match(html, new RegExp(`\\n  ${codigo}: \\(`), codigo);
  assert.ok(html.includes("sin_verificar: () => 'No pudimos verificar tu acceso. Probá en unos minutos.',"));
  assert.match(html, /sin_acceso: \(email\) => `La cuenta \$\{email \|\| ''\} no tiene acceso al CRM\. Los accesos se administran desde Taquion Gluon/);
});

test("sin acceso cargado no se ofrece nada de Marketing ni de administración", () => {
  const a = api(null);
  assert.equal(a.esMarketing(), false);
  assert.equal(a.esAdmin(), false);
});

test("las columnas de plata de Control_Comunidades están marcadas y solo se muestran a Marketing", () => {
  const marcadas = [...html.matchAll(/\{ id:'([a-z_]+)', grupo:'[^']*', fuente:'[^']*', etiqueta:'[^']*', plata:true,/g)].map((m) => m[1]);
  assert.deepEqual(marcadas.sort(), ["costo_clic", "costo_entrada", "costo_lead", "cpc_enlace", "cpl", "cpm_nuevo", "cpmn", "inversion"]);
  assert.match(html, /COLUMNAS_CONTROL\.filter\(c => esMarketing\(\) \|\| !c\.plata\)/);
});

test("los botones y formularios de Marketing no se dibujan para General", () => {
  assert.match(html, /\$\{esMarketing\(\) \? `<button class="btn" id="btnCampanas"/);
  assert.match(html, /\(esMarketing\(\) \? renderComunidadesForm\(filtros \? filtros\.todas : comunidades\) : ''\)/);
  assert.match(html, /\]\.filter\(\(\[, , plata\]\) => esMarketing\(\) \|\| !plata\)\);/);
});
