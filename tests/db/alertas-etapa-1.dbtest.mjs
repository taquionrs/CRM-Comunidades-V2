// Alertas de funcionamiento y configuración (db/091) sobre un Postgres local con TODAS las migraciones. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", BOE = "00000000-0000-0000-0000-0000000000a1", GEN = "00000000-0000-0000-0000-0000000000a4";
let db;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Prueba', 'prueba');
    insert into ${S}.comunidad (id, cliente_id, nombre, created_at) values
      ('${BOE}', '${CLI}', 'Boedo', now() - interval '30 days'), ('${GEN}', '${CLI}', 'Prueba (general)', now() - interval '30 days');
    insert into ${S}.config_conteo_automatico (clave_hash) values (repeat('a', 64));
  `);
});

const codigos = async (fn = "acciones_sistema") => (await db.query(`select * from ${S}.${fn}($1::uuid)`, [CLI])).rows;
const por = (rows, c) => rows.find((r) => r.codigo === c);
const carga = (si) => db.exec(`update ${S}.config_conteo_automatico set carga_habilitada = ${si}`);
const envio = (horas, grupos = []) => db.exec(`delete from ${S}.conteo_automatico_registro;
  insert into ${S}.conteo_automatico_registro (recibido_en, modo, detalle)
  values (now() - interval '${horas} hours', 'carga', '${JSON.stringify({ grupos })}');`);

test("configuración que falta: ManyChat, inversión (sin contar la general) y landing", async () => {
  const r = await codigos();
  assert.deepEqual(r.map((x) => x.codigo).sort(), ["falta_landing", "falta_manychat", "falta_meta"]);
  assert.deepEqual(por(r, "falta_meta").comunidades, ["Boedo"]);
});

test("el gasto global del cliente cubre a sus comunidades", async () => {
  await db.exec(`insert into ${S}.meta_ads_metrica_global (cliente_id, fecha, inversion) values ('${CLI}', current_date - 1, 100)`);
  assert.equal(por(await codigos(), "falta_meta"), undefined);
  await db.exec(`delete from ${S}.meta_ads_metrica_global`);
});

test("con la carga apagada el conteo no genera alertas", async () => {
  await envio(100, [{ cliente: "Prueba", comunidad: "Boedo", estado: "frenada" }]);
  const r = await codigos();
  assert.equal(por(r, "conteo_no_corrio"), undefined);
  assert.equal(por(r, "grupo_frenado"), undefined);
});

test("con la carga encendida: no corrió, frenado y desaparecido", async () => {
  await carga(true);
  await envio(40, [{ cliente: "Prueba", comunidad: "Boedo", estado: "frenada" }, { cliente: "Otro", comunidad: "X", estado: "frenada" }]);
  await db.exec(`insert into ${S}.grupo_wsp (grupo_id, nombre, comunidad_wsp, comunidad_id, ultima_vez) values ('g1', 'Grupo Boedo', 'Prueba', '${BOE}', now() - interval '80 hours')`);
  const r = await codigos();
  assert.deepEqual(por(r, "grupo_frenado").comunidades, ["Boedo"]);
  assert.deepEqual(por(r, "grupo_desaparecido").comunidades, ["Grupo Boedo"]);
  assert.match(por(r, "conteo_no_corrio").mensaje, /hace 40 horas/);
});

test("no se pide la lista a mano solo en lo que carga el programa", async () => {
  const conPrograma = por(await codigos("acciones_pendientes"), "miembros_sin_cargas");
  assert.deepEqual(conPrograma.comunidades, ["Prueba (general)"]);
  await carga(false);
  const sinPrograma = por(await codigos("acciones_pendientes"), "miembros_sin_cargas");
  assert.deepEqual(sinPrograma.comunidades.sort(), ["Boedo", "Prueba (general)"]);
});

test("posponer acepta las alertas nuevas", async () => {
  await db.query(`select ${S}.posponer_accion($1::uuid, 'falta_landing', 7, null)`, [CLI]);
  assert.equal(por(await codigos(), "falta_landing"), undefined);
});
