// Pestaña Ingresos (db/071): sponsors por barrio. Módulos nativos, se importan directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderIngresos, totalesMensuales, activoDe, proximoDe, leerFormulario, dinero, precioTexto, vigenciaTexto, INCLUYE } from "../public/app/pestanas/ingresos.js";
import { TABS, TAB_SUB } from "../public/app/nucleo/tabs.js";
import { tabsVisiblesDe } from "../public/app/nucleo/roles.js";
import { NOVEDADES } from "../public/app/nucleo/novedades.js";

const BARRIOS = [{ id: "b", nombre: "Boedo", miembros: 51 }, { id: "p", nombre: "Palermo", miembros: 43 }, { id: "d", nombre: "Villa <Devoto>", miembros: 56 }];
const S = (o) => ({ id: "s1", marca: "Café Molienda", comunidad_id: "b", barrio: "Boedo", precio_mensual: 150, moneda: "USD", desde: "2026-12-01", hasta: null, incluye: ["portada", "newsletter"], notas: "", creado_por: "x", estado: "activo", ...o });
const R = { hoy: "2026-12-11", barrios: BARRIOS, sponsors: [S(), S({ id: "s2", marca: "Pizzería <b>", comunidad_id: "p", barrio: "Palermo", precio_mensual: 50000, moneda: "ARS", estado: "activo", notas: "Pizzas" }),
  S({ id: "s3", marca: "Antes", comunidad_id: "b", estado: "vencido", desde: "2026-01-01", hasta: "2026-06-30" }), S({ id: "s4", marca: "Después", comunidad_id: "d", barrio: "Villa <Devoto>", estado: "proximo", desde: "2027-01-01" })] };

test("la pestaña está en el menú solo para Marketing, con subtítulo, novedad y conectada en main.js", () => {
  assert.ok(TABS.some((t) => t.key === "ingresos") && TAB_SUB.ingresos);
  assert.ok(tabsVisiblesDe(TABS, { rol: "marketing", admin: false }).some((t) => t.key === "ingresos"));
  assert.ok(!tabsVisiblesDe(TABS, { rol: "general", admin: false }).some((t) => t.key === "ingresos"));
  assert.ok(NOVEDADES.some((n) => n.ruta === "ingresos" && n.marketing === true));
  const src = readFileSync(new URL("../public/app/main.js", import.meta.url), "utf8");
  assert.ok(src.includes("state.tab === 'ingresos'") && src.includes("wireIngresos(ingresos"));
});

test("totales por moneda solo de los activos (sin convertir), y activo/próximo por barrio", () => {
  assert.deepEqual(totalesMensuales(R.sponsors), { USD: 150, ARS: 50000 });
  assert.deepEqual(totalesMensuales([]), {});
  assert.equal(activoDe(R.sponsors, "b").marca, "Café Molienda");
  assert.equal(activoDe(R.sponsors, "d"), null);
  assert.equal(proximoDe(R.sponsors, "d").marca, "Después");
  assert.equal(dinero(150, "USD"), "USD 150");
  assert.equal(precioTexto(S({ precio_mensual: 50000, moneda: "ARS" })), "$ 50.000 por mes");
  assert.equal(vigenciaTexto(S()), "desde 01/12/2026, sin fecha de fin");
  assert.equal(vigenciaTexto(S({ hasta: "2026-12-31" })), "desde 01/12/2026 hasta 31/12/2026");
});

test("se dibuja con los números, los barrios libres, los próximos y anteriores, y todo escapado", () => {
  const h = renderIngresos(R, null);
  for (const t of ["Sponsors activos hoy", "2 de 3", "Barrios con sponsor", "USD 150", "$ 50.000", "Café Molienda", "Libre", "Próximo: Después", "Próximos y anteriores", "Vencido", "Pizzas", "data-ing-editar", "data-ing-borrar", "data-ing-nuevo=\"d\""]) assert.ok(h.includes(t), t);
  assert.ok(h.includes("Pizzería &lt;b&gt;") && !h.includes("Pizzería <b>") && h.includes("Villa &lt;Devoto&gt;"));
  assert.ok(!h.includes('id="ingForm"'));                                    // sin editar, no hay formulario
});

test("sin sponsors lo dice, sin datos explica qué falta y sin barrios lo aclara", () => {
  const vacio = renderIngresos({ hoy: "2026-12-11", barrios: BARRIOS, sponsors: [] }, null);
  assert.ok(vacio.includes("Todavía no hay sponsors cargados") && vacio.includes("Libre") && vacio.includes("0 de 3") && !vacio.includes("Próximos y anteriores"));
  assert.ok(renderIngresos(null, null).includes("db/071"));
  assert.ok(renderIngresos({ hoy: "2026-12-11", barrios: [], sponsors: [] }, null).includes("Todavía no hay grupos"));
});

test("el formulario trae el barrio elegido al cargar, y los datos del sponsor al editar", () => {
  const nuevo = renderIngresos(R, { id: null, comunidad: "d" });
  assert.ok(nuevo.includes("Cargar un sponsor") && nuevo.includes('<option value="d" selected>') && nuevo.includes('value="2026-12-11"') && nuevo.includes("Guardar sponsor"));
  assert.equal((nuevo.match(/name="ingIncluye"[^>]*checked/g) || []).length, 3);
  const edit = renderIngresos(R, { id: "s2" });
  assert.ok(edit.includes("Editar sponsor") && edit.includes('value="50000"') && edit.includes('<option value="ARS" selected>') && edit.includes("Guardar cambios") && edit.includes('value="Pizzas"'));
  assert.ok(edit.includes("Pizzería &lt;b&gt;"));
});

test("lo escrito se valida antes de mandarlo", () => {
  const base = { marca: " Café ", comunidad: "b", precio: "150,5", moneda: "USD", desde: "2026-12-01", hasta: "", incluye: ["portada", "radio"], notas: " hola " };
  assert.deepEqual(leerFormulario(base).datos, { marca: "Café", comunidad: "b", precio: 150.5, moneda: "USD", desde: "2026-12-01", hasta: null, incluye: ["portada"], notas: "hola" });
  for (const [cambio, re] of [[{ marca: " " }, /marca/], [{ comunidad: "" }, /barrio/], [{ precio: "" }, /precio/], [{ precio: "-3" }, /precio/], [{ precio: "abc" }, /precio/], [{ moneda: "EUR" }, /moneda/], [{ desde: "" }, /desde/], [{ hasta: "2026-11-01" }, /anterior/]])
    assert.match(leerFormulario({ ...base, ...cambio }).error, re);
  assert.equal(leerFormulario({ ...base, precio: "0" }).datos.precio, 0);       // un sponsor sin costo (canje) es válido
  assert.equal(INCLUYE.length, 3);
});

test("guardar y borrar llaman a las funciones de la base, con confirmación para borrar", () => {
  const src = readFileSync(new URL("../public/app/pestanas/ingresos.js", import.meta.url), "utf8");
  assert.ok(src.includes("rpc('sponsors_cliente'") && src.includes("rpc('guardar_sponsor'") && src.includes("rpc('borrar_sponsor'") && src.includes("confirm("));
});
