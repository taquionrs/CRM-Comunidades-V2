// Humo de las pestañas movidas a módulos (PR 8): se dibujan con datos de ejemplo sin errores de nombres sueltos y con lo esperado a la vista.
import test from "node:test";
import assert from "node:assert/strict";
import { renderBaseLimpia } from "../public/app/pestanas/base-limpia.js";
import { renderDedup } from "../public/app/pestanas/dedup.js";
import { renderCrudo, renderRepetidos, construirCsv } from "../public/app/pestanas/crudo.js";
import { renderUsuarios } from "../public/app/pestanas/usuarios.js";
import { state } from "../public/app/nucleo/estado.js";

const COMS = [{ id: "c1", nombre: "Boedo", miembros_finales: 51 }];
const F = { comunidad: "", desde: "", hasta: "" };

test("Base_Limpia se dibuja: contacto, comunidad y paginación", () => {
  const h = renderBaseLimpia([{ phone_id: "5491100000000", nombre: "Ana <b>", email: "a@b.com", comunidad_atribuida: "Boedo", fecha_primer_contacto: "2026-12-01T10:00:00Z", etiquetas: ["x"], estado: "activo" }], COMS, { busqueda: "", pagina: 1 }, 1, F);
  assert.ok(h.includes("Usuarios nominados") && h.includes("5491100000000") && h.includes("WhatsApp") && h.includes("página 1 de 1"));
  assert.ok(!h.includes("Ana <b>") && h.includes("Ana &lt;b&gt;"));
});

test("Data_Deduplicada se dibuja, con y sin filas", () => {
  const h = renderDedup([{ telefono_id: "ig:123", comunidad_atribuida_id: "c1", fecha_primer_contacto: "2026-12-01T10:00:00Z" }], new Map([["c1", "Boedo"]]), 1, F, COMS);
  assert.ok(h.includes("Primer evento por teléfono") && h.includes("Instagram") && h.includes("Boedo"));
  assert.ok(renderDedup([], new Map(), 0, F, COMS).includes("Sin eventos todavía."));
});

test("Data_Cruda se dibuja: aceptados, rechazados, sin clasificar, aviso de límite y planilla", () => {
  const ev = [{ id: "e1", recibido_en: "2026-12-01T10:00:00Z", telefono_id: "5491100000000", comunidad_id: "c1", payload: { contact: { name: "Ana" }, community_id: "c1" } }];
  const intentos = [{ creado_en: "2026-12-01T11:00:00Z", estado: 400, telefono_id: "ig:9", motivo: "falta algo", payload: { contact: { ig_username: "ana" } } }];
  const sin = [{ recibido_en: "2026-12-01T12:00:00Z", telefono_id: "5491100000001", mensaje: "hola", payload: null }];
  const h = renderCrudo(ev, intentos, new Map([["c1", "Boedo"]]), "todos", new Map([["e1", { estado: "registrado" }]]), sin);
  for (const t of ["Registro de eventos recibidos de ManyChat", "Aceptado", "Rechazado 400", "Sin clasificar", "@ana", "Registrado", "Todos (3)"]) assert.ok(h.includes(t), t);
  assert.ok(!h.includes("llegó al límite"));
  const lleno = Array.from({ length: 200 }, (_, i) => ({ ...ev[0], id: "x" + i }));
  assert.ok(renderCrudo(lleno, [], new Map(), "todos").includes("Aceptados: llegó al límite de 200 filas"));
  assert.match(construirCsv(ev, intentos, new Map([["c1", "Boedo"]]), ";"), /"Aceptado";"200";"WhatsApp"/);
});

test("Contactos repetidos se dibuja y avisa si no se pudo cargar", () => {
  assert.ok(renderRepetidos(null, COMS, { tipo: "todos" }).includes("No se pudo cargar"));
  const h = renderRepetidos({ resumen: { contactos_repetidos: 1, contactos: 5, registros_de_mas: 1, misma_comunidad: 1, varias_comunidades: 0 }, filas: [{ telefono_id: "5491100000000", nombre: "Ana", veces: 2, primera: "2026-12-01T10:00:00Z", ultima: "2026-12-03T10:00:00Z", comunidades: ["Boedo"], n_comunidades: 1 }] }, COMS, { tipo: "todos" });
  assert.ok(h.includes("Contactos repetidos") && h.includes("2 días") && h.includes("Boedo"));
});

test("Usuarios se dibuja: alta, lista (con Fijo y Vos bloqueados) y últimos cambios", () => {
  state.acceso = { email: "yo@taquion.com.ar", rol: "marketing", admin: true };
  const h = renderUsuarios({ usuarios: [
    { email: "yo@taquion.com.ar", rol: "marketing", admin: true, fijo: false, actualizado_en: "2026-12-01T10:00:00Z", actualizado_por: "x@taquion.com.ar" },
    { email: "otro@taquion.com.ar", rol: "general", admin: false, fijo: false, actualizado_en: "2026-12-02T10:00:00Z", actualizado_por: "yo@taquion.com.ar" },
  ], auditoria: [{ en: "2026-12-02T10:00:00Z", por: "yo@taquion.com.ar", accion: "alta", email: "otro@taquion.com.ar", rol: "general", admin: false }] });
  for (const t of ["Dar de alta", "Usuarios (2)", "Vos", "dio de alta a", "Últimos cambios"]) assert.ok(h.includes(t), t);
  assert.equal((h.match(/usr-guardar/g) || []).length, 1);   // solo el otro usuario se puede guardar o quitar
  assert.ok(renderUsuarios(null).includes("Sin usuarios"));
  state.acceso = null;
});

test("las pantallas completas (Campañas, Consultas, Cargar miembros) se importan y exponen su función de apertura", async () => {
  assert.equal(typeof (await import("../public/app/pantallas/campanas.js")).abrirCampanas, "function");
  assert.equal(typeof (await import("../public/app/pantallas/consultas-windsor.js")).abrirConsultasWindsor, "function");
  assert.equal(typeof (await import("../public/app/pantallas/carga-miembros.js")).abrirCargaMiembros, "function");
});

test("Overview: dibuja los totales y el formulario de comunidades con datos de ejemplo", async () => {
  const { renderOverview, kpisDesdeComunidades } = await import("../public/app/pestanas/overview.js");
  const cs = [{ id: "a", nombre: "Boedo", inversion: 100, conversaciones_meta: 10, clics_unicos: 5, miembros_efectivos: 3, miembros_iniciales: 2, miembros_finales: 4 }];
  const k = kpisDesdeComunidades(cs);
  const h = renderOverview({ ...k, entradas_flow: null }, cs);
  assert.match(h, /Conversaciones totales \(Meta\)/);
  assert.match(h, /Boedo/);
});
