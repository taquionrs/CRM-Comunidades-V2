// Pruebas de la configuración del menú del CRM (bloque MENU-CONFIG de public/index.html). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8").split(String.fromCharCode(13)).join("");
const bloque = (nombre) => {
  const ini = html.indexOf(`/* ${nombre}:INICIO */`), fin = html.indexOf(`/* ${nombre}:FIN */`);
  assert.ok(ini >= 0 && fin > ini, `no se encontró el bloque ${nombre}`);
  return html.slice(ini, fin);
};
const linea = (prefijo) => { const i = html.indexOf(prefijo); assert.ok(i >= 0, "falta en index.html: " + prefijo); return html.slice(i, html.indexOf("\n", i)); };
const nuevo = (storage) => new Function("localStorage", linea("const esc = ") + "\n" + bloque("MENU-CONFIG") +
  "\nreturn { ordenarClaves, moverClave, menuNormalizado, tabsDelMenu, menuIgual, renderMenuConfig, leerMenuGuardado, guardarMenuGuardado };")(storage);
const api = nuevo(undefined);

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
  assert.deepEqual(api.menuNormalizado(TABS, m), { orden: ["crudo", "overview", "control"], ocultas: ["control"] });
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
  const conStorage = nuevo({ getItem: (k) => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = v; } });
  assert.deepEqual(conStorage.leerMenuGuardado(), { orden: [], ocultas: [] });
  assert.equal(conStorage.guardarMenuGuardado({ orden: ["b", "a"], ocultas: ["a"] }), true);
  assert.deepEqual(conStorage.leerMenuGuardado(), { orden: ["b", "a"], ocultas: ["a"] });
  datos["crm_v2_menu_orden"] = "{no es json";
  assert.deepEqual(conStorage.leerMenuGuardado(), { orden: ["b", "a"], ocultas: ["a"] }, "con datos rotos usa lo último guardado en esta sesión");
  const sinStorage = nuevo(undefined);
  assert.deepEqual(sinStorage.leerMenuGuardado(), { orden: [], ocultas: [] });
  assert.equal(sinStorage.guardarMenuGuardado({ orden: ["z"], ocultas: [] }), false);
  assert.deepEqual(sinStorage.leerMenuGuardado(), { orden: ["z"], ocultas: [] });
});

test("la barra lateral tiene scroll propio, Configuración queda fija y la pantalla está conectada", () => {
  assert.match(html, /\.navlist\{[^}]*overflow-y:auto/);
  assert.match(html, /\.sidebar\{[^}]*position:sticky[^}]*height:100vh/);
  assert.match(html, /id="navFijo"/);
  assert.match(html, /⚙ Configuración/);
  assert.match(html, /if \(state\.tab === 'configuracion'\) \{[\s\S]*renderMenuConfig\([\s\S]*wireMenuConfig\(\)/);
  assert.match(html, /nav\.innerHTML = tabsEnMenu\(\)/);
  assert.match(html, /state\.tab !== 'configuracion' && !tabsVisibles\(\)/);
});
