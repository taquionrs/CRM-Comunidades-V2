// Pruebas de la sección "Campañas" (db/026): estados, agrupación, resumen, filtros y traducción del destino elegido. Se extrae el bloque CAMPANAS de
// public/index.html (el panel no tiene build). Todos los nombres son inventados. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { html } from "./helpers/fuente.mjs";
const ini = html.indexOf("/* CAMPANAS:INICIO */");
const fin = html.indexOf("/* CAMPANAS:FIN */");
assert.ok(ini >= 0 && fin > ini, "no se encontró el bloque CAMPANAS en public/index.html");
const api = new Function(html.slice(ini, fin) +
  "\nreturn { estadoCampana, agruparCampanas, resumenCampanas, filtrarCampanas, valorDestinoCampana, interpretarDestinoCampana, canalCampana, necesitaCanal, resumenCanales, gruposPorClasificar, comunidadSugerida, pasoPrevioCampanas, claveTexto, claveCliente, perteneceAlCliente, filasDelCliente };")();

const fila = (campana, adset, gasto, reglaId = null, cuenta = null, comunidad = null, cliente = null) => ({
  campana, adset, gasto, conversaciones: 1, clics: 10, impresiones: 100, desde: "2026-10-01", hasta: "2026-10-10",
  regla_id: reglaId, cuenta, comunidad_id: comunidad, cliente_id: cliente, alcance: reglaId ? "conjunto" : null,
});
const FILAS = [
  fila("CAMP_A", "A_BOEDO", 100, "r1", true, "c-boedo", "cli-1"),
  fila("CAMP_A", "A_PALERMO", 200, "r2", true, "c-palermo", "cli-1"),
  fila("CAMP_B", "B_POST", 5000, "r3", false, "c-general", "cli-1"),
  fila("CAMP_B", "B_DARK", 3000, "r3", false, "c-general", "cli-1"),
  fila("CAMP_NUEVA", "", 50),
  fila("CAMP_OTRO", "X", 700),
];

test("estado: una campaña nueva sin regla es 'sin asignar' (no suma); con regla depende de la marca cuenta", () => {
  assert.equal(api.estadoCampana(fila("N", "", 1)), "sin_asignar");
  assert.equal(api.estadoCampana(fila("N", "", 1, "r", true, "c", "k")), "cuenta");
  assert.equal(api.estadoCampana(fila("N", "", 1, "r", false, "c", "k")), "no_cuenta");
});

test("agrupar: junta los conjuntos por campaña, suma el gasto y ordena de mayor a menor", () => {
  const g = api.agruparCampanas(FILAS);
  assert.deepEqual(g.map((x) => x.campana), ["CAMP_B", "CAMP_OTRO", "CAMP_A", "CAMP_NUEVA"]);
  assert.equal(g[0].gasto, 8000);
  assert.equal(g[2].gasto, 300);
  assert.equal(g[0].filas.length, 2);
});

test("agrupar: el estado del grupo es 'mixto' si sus conjuntos no coinciden en estado o destino", () => {
  const g = Object.fromEntries(api.agruparCampanas(FILAS).map((x) => [x.campana, x.estado]));
  assert.equal(g.CAMP_B, "no_cuenta");      // ambos conjuntos no cuentan
  assert.equal(g.CAMP_A, "mixto");          // Boedo y Palermo: mismo estado pero comunidades distintas
  assert.equal(g.CAMP_NUEVA, "sin_asignar");
  const mixto = api.agruparCampanas([fila("M", "a", 1, "r", true, "c", "k"), fila("M", "b", 1)]);
  assert.equal(mixto[0].estado, "mixto");
});

test("resumen: cuenta conjuntos y gasto por estado, y el total", () => {
  const r = api.resumenCampanas(FILAS);
  assert.deepEqual(r.cuenta, { n: 2, gasto: 300 });
  assert.deepEqual(r.no_cuenta, { n: 2, gasto: 8000 });
  assert.deepEqual(r.sin_asignar, { n: 2, gasto: 750 });
  assert.deepEqual(r.total, { n: 6, gasto: 9050 });
});

