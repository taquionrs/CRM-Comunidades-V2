// Pruebas de los envíos rechazados de formularios (db/053) sobre un Postgres local con TODAS las migraciones del repo. Correr: npm run test:db
// El esquema "landings" no está en las migraciones del CRM: acá se simula solo la tabla de eventos que se lee.
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1", CLI2 = "00000000-0000-0000-0000-0000000000c2";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('${CLI}', 'Cortado en Jarrito', 'cortado-en-jarrito'), ('${CLI2}', 'Otro', 'otro-cliente');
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

const llamar = (ctx, args = [CLI]) =>
  como(db, ctx, (tx) => tx.query(`select * from ${S}.envios_rechazados_formularios($1::uuid, $2::date, $3::date)`, [args[0], args[1] ?? null, args[2] ?? null]));

test("sin el esquema landings devuelve una lista vacía (otro ambiente)", async () => {
  assert.equal((await llamar(MKT)).rows.length, 0);
});

test("crear la tabla de eventos de las landings para el resto de las pruebas", async () => {
  await db.exec(`
    create schema landings;
    create table landings.events (id bigint generated always as identity primary key, created_at timestamptz not null default now(), client text not null, event text not null,
      target text, visitor_id text, device text, country text, referrer text);
    insert into landings.events (created_at, client, event, target, device) values
      (timestamptz '2026-11-30 22:30:00-03', 'cortado-en-jarrito', 'form_descartado', 'campo_trampa_completo', 'desktop'),
      (timestamptz '2026-12-01 10:00:00-03', 'cortado-en-jarrito', 'form_error', '400: Revisá el teléfono', 'mobile'),
      (timestamptz '2026-12-02 09:00:00-03', 'cortado-en-jarrito', 'form_descartado', 'demasiado_rapido_300ms', null),
      (timestamptz '2026-12-02 09:10:00-03', 'cortado-en-jarrito', 'pageview', null, null),
      (timestamptz '2026-12-02 09:20:00-03', 'cortado-en-jarrito', 'form_submit', 'f_alta', null),
      (timestamptz '2026-12-02 09:30:00-03', 'la-escapada', 'form_error', 'otra landing', null),
      (timestamptz '2026-12-02 09:40:00-03', 'otro-cliente', 'form_descartado', 'campo_trampa_completo', null);
  `);
});

test("Marketing ve solo los descartados y con error de la landing de su cliente, de lo más nuevo a lo más viejo", async () => {
  const r = await llamar(MKT);
  assert.deepEqual(r.rows.map((x) => x.motivo), ["demasiado_rapido_300ms", "400: Revisá el teléfono", "campo_trampa_completo"]);
  assert.deepEqual(r.rows.map((x) => x.tipo), ["form_descartado", "form_error", "form_descartado"]);
});

test("las visitas y los envíos guardados no aparecen, y otro cliente ve solo lo suyo", async () => {
  const r = await llamar(MKT);
  assert.ok(r.rows.every((x) => ["form_descartado", "form_error"].includes(x.tipo)));
  assert.equal((await llamar(MKT, [CLI2])).rows.length, 1);
});

test("el período se mide en fechas de Argentina", async () => {
  assert.equal((await llamar(MKT, [CLI, "2026-11-30", "2026-11-30"])).rows.length, 1);
  assert.equal((await llamar(MKT, [CLI, "2026-12-02", "2026-12-02"])).rows.length, 1);
  assert.equal((await llamar(MKT, [CLI, "2026-12-03", null])).rows.length, 0);
});

test("el rol General y el anónimo no pueden; el servicio y la conexión directa sí", async () => {
  await assert.rejects(llamar(GEN), /solo para el rol Marketing/);
  await assert.rejects(como(db, { rol: "anon" }, (tx) => tx.query(`select * from ${S}.envios_rechazados_formularios('${CLI}'::uuid)`)), /permission denied/);
  const svc = await como(db, { rol: "service_role" }, (tx) => tx.query(`select * from ${S}.envios_rechazados_formularios('${CLI}'::uuid)`));
  assert.equal(svc.rows.length, 3);
  assert.equal((await db.query(`select * from ${S}.envios_rechazados_formularios('${CLI}'::uuid)`)).rows.length, 3);
});
