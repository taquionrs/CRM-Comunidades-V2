// Pruebas de los intereses (db/070) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Cortado', 'cortado'), ('${CLI2}', 'Otro', 'otro');
    insert into ${S}.usuario_curado (cliente_id, telefono_id, nombre, intereses) values
      ('${CLI}', '5491111111111', 'Ana', array['Música', 'Libros']),
      ('${CLI}', '5491122222222', 'Beto', array['Música']),
      ('${CLI}', '5491133333333', 'Sin intereses', '{}'),
      ('${CLI2}', '5491199999999', 'De otro cliente', array['Deporte']);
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

test("la columna nace vacía: una persona nueva no tiene intereses y las existentes no se tocaron", async () => {
  const { rows } = await db.query(`select intereses from ${S}.usuario_curado where telefono_id = '5491133333333'`);
  assert.deepEqual(rows[0].intereses, []);
});

test("intereses_personas: una fila por persona con intereses (clave de 10 dígitos), sin las que no declararon ni las de otro cliente", async () => {
  const { rows } = await como(db, MKT, (tx) => tx.query(`select * from ${S}.intereses_personas($1::uuid) order by persona_clave`, [CLI]));
  assert.deepEqual(rows.map((r) => [r.persona_clave, r.intereses]), [["1111111111", ["Libros", "Música"]], ["1122222222", ["Música"]]]);
});

test("resumen_intereses: personas que declararon alguno y cuántas por interés, del más elegido al menos", async () => {
  const r = (await como(db, MKT, (tx) => tx.query(`select ${S}.resumen_intereses($1::uuid) as r`, [CLI]))).rows[0].r;
  assert.equal(r.personas, 2);
  assert.deepEqual(r.por_interes, [{ interes: "Música", personas: 2 }, { interes: "Libros", personas: 1 }]);
  const o = (await como(db, MKT, (tx) => tx.query(`select ${S}.resumen_intereses($1::uuid) as r`, [CLI2]))).rows[0].r;
  assert.deepEqual(o.por_interes, [{ interes: "Deporte", personas: 1 }]);
  const v = (await como(db, MKT, (tx) => tx.query(`select ${S}.resumen_intereses($1::uuid) as r`, ["00000000-0000-0000-0000-0000000000ff"]))).rows[0].r;
  assert.deepEqual(v, { personas: 0, por_interes: [] });
});

test("General no puede leer intereses", async () => {
  await assert.rejects(() => como(db, GEN, (tx) => tx.query(`select * from ${S}.intereses_personas($1::uuid)`, [CLI])), /solo para el rol Marketing/);
  await assert.rejects(() => como(db, GEN, (tx) => tx.query(`select ${S}.resumen_intereses($1::uuid)`, [CLI])), /solo para el rol Marketing/);
});
