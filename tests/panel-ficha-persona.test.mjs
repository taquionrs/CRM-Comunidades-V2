// Ficha de la persona (db/060), abierta desde Contactos. Módulo nativo, se importa directo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderFicha, etiquetaEstado } from "../public/app/pantallas/ficha-persona.js";
import { renderListaContactos } from "../public/app/pestanas/contactos.js";

const FICHA = {
  persona: { persona_clave: "1155551234", telefono: "5491155551234", nombre: "Ana <b>", email: "ana@mail.com", barrio_vive: "Boedo", origenes: ["Bot de WhatsApp", "Lista de miembros"],
    primer_origen: "Bot de WhatsApp", primera_fecha: "2026-12-01T13:00:00Z", ultima_fecha: "2026-12-05T13:00:00Z", registros: 2, comunidad_atribuida: "Boedo", en_grupo: ["Boedo"] },
  linea_de_tiempo: [
    { fecha: "2026-12-05T13:00:00Z", origen: "Lista de miembros", telefono: "5491155551234", comunidad: "Boedo", detalle: "Sigue en el grupo", referencia: "x" },
    { fecha: "2026-12-01T13:00:00Z", origen: "Bot de WhatsApp", telefono: "5491155551234", comunidad: "Boedo", detalle: "Entrada al flow", referencia: "y" } ],
  estado: { actual: "en_grupo", etiquetas: ["lead_formulario"], historial: [{ de: "clic_en_grupo", a: "en_grupo", origen: "sistema", cuando: "2026-12-05T13:00:00Z" }] },
};

test("la ficha muestra datos, de dónde llegó, estado con historial y la línea de tiempo; escapa el HTML", () => {
  const h = renderFicha(FICHA);
  for (const t of ["Barrio donde vive", "Boedo", "De dónde llegó", "Línea de tiempo", "Estado", "Está en el grupo", "lead_formulario", "Entrada al flow", "Bot de WhatsApp"]) assert.ok(h.includes(t), t);
  assert.ok(!h.includes("Ana <b>") && h.includes("Ana &lt;b&gt;"));
  assert.ok(h.includes("Hizo clic para entrar al grupo"));          // el historial traduce el estado anterior
});

test("sin persona o sin historial lo dice, y no inventa consentimientos", () => {
  assert.ok(renderFicha(null).includes("No se encontró"));
  const sin = renderFicha({ ...FICHA, estado: { actual: null, etiquetas: [], historial: [] }, linea_de_tiempo: [] });
  assert.ok(sin.includes("Todavía no cambió de estado") && sin.includes("Sin registros") && sin.includes("Sin estado"));
  assert.ok(!/consentimiento/i.test(renderFicha(FICHA)));
});

test("etiquetaEstado traduce los estados conocidos y deja pasar los otros", () => {
  assert.equal(etiquetaEstado("en_grupo"), "Está en el grupo");
  assert.equal(etiquetaEstado("nuevo_estado"), "nuevo estado");
  assert.equal(etiquetaEstado(null), "Sin estado");
});

test("las filas de Contactos se pueden tocar para abrir la ficha, con la clave de la persona", () => {
  const h = renderListaContactos([FICHA.persona], { busqueda: "", origen: "todos", soloGrupo: false, pagina: 1 });
  assert.ok(h.includes('data-cont-ficha="1155551234"'));
  const src = readFileSync(new URL("../public/app/pestanas/contactos.js", import.meta.url), "utf8");
  assert.ok(src.includes("abrirFicha(tr.dataset.contFicha)"));
});

test("la ficha muestra los encuentros con asistencia marcada, y lo explica si no hay", async () => {
  const { renderFicha } = await import("../public/app/pantallas/ficha-persona.js");
  const base = { persona: { nombre: "Ana", origenes: [], registros: 0 }, estado: {}, linea_de_tiempo: [] };
  const con = renderFicha({ ...base, encuentros: [{ titulo: "Picnic <b>", fecha: "2026-12-12T17:00", barrio: "Boedo", asistio: true }, { titulo: "Ronda", fecha: "2026-11-20T19:30", barrio: null, asistio: false }] });
  assert.ok(con.includes("Encuentros") && con.includes("12/12/2026") && con.includes("Boedo") && con.includes("Picnic &lt;b&gt;") && !con.includes("Picnic <b>"));
  assert.ok(con.includes("Sí") && con.includes("No"));
  assert.ok(renderFicha(base).includes("Sin asistencia marcada"));
});
