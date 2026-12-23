// Pruebas del conteo automático (db/088 y db/090): clave propia, ensayo sin cambios, grupos nuevos, freno y foto del CRR. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const C = "00000000-0000-0000-0000-0000000000c1";
const CLAVE = "clave-de-prueba-del-programa";
const ANON = { rol: "anon" };
const LUNES = "2027-01-04", MARTES = "2026-12-29", JUEVES = "2026-12-31";
const tel = (...n) => n.map((i) => `54911${String(i).padStart(8, "0")}`);
const rango = (desde, hasta) => tel(...Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i));
const grupo = (grupo_id, nombre, telefonos, comunidad_wsp = "Cortado en Jarrito ☕️👌🏼") => ({ grupo_id, grupo: nombre, comunidad_wsp, telefonos });
let db;

before(async () => {
  db = await nuevaBase();
  await db.exec(`insert into ${S}.cliente (id, nombre, slug) values ('${C}', 'Cortado en Jarrito', 'cortado-en-jarrito') on conflict do nothing;`);
  await db.query(`insert into ${S}.config_conteo_automatico (clave_hash) values ($1)`, [createHash("sha256").update(CLAVE).digest("hex")]);
});

const filas = (tx, sql, p = []) => tx.query(sql, p).then((r) => r.rows);
/** Corre los pasos en una transacción propia que se deshace al final. */
async function escenario(fn) {
  await db.transaction(async (tx) => {
    const [{ id: cli }] = await filas(tx, `select id from ${S}.cliente where slug = 'cortado-en-jarrito'`);
    for (const nombre of ["Boedo", "Villa Devoto", "Cortado en Jarrito (general)"]) {
      await tx.query(`insert into ${S}.comunidad (cliente_id, nombre) values ($1, $2) on conflict do nothing`, [cli, nombre]);
    }
    const sinc = (conteo, hoy, cargar = true) => filas(tx, `select ${S}._sincronizar_conteo($1::jsonb, $2::date, $3) r`, [JSON.stringify(conteo), hoy, cargar]).then((r) => r[0].r);
    const com = (nombre) => filas(tx, `select id, miembros_iniciales mi, miembros_finales mf from ${S}.comunidad where nombre = $1`, [nombre]).then((r) => r[0]);
    const cargas = async (nombre) => filas(tx, `select numeros_validos total, nuevos, salieron from ${S}.carga_miembros where comunidad_id = $1 order by cargada_en`, [(await com(nombre)).id]);
    await fn({ tx, sinc, com, cargas });
    await tx.rollback();
  });
}

test("reconoce los grupos existentes por su nombre real y crea solo lo que falta, con su Mi", async () => {
  await escenario(async ({ tx, sinc, com, cargas }) => {
    const r = await sinc([
      grupo("g1", "General", rango(1, 3)),
      grupo("g2", "Cortado en Jarrito BOEDO☕️", rango(4, 6)),
      grupo("g3", "Cortado en Jarrito DEVOTO☕️", rango(7, 8)),
      grupo("g4", "Cortado en Jarrito CABALLITO ☕️", rango(9, 12)),
    ], MARTES);
    assert.deepEqual(r.problemas, []);
    assert.deepEqual(r.grupos.map((g) => [g.comunidad, g.comunidad_nueva]).sort(), [["Boedo", false], ["Caballito", true], ["Cortado en Jarrito (general)", false], ["Villa Devoto", false]]);
    assert.equal((await com("Caballito")).mi, 4);
    assert.equal((await com("Caballito")).mf, 4);
    assert.deepEqual(await cargas("Caballito"), [{ total: 4, nuevos: 4, salieron: 0 }]);
    assert.doesNotMatch(JSON.stringify(r), /549/);
    assert.equal((await filas(tx, `select count(*)::int n from ${S}.grupo_wsp`))[0].n, 4);
  });
});

test("un cliente nuevo se crea desde la Comunidad de WhatsApp y renombrar un grupo no lo duplica", async () => {
  await escenario(async ({ sinc, com }) => {
    const r = await sinc([grupo("n1", "La Peña SALTA 🎸", rango(20, 22), "La Peña 🎸")], MARTES);
    assert.deepEqual(r.grupos.map((g) => [g.cliente, g.comunidad, g.cliente_nuevo]), [["La Peña", "Salta", true]]);
    const otra = await sinc([grupo("n1", "Salta la linda", rango(20, 23), "La Peña 🎸")], MARTES);
    assert.deepEqual(otra.grupos.map((g) => [g.comunidad, g.comunidad_nueva, g.altas]), [["Salta", false, 1]]);
    assert.equal((await com("Salta")).mf, 4);
  });
});

