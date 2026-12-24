// Registro de entradas y salidas (db/093). Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nuevaBase, migraciones } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", COM = "00000000-0000-0000-0000-0000000000a1";
const SQL = readFileSync(new URL("../../db/093_registro_de_entradas_y_salidas.sql", import.meta.url), "utf8");
let db;

before(async () => {
  db = await nuevaBase(migraciones({ hasta: 92 }));
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Prueba', 'prueba');
    insert into ${S}.comunidad (id, cliente_id, nombre) values ('${COM}', '${CLI}', 'Boedo');
    insert into ${S}.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha, salio_en) values
      ('${COM}', '${CLI}', '5491100000001', '2026-10-01', null), ('${COM}', '${CLI}', '5491100000002', '2026-10-01', '2026-10-20');
  `);
  await db.exec(SQL);
});

const historia = async (tel) => (await db.query(
  `select tipo, to_char(fecha, 'YYYY-MM-DD') f from ${S}.miembro_movimiento where telefono_id = $1 order by id`, [tel])).rows.map((r) => `${r.tipo} ${r.f}`);

test("arranca con lo que había y correrlo de nuevo no duplica", async () => {
  await db.exec(SQL);
  assert.deepEqual(await historia("5491100000001"), ["entrada 2026-10-01"]);
  assert.deepEqual(await historia("5491100000002"), ["entrada 2026-10-01", "salida 2026-10-20"]);
});

test("salir y volver no pierde la salida anterior", async () => {
  const w = `where telefono_id = '5491100000001'`;
  await db.exec(`update ${S}.miembro_comunidad set salio_en = '2026-11-02' ${w}`);
  await db.exec(`update ${S}.miembro_comunidad set salio_en = null, fecha = '2026-11-09' ${w}`);
  assert.deepEqual(await historia("5491100000001"), ["entrada 2026-10-01", "salida 2026-11-02", "entrada 2026-11-09"]);
});

test("corregir la fecha de salida corrige el movimiento; un alta nueva queda anotada; borrar a la persona borra su historia", async () => {
  await db.exec(`update ${S}.miembro_comunidad set salio_en = '2026-10-21' where telefono_id = '5491100000002'`);
  assert.deepEqual(await historia("5491100000002"), ["entrada 2026-10-01", "salida 2026-10-21"]);
  await db.exec(`insert into ${S}.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha) values ('${COM}', '${CLI}', '5491100000003', '2026-11-10')`);
  assert.deepEqual(await historia("5491100000003"), ["entrada 2026-11-10"]);
  await db.exec(`delete from ${S}.miembro_comunidad where telefono_id = '5491100000002'`);
  assert.deepEqual(await historia("5491100000002"), []);
});
