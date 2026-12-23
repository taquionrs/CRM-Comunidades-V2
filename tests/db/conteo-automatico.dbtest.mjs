// Pruebas del conteo automático en modo comparación (db/088): clave propia, solo cantidades y no toca miembros. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const C = "00000000-0000-0000-0000-0000000000c1";
const BOEDO = "00000000-0000-0000-0000-0000000000c2";
const CLAVE = "clave-de-prueba-del-programa";
const ANON = { rol: "anon" };
let db;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${C}', 'Cliente', 'cli-conteo');
    insert into ${S}.comunidad (id, cliente_id, nombre) values ('${BOEDO}', '${C}', 'Boedo');
    insert into ${S}.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha, salio_en) values
      ('${BOEDO}', '${C}', '5491100000001', '2026-12-01', null),
      ('${BOEDO}', '${C}', '5491100000002', '2026-12-01', null),
      ('${BOEDO}', '${C}', '5491100000009', '2026-11-01', '2026-11-20');
  `);
});

const comparar = (tx, clave, conteo, cliente = "cli-conteo") =>
  tx.query(`select ${S}.comparar_conteo_automatico($1, $2, $3::jsonb) as r`, [clave, cliente, JSON.stringify(conteo)]).then((r) => r.rows[0].r);
const uno = [{ comunidad: "boedo", telefonos: ["5491100000002", "5491100000003", "5491100000003", "5491100000009"] }];
const conClave = () => db.query(`insert into ${S}.config_conteo_automatico (clave_hash) values ($1) on conflict (id) do update set clave_hash = excluded.clave_hash`,
  [createHash("sha256").update(CLAVE).digest("hex")]);

test("sin clave cargada o con una clave equivocada rechaza todo", async () => {
  await assert.rejects(como(db, ANON, (tx) => comparar(tx, CLAVE, uno)), /Clave de conteo incorrecta/);
  await conClave();
  await assert.rejects(como(db, ANON, (tx) => comparar(tx, "otra", uno)), /Clave de conteo incorrecta/);
  await assert.rejects(como(db, ANON, (tx) => comparar(tx, null, uno)), /Clave de conteo incorrecta/);
});

test("compara contra los activos, devuelve solo cantidades y no cambia ningún miembro", async () => {
  await conClave();
  const foto = () => db.query(`select telefono_id, salio_en::text, fecha::text from ${S}.miembro_comunidad order by 1`).then((r) => r.rows);
  const antes = await foto();
  await como(db, ANON, async (tx) => {
    const r = await comparar(tx, CLAVE, uno);
    assert.deepEqual(r, { modo: "comparacion", comunidades: [{ comunidad: "boedo", crm: 2, conteo: 3, altas: 2, bajas: 1 }], sin_comparar: [] });
    assert.doesNotMatch(JSON.stringify(r), /549/);
  });
  assert.deepEqual(await foto(), antes);
});

test("queda registrado sin teléfonos", async () => {
  await conClave();
  await db.transaction(async (tx) => {
    await comparar(tx, CLAVE, uno);
    const { rows } = await tx.query(`select detalle from ${S}.conteo_automatico_registro`);
    assert.equal(rows.length, 1);
    assert.doesNotMatch(JSON.stringify(rows), /549/);
    await tx.rollback();
  });
});

test("rechaza clientes o comunidades desconocidos, repetidos y listas vacías", async () => {
  await conClave();
  const falla = (conteo, re, cliente) => assert.rejects(como(db, ANON, (tx) => comparar(tx, CLAVE, conteo, cliente)), re);
  await falla(uno, /El cliente no existe/, "no-existe");
  await falla([{ comunidad: "Caballito", telefonos: ["5491100000001"] }], /Ninguna de las comunidades/);
  await falla([uno[0], uno[0]], /viene repetida/);
  await falla([{ comunidad: "Boedo", telefonos: [] }], /está vacía/);
  await falla([{ comunidad: "Boedo", telefonos: ["abc"] }], /ningún número válido/);
  await falla([], /entre 1 y 50/);
});

test("desde afuera no se pueden leer las tablas nuevas", async () => {
  for (const t of ["config_conteo_automatico", "conteo_automatico_registro"]) {
    await assert.rejects(como(db, ANON, (tx) => tx.query(`select * from ${S}.${t}`)), /permission denied/);
  }
});

test("un grupo que no está en el CRM o está oculto no frena al resto: se informa", async () => {
  await conClave();
  await db.query(`insert into ${S}.comunidad (cliente_id, nombre, oculta) values ($1, 'Oculta', true)`, [C]);
  await como(db, ANON, async (tx) => {
    const tel = ["5491100000001"];
    const r = await comparar(tx, CLAVE, [{ comunidad: "Boedo", telefonos: tel }, { comunidad: "Oculta", telefonos: tel }, { comunidad: "Caballito", telefonos: tel }]);
    assert.deepEqual(r.sin_comparar, ["Oculta", "Caballito"]);
    assert.equal(r.comunidades.length, 1);
  });
});