test("actualiza todos los días y saca la foto del CRR lunes y jueves, que siempre cuadra", async () => {
  await escenario(async ({ sinc, com, cargas }) => {
    const g = (t) => [grupo("g2", "Cortado en Jarrito BOEDO", t)];
    await sinc(g(rango(1, 10)), MARTES);                        // primera: Mi = 10
    await sinc(g([...rango(2, 10), ...tel(11, 12)]), MARTES);   // sale 1, entran 2: sin foto nueva
    assert.equal((await com("Boedo")).mf, 11);
    assert.equal((await com("Boedo")).mi, 10);
    assert.equal((await cargas("Boedo")).length, 1);
    // La foto anterior es de "ayer": así el lunes no la encuentra como de hoy.
    await sinc(g([...rango(2, 10), ...tel(11, 12, 13)]), LUNES);
    assert.deepEqual((await cargas("Boedo")).at(-1), { total: 12, nuevos: 3, salieron: 1 });
  });
});

test("frena una comunidad con demasiadas bajas o altas, sin tocarla, y sigue con las demás", async () => {
  await escenario(async ({ sinc, com }) => {
    await sinc([grupo("g2", "Cortado en Jarrito BOEDO", rango(1, 40)), grupo("g3", "Cortado en Jarrito DEVOTO", rango(50, 60))], MARTES);
    const r = await sinc([grupo("g2", "Cortado en Jarrito BOEDO", rango(1, 35)), grupo("g3", "Cortado en Jarrito DEVOTO", rango(50, 61))], MARTES);
    assert.deepEqual(r.grupos.map((g) => [g.comunidad, g.estado]), [["Boedo", "frenada"], ["Villa Devoto", "ok"]]);
    assert.equal((await com("Boedo")).mf, 40);
    assert.equal((await com("Villa Devoto")).mf, 12);
    const alta = await sinc([grupo("g2", "Cortado en Jarrito BOEDO", rango(1, 90))], JUEVES);
    assert.equal(alta.grupos[0].estado, "frenada");
  });
});

test("dos grupos de la misma comunidad se suman; los vacíos y los ocultos se informan", async () => {
  await escenario(async ({ tx, sinc, com }) => {
    await tx.query(`update ${S}.comunidad set oculta = true where nombre = 'Villa Devoto'`);
    const r = await sinc([grupo("c", "Cortado en Jarrito DEVOTO", rango(5, 6)), grupo("d", "Cortado en Jarrito PALERMO", [])], MARTES);
    assert.equal(r.problemas.length, 2);
    await sinc([grupo("e", "Boedo", rango(1, 2)), grupo("f", "Cortado en Jarrito Boedo", rango(3, 4))], MARTES);
    assert.equal((await com("Boedo")).mf, 4);
  });
});

test("la entrada pide la clave y con la carga apagada no cambia nada", async () => {
  const conteo = JSON.stringify([grupo("z1", "Cortado en Jarrito NUÑEZ", rango(70, 72)), grupo("z2", "Fiesta X", rango(1, 2), "Marca Nueva")]);
  const sinc = (tx, clave) => tx.query(`select ${S}.sincronizar_conteo($1, $2::jsonb) r`, [clave, conteo]).then((r) => r.rows[0].r);
  await assert.rejects(como(db, ANON, (tx) => sinc(tx, "otra")), /Clave de conteo incorrecta/);
  await assert.rejects(como(db, ANON, (tx) => sinc(tx, null)), /Clave de conteo incorrecta/);
  const foto = () => db.query(`select (select count(*) from ${S}.cliente)::int c, (select count(*) from ${S}.comunidad)::int co,
    (select count(*) from ${S}.miembro_comunidad)::int m, (select count(*) from ${S}.grupo_wsp)::int g`).then((r) => r.rows[0]);
  const antes = await foto();
  await db.transaction(async (tx) => {
    await tx.exec("set local role anon");
    const r = await sinc(tx, CLAVE);
    assert.equal(r.modo, "comparacion");
    assert.equal(r.grupos.length, 2);
    await tx.exec("reset role");
    assert.equal((await tx.query(`select count(*)::int n from ${S}.conteo_automatico_registro`)).rows[0].n, 1);
    await tx.rollback();
  });
  assert.deepEqual(await foto(), antes);
});

test("desde afuera no se pueden leer las tablas ni llamar a la función interna", async () => {
  for (const t of ["config_conteo_automatico", "conteo_automatico_registro", "grupo_wsp"]) {
    await assert.rejects(como(db, ANON, (tx) => tx.query(`select * from ${S}.${t}`)), /permission denied/);
  }
  await assert.rejects(como(db, ANON, (tx) => tx.query(`select ${S}._sincronizar_conteo('[]'::jsonb, current_date, true)`)), /permission denied/);
});
