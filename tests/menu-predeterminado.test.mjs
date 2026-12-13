// Menú por área y predeterminado del equipo (db/072). Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as menu from "../public/app/nucleo/menu.js";
import { areasEnOrden, agruparMenu } from "../public/app/nucleo/areas.js";
import { html } from "./helpers/fuente.mjs";

const sql = fs.readFileSync(new URL("../db/072_menu_predeterminado.sql", import.meta.url), "utf8");
const conStorage = (storage, fn) => { const antes = globalThis.localStorage; if (storage === undefined) delete globalThis.localStorage; else globalThis.localStorage = storage; menu.olvidarMenuEnMemoria(); try { return fn(); } finally { if (antes === undefined) delete globalThis.localStorage; else globalThis.localStorage = antes; } };
const memStorage = (ini = {}) => { const m = { ...ini }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
const TABS = ["overview", "resumen", "contactos", "formularios", "cruces", "base_limpia", "control", "mapa", "encuentros", "atribucion", "ingresos", "crudo", "dedup", "integraciones"].map((key) => ({ key, label: key }));
const SUB = Object.fromEntries(TABS.map((t) => [t.key, ""]));

test("las áreas se pueden reordenar y las que no figuran quedan después, en su lugar de siempre", () => {
  assert.deepEqual(areasEnOrden(["datos", "inicio"]).map((a) => a.key), ["datos", "inicio", "personas", "comunidades", "crecimiento"]);
  assert.deepEqual(areasEnOrden(["zzz", "inicio", "inicio"]).map((a) => a.key), ["inicio", "personas", "comunidades", "crecimiento", "datos"]);
  const g = agruparMenu(TABS, ["crecimiento", "inicio"]);
  assert.deepEqual(g.map((x) => x.key), ["crecimiento", "inicio", "personas", "comunidades", "datos"]);
});
test("mover una pantalla la intercambia solo con la vecina de su área", () => {
  const orden = TABS.map((t) => t.key);
  // contactos y formularios son vecinas en Personas; resumen (Inicio) queda en su lugar
  const sube = menu.moverClaveEnArea(orden, "formularios", "arriba");
  assert.deepEqual(sube.slice(0, 5), ["overview", "resumen", "formularios", "contactos", "cruces"]);
  assert.deepEqual(menu.moverClaveEnArea(orden, "contactos", "arriba"), orden, "es la primera de su área");
  assert.deepEqual(menu.moverClaveEnArea(orden, "overview", "abajo").slice(0, 2), ["resumen", "overview"]);
  assert.deepEqual(menu.moverClaveEnArea(orden, "mapa", "raro"), orden);
  assert.deepEqual(menu.moverClaveEnArea(orden, "no_existe", "arriba"), orden);
  // con pantallas de otras áreas mezcladas en la lista, igual salta a la vecina del mismo área
  const mezclado = ["contactos", "overview", "formularios", "resumen"];
  assert.deepEqual(menu.moverClaveEnArea(mezclado, "formularios", "arriba"), ["formularios", "overview", "contactos", "resumen"]);
});
test("mover un área la cambia de lugar y no se sale de los bordes", () => {
  assert.deepEqual(menu.moverArea([], "personas", "arriba").slice(0, 3), ["personas", "inicio", "comunidades"]);
  assert.deepEqual(menu.moverArea([], "inicio", "arriba").slice(0, 2), ["inicio", "personas"]);
  assert.deepEqual(menu.moverArea([], "datos", "abajo").slice(-2), ["crecimiento", "datos"]);
});
test("el menú que vale: el propio si lo armó, si no el del equipo, si no el de siempre", () => {
  const equipo = { areas: ["datos"], orden: ["crudo"], ocultas: ["mapa"] };
  conStorage(memStorage(), () => {
    assert.equal(menu.hayMenuPersonal(), false);
    assert.deepEqual(menu.menuVigente(equipo), equipo);
    assert.deepEqual(menu.menuVigente(null), { areas: [], orden: [], ocultas: [] });
    menu.guardarMenuGuardado({ areas: ["personas"], orden: ["cruces"], ocultas: [] });
    assert.equal(menu.hayMenuPersonal(), true);
    assert.deepEqual(menu.menuVigente(equipo), { areas: ["personas"], orden: ["cruces"], ocultas: [] });
    menu.borrarMenuPersonal();
    assert.equal(menu.hayMenuPersonal(), false);
    assert.deepEqual(menu.menuVigente(equipo), equipo);
  });
  // quien ya tenía el menú guardado antes de que existieran las áreas (sin la clave de áreas) lo conserva
  conStorage(memStorage({ crm_v2_menu_orden: '["b","a"]', crm_v2_menu_ocultas: "[]" }), () => {
    assert.equal(menu.hayMenuPersonal(), true);
    assert.deepEqual(menu.menuVigente(equipo), { areas: [], orden: ["b", "a"], ocultas: [] });
  });
});
test("la pantalla agrupa por área, con ↑↓ por área y ← → entre áreas", () => {
  const b = menu.menuNormalizado(TABS, { areas: ["personas"], orden: [], ocultas: [] });
  const h = menu.renderMenuConfig(TABS, b, b, SUB, {});
  assert.equal((h.match(/class="menu-cfg-area"/g) || []).length, 5);
  assert.ok(h.indexOf('aria-label="Personas"') < h.indexOf('aria-label="Inicio"'), "Personas va primero");
  assert.match(h, /aria-label="Mover el área Personas a la izquierda"[^>]*disabled/);
  assert.match(h, /aria-label="Subir contactos"[^>]*disabled/, "contactos es la primera de Personas");
  assert.doesNotMatch(h, /aria-label="Subir formularios"[^>]*disabled/);
  assert.doesNotMatch(h, /id="mcEquipoGuardar"/, "el bloque del equipo es solo para administradores");
});
test("administradores ven guardar/quitar el predeterminado; todos ven si hay uno y quién lo guardó", () => {
  const b = menu.menuNormalizado(TABS, null);
  const admin = menu.renderMenuConfig(TABS, b, b, SUB, { admin: true, equipo: null });
  assert.match(admin, /id="mcEquipoGuardar"/);
  assert.match(admin, /id="mcEquipoQuitar"\s+data-mc-foco="mcEquipoQuitar"\s+disabled/);
  assert.match(admin, /Todavía no hay un menú predeterminado/);
  const con = menu.renderMenuConfig(TABS, b, b, SUB, { admin: true, equipo: { actualizado_por: "juan <b>", actualizado_en: "2026-12-12T10:00:00Z" }, hayPersonal: true });
  assert.match(con, /El equipo tiene un menú predeterminado \(lo guardó juan &lt;b&gt; el /);
  assert.match(con, /Vos armaste el tuyo/);
  assert.match(con, /id="mcUsarEquipo"/);
  assert.doesNotMatch(con, /id="mcEquipoQuitar"[^>]*disabled/);
  const comun = menu.renderMenuConfig(TABS, b, b, SUB, { equipo: {}, hayPersonal: false });
  assert.doesNotMatch(comun, /mcEquipoGuardar|mcUsarEquipo/);
  assert.match(comun, /Estás viendo ese/);
});
test("main.js conecta el predeterminado: se carga una vez, abre en la última pantalla (o en la primera visible) y guarda con la función de admin", () => {
  assert.match(html, /supabase\.rpc\('menu_predeterminado'\)/);
  assert.match(html, /supabase\.rpc\('guardar_menu_predeterminado', \{ p_config: \{ areas: cfg\.areas, orden: cfg\.orden, ocultas: cfg\.ocultas \} \}\)/);
  assert.match(html, /supabase\.rpc\('guardar_menu_predeterminado', \{ p_config: null \}\)/);
  assert.match(html, /await cargarMenuPredeterminado\(\);[^]*?const primera = \(gruposMenu\(\)/);
  assert.match(html, /Falta aplicar la migración db\/072/);
});
test("la migración 072: tabla de una sola fila, lectura para usuarios del CRM y escritura solo de administradores", () => {
  assert.match(sql, /create table if not exists crm_comunidades_v2\.menu_predeterminado/);
  assert.match(sql, /id\s+boolean primary key default true check \(id\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on crm_comunidades_v2\.menu_predeterminado from anon, authenticated/);
  assert.match(sql, /es_usuario_crm\(\)/);
  assert.match(sql, /_exigir_admin_crm\(\)/);
  assert.match(sql, /\^\[a-z_\]\{1,40\}\$/);
  assert.match(sql, /grant execute on function crm_comunidades_v2\.guardar_menu_predeterminado\(jsonb\) to authenticated, service_role/);
  assert.doesNotMatch(sql, /grant[^;]*to anon/i);
});
