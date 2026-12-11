// Etapas y puntaje (db/064) en Contactos y en la ficha. Módulos nativos, se importan directo.
import test from "node:test";
import assert from "node:assert/strict";
import { ETAPAS, PUNTOS, etiquetaEtapa, pillEtapa, unirEtapas, contarEtapas, textoReglas } from "../public/app/pestanas/etapas.js";
import { renderContactos, filtrarContactos, csvContactos, renderListaContactos } from "../public/app/pestanas/contactos.js";
import { renderFicha } from "../public/app/pantallas/ficha-persona.js";

const C = (k, nombre, extra = {}) => ({ persona_clave: k, telefono: k, nombre, email: null, barrio_vive: null, origenes: ["Bot de WhatsApp"], primer_origen: "Bot de WhatsApp", primera_fecha: "2026-12-01T13:00:00Z", ultima_fecha: "2026-12-01T13:00:00Z", registros: 1, comunidad_atribuida: null, en_grupo: [], ...extra });
const FILAS = [C("1155551234", "Ana"), C("1166667777", "Beto"), C("1100000009", "Cata")];
const ET = [{ persona_clave: "1155551234", etapa: "embajador", puntaje: 14 }, { persona_clave: "1166667777", etapa: "nuevo", puntaje: 1 }];
const F = { comunidad: "", desde: "", hasta: "" };

test("las siete etapas están descritas y el puntaje suma 1, 2, 2, 3 y 5", () => {
  assert.deepEqual(ETAPAS.map((e) => e[0]), ["salio", "embajador", "en_riesgo", "participa", "nuevo", "en_grupo", "contacto"]);
  assert.ok(ETAPAS.every((e) => e[1] && e[2]));
  assert.deepEqual(PUNTOS.map((p) => p[1]), [1, 2, 2, 3, 5]);
  assert.equal(etiquetaEtapa("en_riesgo"), "En riesgo");
  assert.equal(etiquetaEtapa("nada"), "Sin etapa");
  assert.ok(pillEtapa("nuevo").includes("Nuevo") && pillEtapa("nuevo").includes("menos de 14 días"));
});

test("se une la etapa a cada contacto por clave; sin etapas (migración sin aplicar) los contactos quedan como vienen", () => {
  const u = unirEtapas(FILAS, ET);
  assert.deepEqual(u.map((c) => [c.etapa, c.puntaje]), [["embajador", 14], ["nuevo", 1], [undefined, undefined]]);
  assert.equal(unirEtapas(FILAS, null), FILAS);
  assert.deepEqual(contarEtapas(ET), { salio: 0, embajador: 1, en_riesgo: 0, participa: 0, nuevo: 1, en_grupo: 0, contacto: 0 });
});

test("Contactos filtra por etapa, muestra las columnas y los botones, y explica las reglas", () => {
  const u = unirEtapas(FILAS, ET);
  assert.deepEqual(filtrarContactos(u, { etapa: "embajador" }).map((c) => c.nombre), ["Ana"]);
  assert.equal(filtrarContactos(u, { etapa: "todas" }).length, 3);
  const h = renderContactos(u, [], F, { busqueda: "", origen: "todos", soloGrupo: false, etapa: "nuevo", pagina: 1 });
  assert.ok(h.includes("<th>Etapa</th>") && h.includes("Puntaje") && h.includes('data-cont-etapa="embajador"') && h.includes("¿Cómo se calculan la etapa y el puntaje?"));
  assert.ok(h.includes("Embajador (1)") && h.includes("Todas (3)"));
  const sin = renderContactos(FILAS, [], F, { busqueda: "", origen: "todos", soloGrupo: false, pagina: 1 });
  assert.ok(!sin.includes("<th>Etapa</th>") && !sin.includes("data-cont-etapa"));          // sin db/064 todo sigue como antes
  assert.ok(textoReglas().includes("60 días") && textoReglas().includes("asistencia a un encuentro = 5"));
  assert.ok(renderListaContactos(u, { etapa: "todas", pagina: 1 }).includes('colspan="11"') === false);   // con filas no hay fila vacía
});

test("el CSV de Contactos incluye etapa y puntaje", () => {
  const csv = csvContactos(unirEtapas(FILAS, ET));
  assert.ok(csv.split("\r\n")[0].includes('"etapa";"puntaje"'));
  assert.ok(csv.includes('"Embajador";"14"'));
});

test("la ficha muestra etapa y la suma del puntaje solo si se pudo leer", () => {
  const f = { persona: { nombre: "Ana", origenes: [], registros: 0 }, estado: {}, linea_de_tiempo: [], encuentros: [] };
  const h = renderFicha(f, { etapa: "embajador", puntaje: 14, en_grupo: true, formularios: 1, anotaciones: 1, asistencias: 2 });
  assert.ok(h.includes("Etapa y puntaje") && h.includes("14 punto(s)") && h.includes("Embajador") && h.includes("alta 1 + grupo 2 + 1 formulario(s) × 2 + 1 anotación(es) × 3 + 2 asistencia(s) × 5"));
  assert.ok(!renderFicha(f).includes("Etapa y puntaje"));
});

import { renderResumen } from "../public/app/pestanas/resumen.js";
import { renderAcciones } from "../public/app/pestanas/acciones.js";

test("Resumen muestra las personas por etapa solo si se pudieron leer", () => {
  const R = { desde: "2026-11-01", hasta: "2026-12-10", dias: 40, contactos: 10, altas: 10, altas_anterior: null, activos_30: 5, por_origen: [], semanal: [], acumulado: [], calidad: { personas: 10 } };
  const con = renderResumen({ ...R, etapas: { salio: 1, embajador: 0, en_riesgo: 2, participa: 1, nuevo: 1, en_grupo: 3, contacto: 2 } }, { comunidad: "", desde: "", hasta: "" });
  assert.ok(con.includes("Personas por etapa") && con.includes("En riesgo") && con.includes("20 %") && con.includes("¿Cómo se calculan"));
  assert.ok(!renderResumen({ ...R, etapas: null }, { comunidad: "", desde: "", hasta: "" }).includes("Personas por etapa"));
});

test("las acciones de personas se dibujan en «Para completar» con su botón", () => {
  const h = renderAcciones([{ codigo: "personas_en_riesgo", prioridad: 2, mensaje: "3 personas siguen en un grupo pero hace 60 días o más que no tienen actividad.", boton: "Ver en Contactos", destino: "contactos_en_riesgo", comunidad_ids: null }]);
  assert.ok(h.includes('data-accion-destino="contactos_en_riesgo"') && h.includes('data-posponer="personas_en_riesgo"') && h.includes("Ver en Contactos"));
});