test("filtros: por estado, por cliente ('sin' = sin asignar) y por texto sin importar tildes ni mayúsculas", () => {
  const g = api.agruparCampanas(FILAS);
  const nombres = (x) => x.map((y) => y.campana).sort();
  assert.deepEqual(nombres(api.filtrarCampanas(g, { estado: "sin_asignar" })), ["CAMP_NUEVA", "CAMP_OTRO"]);
  assert.deepEqual(nombres(api.filtrarCampanas(g, { cliente: "sin" })), ["CAMP_NUEVA", "CAMP_OTRO"]);
  assert.deepEqual(nombres(api.filtrarCampanas(g, { cliente: "cli-1" })), ["CAMP_A", "CAMP_B"]);
  assert.deepEqual(nombres(api.filtrarCampanas(g, { texto: "palermo" })), ["CAMP_A"]);
  assert.deepEqual(nombres(api.filtrarCampanas(g, { texto: "  CAMP_nueva " })), ["CAMP_NUEVA"]);
  // el filtro de estado deja solo los conjuntos que lo cumplen dentro de cada campaña
  const soloCuentan = api.filtrarCampanas(g, { estado: "cuenta" });
  assert.deepEqual(soloCuentan.map((x) => x.filas.length), [2]);
});

test("destino: el valor del selector se traduce a la acción que se guarda", () => {
  assert.deepEqual(api.interpretarDestinoCampana("sin"), { accion: "sin_asignar", comunidad: null });
  assert.deepEqual(api.interpretarDestinoCampana("no"), { accion: "no_cuenta", comunidad: null });
  assert.deepEqual(api.interpretarDestinoCampana("c:abc-123"), { accion: "cuenta", comunidad: "abc-123", canal: "manychat" });
  assert.equal(api.interpretarDestinoCampana(""), null);      // "Mixto" no es una acción
  assert.equal(api.interpretarDestinoCampana("c:"), null);
  assert.equal(api.interpretarDestinoCampana(undefined), null);
});

test("destino: el valor mostrado para cada fila es coherente con su estado", () => {
  assert.equal(api.valorDestinoCampana(fila("N", "", 1)), "sin");
  assert.equal(api.valorDestinoCampana(fila("N", "", 1, "r", false, "c", "k")), "no");
  assert.equal(api.valorDestinoCampana(fila("N", "", 1, "r", true, "c-x", "k")), "c:c-x");
});

// ---- Campañas por cliente y campaña global
const CORTADO = { id: "cli-cortado", nombre: "Cortado en Jarrito", slug: "cortado-en-jarrito" };
const TUP = { id: "cli-tup", nombre: "Todo un País", slug: "todo-un-pais" };

test("cliente: una campaña es de un cliente si lo nombra (sin importar mayúsculas, guiones bajos ni tildes)", () => {
  assert.ok(api.perteneceAlCliente(fila("TQN_AON_META_CON_LEADS_MANUAL_CORTADO_EN_JARRITO_INSTAGRAM", "", 1), CORTADO));
  assert.ok(api.perteneceAlCliente(fila("TQN_AON_META_CON_LEADS_MANUAL_COMUNIDADES_TODO_UN_PAÍS", "", 1), TUP));
  assert.ok(!api.perteneceAlCliente(fila("TQN_AON_META_CON_LEADS_MANUAL_COMUNIDADES_TODO_UN_PAÍS", "", 1), CORTADO));
  assert.ok(!api.perteneceAlCliente(fila("TQN_META_TRAFICO_REGISTROS_MANUAL_CAMPOS_BOCA", "", 1), CORTADO));
  assert.ok(!api.perteneceAlCliente(fila("TQN_META_TRAFICO_REGISTROS_MANUAL_CAMPOS_BOCA", "", 1), TUP));
});

