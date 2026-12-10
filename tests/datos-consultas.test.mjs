// Capa de datos (public/app/datos): módulos nativos, se importan directo. Sin configuración de Supabase el cliente es null. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import * as consultas from "../public/app/datos/consultas.js";
import { supabase } from "../public/app/datos/cliente.js";
import { state } from "../public/app/nucleo/estado.js";

test("sin configuración no hay cliente de Supabase (el panel muestra el aviso de configuración)", () => {
  assert.equal(supabase, null);
});

test("la capa de datos expone una función por consulta que usa el panel", () => {
  for (const n of ["loadKpisMacro", "loadComunidadesRango", "loadGlobalCliente", "loadEntradasFlow", "loadSinClasificar", "loadCrr", "loadAcciones",
    "loadFrescura", "loadMiembrosNuevosSemana", "loadComunidades", "crearComunidad", "actualizarComunidad", "loadBaseLimpia", "loadEventoDeduplicado", "loadEventoCrudo", "loadIntentosRechazados"])
    assert.equal(typeof consultas[n], "function", n);
  assert.equal(consultas.LIMITE_CRUDO, 200);
});

test("loadAcciones no consulta nada si el rol no es Marketing", async () => {
  state.acceso = { rol: "general", admin: false };
  assert.equal(await consultas.loadAcciones(), null);   // con supabase null explotaría si intentara consultar
  state.acceso = null;
});
