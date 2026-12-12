// Pruebas de la configuración del menú del CRM (bloque MENU-CONFIG de public/index.html). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { html } from "./helpers/fuente.mjs";
import * as menu from "../public/app/nucleo/menu.js";
// El almacenamiento del navegador se simula en globalThis.localStorage (los módulos lo leen al llamar).
const conStorage = (storage, fn) => { const antes = globalThis.localStorage; if (storage === undefined) delete globalThis.localStorage; else globalThis.localStorage = storage; menu.olvidarMenuEnMemoria(); try { return fn(menu); } finally { if (antes === undefined) delete globalThis.localStorage; else globalThis.localStorage = antes; } };
const api = menu;

const TABS = [{ key: "overview", label: "Overview" }, { key: "control", label: "Control" }, { key: "crudo", label: "Data <Cruda>" }];
const SUB = { overview: "Panel macro", control: "Métricas", crudo: "Eventos" };

test("orden: lo guardado primero, lo nuevo en su lugar de siempre, sin repetidos ni claves viejas", () => {
  assert.deepEqual(api.ordenarClaves(["a", "b", "c"], []), ["a", "b", "c"]);
  assert.deepEqual(api.ordenarClaves(["a", "b", "c"], ["c", "a"]), ["c", "a", "b"]);
  assert.deepEqual(api.ordenarClaves(["a", "b", "c"], ["c", "c", "zzz", "a"]), ["c", "a", "b"]);
  assert.deepEqual(api.ordenarClaves(["a", "b"], null), ["a", "b"]);
});

test("mover sube o baja un lugar y no se sale de los bordes", () => {
  assert.deepEqual(api.moverClave(["a", "b", "c"], "b", "arriba"), ["b", "a", "c"]);
  assert.deepEqual(api.moverClave(["a", "b", "c"], "b", "abajo"), ["a", "c", "b"]);
  assert.deepEqual(api.moverClave(["a", "b", "c"], "a", "arriba"), ["a", "b", "c"]);
  assert.deepEqual(api.moverClave(["a", "b", "c"], "c", "abajo"), ["a", "b", "c"]);
  assert.deepEqual(api.moverClave(["a", "b", "c"], "b", "raro"), ["a", "b", "c"]);
  assert.deepEqual(api.moverClave(["a", "b"], "x", "arriba"), ["a", "b"]);
});

test("el menú muestra solo las pestañas del rol, en el orden elegido y sin las apagadas", () => {
  const m = { orden: ["crudo", "overview"], ocultas: ["control", "fantasma"] };
  assert.deepEqual(api.tabsDelMenu(TABS, m).map((t) => t.key), ["crudo", "overview"]);
  assert.deepEqual(api.tabsDelMenu(TABS, { orden: [], ocultas: [] }).map((t) => t.key), ["overview", "control", "crudo"]);
  assert.deepEqual(api.tabsDelMenu(TABS, null).map((t) => t.key), ["overview", "control", "crudo"]);
  assert.deepEqual(api.menuNormalizado(TABS, m), { areas: ["inicio", "personas", "comunidades", "crecimiento", "datos"], orden: ["crudo", "overview", "control"], ocultas: ["control"] });
  assert.deepEqual(api.tabsDelMenu(TABS, { orden: [], ocultas: ["overview", "control", "crudo"] }), []);
});

test("menuIgual ignora el orden de las apagadas pero no el de las pestañas", () => {
  assert.ok(api.menuIgual({ orden: ["a", "b"], ocultas: ["x", "y"] }, { orden: ["a", "b"], ocultas: ["y", "x"] }));
  assert.ok(!api.menuIgual({ orden: ["a", "b"], ocultas: [] }, { orden: ["b", "a"], ocultas: [] }));
  assert.ok(!api.menuIgual({ orden: ["a", "b"], ocultas: [] }, { orden: ["a", "b"], ocultas: ["a"] }));
});

test("pantalla: interruptores, ↑↓ deshabilitados en los bordes, Guardar/Descartar solo con cambios, texto escapado", () => {
  const limpio = api.renderMenuConfig(TABS, { orden: [], ocultas: [] }, { orden: [], ocultas: [] }, SUB);
  assert.equal((limpio.match(/role="switch"/g) || []).length, 3);
  assert.equal((limpio.match(/role="switch"[^>]*checked/g) || []).length, 3);
  assert.match(limpio, /id="mcGuardar"\s+disabled/);
  assert.match(limpio, /id="mcDescartar"\s+disabled/);
  assert.match(limpio, /Todo guardado/);
  assert.match(limpio, /aria-label="Subir Overview"[^>]*disabled/);
  assert.match(limpio, /aria-label="Bajar Data &lt;Cruda&gt;"[^>]*disabled/);
  assert.ok(!limpio.includes("<Cruda>"));
  const sucio = api.renderMenuConfig(TABS, { orden: [], ocultas: ["control"] }, { orden: [], ocultas: [] }, SUB);
  assert.match(sucio, /id="mcGuardar"\s*>/);
  assert.match(sucio, /id="mcDescartar"\s*>/);
  assert.match(sucio, /Tenés cambios sin guardar/);
  assert.match(sucio, /<li class="oculta">/);
  assert.equal((sucio.match(/role="switch"[^>]*checked/g) || []).length, 2);
  const guardado = api.renderMenuConfig(TABS, { orden: [], ocultas: [] }, { orden: [], ocultas: [] }, SUB, { mensaje: "Listo, guardamos tu menú." });
  assert.match(guardado, /Listo, guardamos tu menú\./);
});

test("guardar y leer: usa el navegador y, si no deja, la memoria de la sesión", () => {
  const datos = {};
  const almacen = { getItem: (k) => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = v; } };
  conStorage(almacen, (m) => {
    assert.deepEqual(m.leerMenuGuardado(), { areas: [], orden: [], ocultas: [] });
    assert.equal(m.guardarMenuGuardado({ orden: ["b", "a"], ocultas: ["a"] }), true);
    assert.deepEqual(m.leerMenuGuardado(), { areas: [], orden: ["b", "a"], ocultas: ["a"] });
    datos["crm_v2_menu_orden"] = "{no es json";
    assert.deepEqual(m.leerMenuGuardado(), { areas: [], orden: ["b", "a"], ocultas: ["a"] }, "con datos rotos usa lo último guardado en esta sesión");
  });
  conStorage(undefined, (m) => {
    assert.deepEqual(m.leerMenuGuardado(), { areas: [], orden: [], ocultas: [] });
    assert.equal(m.guardarMenuGuardado({ orden: ["z"], ocultas: [] }), false);
    assert.deepEqual(m.leerMenuGuardado(), { areas: [], orden: ["z"], ocultas: [] });
  });
});

test("la barra lateral tiene scroll propio, Configuración queda fija y la pantalla está conectada", () => {
  assert.match(html, /\.navlist\{[^}]*overflow-y:auto/);
  assert.match(html, /\.sidebar\{[^}]*position:sticky[^}]*height:calc\(100vh - 56px\)/);
  assert.match(html, /id="navFijo"/);
  assert.match(html, /⚙ Configuración/);
  assert.match(html, /if \(state\.tab === 'configuracion'\) \{[\s\S]*renderMenuConfig\([\s\S]*wireMenuConfig\(\)/);
  assert.match(html, /agruparMenu\(tabsEnMenu\(\), vigente\(\)\.areas\)/);
  assert.match(html, /state\.tab = tabValida\(state\.tab, tabsVisibles\(\)\)/);
});
