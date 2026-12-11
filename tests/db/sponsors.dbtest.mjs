// Pruebas de los sponsors por barrio (db/071) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
const BOE = "00000000-0000-0000-0000-0000000000a1", PAL = "00000000-0000-0000-0000-0000000000a2", GEN_ = "00000000-0000-0000-0000-0000000000a4", OTRA = "00000000-0000-0000-0000-0000000000b1";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Cortado', 'cortado'), ('${CLI2}', 'Otro', 'otro');
    insert into ${S}.comunidad (id, cliente_id, nombre) values ('${BOE}', '${CLI}', 'Boedo'), ('${PAL}', '${CLI}', 'Palermo'), ('${GEN_}', '${CLI}', 'General'), ('${OTRA}', '${CLI2}', 'Otra');
    update ${S}.comunidad set oculta = true where id = '${GEN_}';
    insert into ${S}.miembro_comunidad (comunidad_id, cliente_id, telefono_id, fecha, salio_en) values
      ('${BOE}', '${CLI}', '5491111111111', date '2026-11-01', null), ('${BOE}', '${CLI}', '5491122222222', date '2026-11-01', null),
      ('${BOE}', '${CLI}', '5491133333333', date '2026-11-01', date '2026-11-20');
    insert into ${S}.usuario_crm (email, rol, admin) values ('mkt@taquion.com.ar', 'marketing', false), ('gen@taquion.com.ar', 'general', false);
  `);
  const sesion = async (email) => {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    return { rol: "authenticated", claims: { sub: u.id, email, session_id: s.id } };
  };
  MKT = await sesion("mkt@taquion.com.ar");
  GEN = await sesion("gen@taquion.com.ar");
});

const guardar = (tx, o = {}) => tx.query(
  `select ${S}.guardar_sponsor($1::uuid, $2::uuid, $3, $4::uuid, $5::numeric, $6, $7::date, $8::date, $9::text[], $10) as id`,
  [o.cli ?? CLI, o.id ?? null, o.marca ?? "Café Molienda", o.com ?? BOE, o.precio ?? 150, o.moneda ?? "USD", ("desde" in o ? o.desde : "2026-12-01"), o.hasta ?? null, o.incluye ?? ["portada", "newsletter"], o.notas ?? ""]).then((r) => r.rows[0].id);
const ver = (tx, hoy = "2026-12-11", cli = CLI) => tx.query(`select ${S}.sponsors_cliente($1::uuid, $2::date) as r`, [cli, hoy]).then((r) => r.rows[0].r);
const rechaza = async (tx, o, re) => { await tx.query("savepoint s"); await assert.rejects(() => guardar(tx, o), re); await tx.query("rollback to savepoint s"); };

test("nace vacía; los barrios traen sus integrantes actuales y no incluyen el canal oculto ni otros clientes", async () => {
  const r = await como(db, MKT, (tx) => ver(tx));
  assert.deepEqual(r.sponsors, []);
  assert.deepEqual(r.barrios.map((b) => [b.nombre, b.miembros]), [["Boedo", 2], ["Palermo", 0]]);
});

test("crear, ver con su estado (activo, próximo, vencido), editar y borrar", async () => {
  await como(db, MKT, async (tx) => {
    const id = await guardar(tx, { incluye: ["newsletter", "portada", "portada"], notas: " hola " });
    let r = await ver(tx);
    assert.equal(r.sponsors.length, 1);
    assert.deepEqual([r.sponsors[0].marca, r.sponsors[0].barrio, r.sponsors[0].moneda, Number(r.sponsors[0].precio_mensual), r.sponsors[0].estado, r.sponsors[0].creado_por],
      ["Café Molienda", "Boedo", "USD", 150, "activo", "mkt@taquion.com.ar"]);
    assert.deepEqual(r.sponsors[0].incluye, ["newsletter", "portada"]);
    assert.equal(r.sponsors[0].notas, "hola");
    assert.equal((await ver(tx, "2026-11-15")).sponsors[0].estado, "proximo");
    await guardar(tx, { id, hasta: "2026-12-05", precio: 200.456, moneda: "ARS" });                  // se edita
    r = await ver(tx);
    assert.deepEqual([r.sponsors[0].estado, Number(r.sponsors[0].precio_mensual), r.sponsors[0].moneda, r.sponsors[0].hasta], ["vencido", 200.46, "ARS", "2026-12-05"]);
    assert.equal(r.sponsors.length, 1);                                                               // editar no duplica
    assert.equal((await tx.query(`select ${S}.borrar_sponsor($1::uuid, $2::uuid) as b`, [CLI, id])).rows[0].b, true);
    assert.equal((await tx.query(`select ${S}.borrar_sponsor($1::uuid, $2::uuid) as b`, [CLI, id])).rows[0].b, false);
    assert.equal((await ver(tx)).sponsors.length, 0);
  });
});

test("valida marca, barrio, precio, moneda, fechas y qué incluye; un barrio no puede tener dos sponsors con fechas que se pisan", async () => {
  await como(db, MKT, async (tx) => {
    await rechaza(tx, { marca: "  " }, /marca/);
    await rechaza(tx, { com: OTRA }, /barrio/);                                   // barrio de otro cliente
    await rechaza(tx, { com: GEN_ }, /barrio/);                                   // canal oculto
    await rechaza(tx, { precio: -1 }, /precio/);
    await rechaza(tx, { moneda: "EUR" }, /moneda/);
    await rechaza(tx, { desde: null }, /fecha/);
    await rechaza(tx, { desde: "2026-12-10", hasta: "2026-12-01" }, /anterior/);
    await rechaza(tx, { incluye: ["radio"] }, /incluye/);
    await guardar(tx, { marca: "Primero", desde: "2026-12-01", hasta: "2026-12-31" });
    await rechaza(tx, { marca: "Pisa", desde: "2026-12-31", hasta: null }, /ya tiene a Primero/);     // el último día se pisa
    await guardar(tx, { marca: "Después", desde: "2027-01-01" });                                      // pegado pero sin pisar: ok
    await guardar(tx, { marca: "En Palermo", com: PAL, desde: "2026-12-01" });                         // otro barrio: ok
    assert.equal((await ver(tx)).sponsors.length, 3);
  });
});

test("cada cliente ve y borra solo lo suyo; General no puede nada y la tabla no se toca por fuera", async () => {
  await como(db, MKT, async (tx) => {
    const id = await guardar(tx, {});
    assert.deepEqual((await ver(tx, "2026-12-11", CLI2)).sponsors, []);
    assert.equal((await tx.query(`select ${S}.borrar_sponsor($1::uuid, $2::uuid) as b`, [CLI2, id])).rows[0].b, false);
    await tx.query("savepoint s");
    await assert.rejects(() => guardar(tx, { id, cli: CLI2, com: OTRA }), /No se encontró|barrio/);
    await tx.query("rollback to savepoint s");
  });
  await assert.rejects(() => como(db, GEN, (tx) => ver(tx)), /solo para el rol Marketing/);
  await assert.rejects(() => como(db, GEN, (tx) => guardar(tx, {})), /solo para el rol Marketing/);
  await assert.rejects(() => como(db, MKT, (tx) => tx.query(`select * from ${S}.sponsor`)), /permission denied/);
});