test("cliente: una campaña que no nombra al cliente pero ya tiene una regla suya se sigue mostrando", () => {
  assert.ok(api.perteneceAlCliente(fila("CAMPAÑA_SIN_NOMBRE_DEL_CLIENTE", "", 1, "r", true, "c-1", "cli-cortado"), CORTADO));
  assert.ok(!api.perteneceAlCliente(fila("CAMPAÑA_SIN_NOMBRE_DEL_CLIENTE", "", 1, "r", true, "c-1", "cli-tup"), CORTADO));
});

test("cliente: no confunde nombres parecidos y, sin cliente elegido, muestra todo", () => {
  assert.ok(!api.perteneceAlCliente(fila("CAMPAÑA_CORTADO_EN_JARRITOS_EXTRA", "", 1), CORTADO));   // otra palabra: no es el mismo nombre
  const filas = [fila("X_CORTADO_EN_JARRITO_Y", "", 1), fila("OTRA", "", 1)];
  assert.equal(api.filasDelCliente(filas, CORTADO).length, 1);
  assert.equal(api.filasDelCliente(filas, null).length, 2);
  assert.deepEqual(api.filasDelCliente(undefined, CORTADO), []);
});

test("el modal arranca en el cliente elegido, ofrece solo sus comunidades y avisa que (general) es una comunidad real", () => {
  assert.match(html, /cliente = state\.clienteId \|\| ''/);
  assert.match(html, /filasDelCliente\(filas, clienteElegido\)/);
  assert.match(html, /<b>No las asignes a "\(general\)"<\/b>: esa es una comunidad real/);
  assert.doesNotMatch(html, /Global · '/);   // la (general) NO es un destino "global": es el grupo y el bot de cada cliente
  assert.doesNotMatch(html, /esComunidadGeneral/);
});

// ---- Campañas globales del cliente (db/034)
test("destino global: una regla que cuenta sin comunidad es 'Global · cliente' y se traduce a la acción cuenta_global", () => {
  const global = fila("CAMP_G", "", 10, "r9", true, null, "cli-cortado");
  assert.equal(api.valorDestinoCampana(global), "g:cli-cortado");
  assert.deepEqual(api.interpretarDestinoCampana("g:cli-cortado"), { accion: "cuenta_global", comunidad: null, cliente: "cli-cortado", canal: "manychat" });
  assert.equal(api.interpretarDestinoCampana("g:"), null);
  // lo de siempre no cambia
  assert.equal(api.valorDestinoCampana(fila("CAMP_C", "", 10, "r8", true, "c-boedo", "cli-1")), "c:c-boedo");
  assert.deepEqual(api.interpretarDestinoCampana("c:c-boedo"), { accion: "cuenta", comunidad: "c-boedo", canal: "manychat" });
});

test("el modal ofrece 'Global · cliente (sin comunidad)' y manda el cliente al guardar; nunca apunta a '(general)'", () => {
  assert.match(html, /Global · \$\{esc\(c\.nombre\)\} \(sin comunidad\)/);
  assert.match(html, /Solo si apunta a una comunidad ·/);
  assert.match(html, /p_cliente: accion\.cliente \|\| null/);
  assert.match(html, /<b>No las asignes a "\(general\)"<\/b>/);
});

// ---- Campañas con ManyChat / sin ManyChat (db/082)
const conCanal = (f, canal) => ({ ...f, canal });
test("canal: solo lo que cuenta tiene canal; sin marca es 'sin clasificar' y lo que no cuenta o no tiene regla no se clasifica", () => {
  assert.equal(api.canalCampana(conCanal(fila("A", "x", 1, "r", true, "c", "k"), "manychat")), "manychat");
  assert.equal(api.canalCampana(conCanal(fila("A", "x", 1, "r", true, null, "k"), "sin_manychat")), "sin_manychat");
  assert.equal(api.canalCampana(fila("A", "x", 1, "r", true, "c", "k")), "sin_clasificar");     // ya contaba, nadie dijo el canal (INTE hoy)
  assert.equal(api.canalCampana(fila("A", "x", 1, "r", false, "c", "k")), null);                  // no cuenta
  assert.equal(api.canalCampana(fila("A", "x", 1)), null);                                       // sin asignar: todavía no hay regla
});
test("necesita decisión: las nuevas y las que cuentan sin canal; no las que no cuentan ni las ya clasificadas", () => {
  assert.equal(api.necesitaCanal(fila("N", "", 1)), true);
  assert.equal(api.necesitaCanal(fila("A", "x", 1, "r", true, "c", "k")), true);
  assert.equal(api.necesitaCanal(conCanal(fila("A", "x", 1, "r", true, "c", "k"), "manychat")), false);
  assert.equal(api.necesitaCanal(fila("A", "x", 1, "r", false, "c", "k")), false);
});
test("destino sin ManyChat: 's:cliente' se guarda como campaña global con canal sin_manychat y vuelve a leerse igual", () => {
  const sin = conCanal(fila("INTE", "", 10, "r", true, null, "cli-cortado"), "sin_manychat");
  assert.equal(api.valorDestinoCampana(sin), "s:cli-cortado");
  assert.deepEqual(api.interpretarDestinoCampana("s:cli-cortado"), { accion: "cuenta_global", comunidad: null, cliente: "cli-cortado", canal: "sin_manychat" });
  assert.equal(api.interpretarDestinoCampana("s:"), null);
  assert.equal(api.valorDestinoCampana(conCanal(fila("G", "", 10, "r", true, null, "cli-cortado"), "manychat")), "g:cli-cortado");
});
test("resumen por canal cuenta por conjunto, separa lo que espera decisión y deja afuera lo que no cuenta", () => {
  const filas = [conCanal(fila("A", "1", 100, "r1", true, "c1", "k"), "manychat"), conCanal(fila("A", "2", 50, "r2", true, "c2", "k"), "manychat"),
    conCanal(fila("I", "p", 4000, "r3", true, null, "k"), "sin_manychat"), fila("V", "x", 700, "r4", true, "c-g", "k"), fila("N", "", 30), fila("X", "y", 9, "r5", false, "c", "k")];
  const r = api.resumenCanales(filas);
  assert.deepEqual(r.manychat, { n: 2, gasto: 150 });
  assert.deepEqual(r.sin_manychat, { n: 1, gasto: 4000 });
  assert.deepEqual(r.sin_clasificar, { n: 2, gasto: 730 });   // la que cuenta sin canal + la nueva
  assert.deepEqual(api.gruposPorClasificar(api.agruparCampanas(filas)).map((g) => g.campana).sort(), ["N", "V"]);
});
test("paso previo: cuántas campañas hay por canal y cuántas esperan decisión", () => {
  const filas = [conCanal(fila("CAMP_CORTADO_A", "1", 100, "r1", true, "c1", "cli-c"), "manychat"), conCanal(fila("CAMP_CORTADO_I", "p", 4000, "r3", true, null, "cli-c"), "sin_manychat"),
    fila("CAMP_CORTADO_V", "x", 700, "r4", true, "c-g", "cli-c"), fila("CAMP_CORTADO_N", "", 30)];
  assert.deepEqual(api.pasoPrevioCampanas(filas, { id: "cli-c", nombre: "Cortado", slug: "cortado" }), { conManychat: 1, sinManychat: 1, porClasificar: 2 });
});
test("comunidad sugerida por el nombre del conjunto: ignora palabras que no distinguen", () => {
  const coms = [{ id: "b", nombre: "Boedo" }, { id: "d", nombre: "Villa Devoto" }, { id: "p", nombre: "Palermo" }, { id: "g", nombre: "Cortado en Jarrito (general)" }];
  assert.equal(api.comunidadSugerida("TQN_BOEDO_AON", coms), "b");
  assert.equal(api.comunidadSugerida("DEVOTO 25-45", coms), "d");
  assert.equal(api.comunidadSugerida("Palermo", coms), "p");
  assert.equal(api.comunidadSugerida("POST", coms), "");
  assert.equal(api.comunidadSugerida("Cortado en Jarrito", coms), "");   // 'cortado' y 'jarrito' no distinguen una comunidad
});
