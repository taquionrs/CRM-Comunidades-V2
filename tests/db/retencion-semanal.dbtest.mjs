// Retención semanal (db/094). Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, migraciones } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", COM = "00000000-0000-0000-0000-0000000000a1";
let db;

const conteo = (dia, estado = "ok") => db.exec(`insert into ${S}.conteo_automatico_registro (modo, detalle, recibido_en) values ('carga',
  '{"grupos":[{"cliente":"Prueba","comunidad":"Boedo","estado":"${estado}"}]}', '${dia}T12:00:00-03:00')`);
const ver = async (hoy) => (await db.query(`select to_char(semana_inicio, 'MM-DD') s, base, siguen, estado from ${S}.retencion_semanal($1, 8, $2)`, [CLI, hoy]))
  .rows.map((r) => `${r.s} ${r.siguen}/${r.base} ${r.estado}`);

before(async () => {
  db = await nuevaBase(migraciones({ hasta: 94 }));
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Prueba', 'prueba');
    insert into ${S}.comunidad (id, cliente_id, nombre) values ('${COM}', '${CLI}', 'Boedo');
    insert into ${S}.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha) values
      ('${COM}', '${CLI}', '5491100000001', '2026-12-01'), ('${COM}', '${CLI}', '5491100000002', '2026-12-01'),
      ('${COM}', '${CLI}', '5491100000003', '2026-12-01'), ('${COM}', '${CLI}', '5491100000004', '2026-12-30');
    -- 1 se va; 2 se va y vuelve dentro de la semana; 4 entró durante la semana
    update ${S}.miembro_comunidad set salio_en = '2026-12-31' where telefono_id in ('5491100000001', '5491100000002');
    update ${S}.miembro_comunidad set salio_en = null, fecha = '2027-01-02' where telefono_id = '5491100000002';
  `);
});

test("sin conteo cargado no hay semanas", async () => { assert.deepEqual(await ver("2027-01-02"), []); });

test("la semana en curso es parcial y se cierra con el conteo del lunes siguiente", async () => {
  await conteo("2026-12-28");
  assert.deepEqual(await ver("2027-01-02"), ["12-28 2/3 parcial"]);
  assert.deepEqual(await ver("2027-01-04"), ["12-28 2/3 parcial"]);
  await conteo("2027-01-04");
  assert.deepEqual(await ver("2027-01-04"), ["12-28 2/3 cerrada"]);
});

test("si falta o frena el conteo de un lunes, la semana queda incompleta", async () => {
  await conteo("2027-01-11", "frenada");
  assert.deepEqual(await ver("2027-01-19"), ["12-28 2/3 cerrada", "01-04 3/3 incompleta", "01-11 3/3 incompleta", "01-18 3/3 incompleta"]);
});
