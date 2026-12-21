// Pruebas del envío real de Activación (Email) (db/087): interruptor por cliente apagado por defecto, solo Marketing, todo queda registrado. Correr: npm run test:db
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

const S = "crm_comunidades_v2";
const C = "00000000-0000-0000-0000-0000000000f1";
const OTRO = "00000000-0000-0000-0000-0000000000f2";
let db, MKT, GEN;

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.usuario_crm (email, rol, admin) values ('mkt@taquion.com.ar', 'marketing', false), ('gen@taquion.com.ar', 'general', false);
    insert into ${S}.cliente (id, nombre, slug) values ('${C}', 'Cliente', 'cli-f'), ('${OTRO}', 'Otro', 'otro-f');
    insert into ${S}.activacion_config (cliente_id, landings) values ('${C}', array['cli-home']);
  `);
  const sesion = async (email) => {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    return { rol: "authenticated", claims: { sub: u.id, email, session_id: s.id } };
  };
  MKT = await sesion("mkt@taquion.com.ar");
  GEN = await sesion("gen@taquion.com.ar");
});

const estado = (ctx, cli = C) => como(db, ctx, (tx) => tx.query(`select * from ${S}.activacion_envio_estado($1)`, [cli]).then((r) => r.rows[0]));
const habilitar = (ctx, v, cli = C) => como(db, ctx, (tx) => tx.query(`select ${S}.activacion_envio_habilitar($1, $2)`, [cli, v]));
const historial = (ctx, cli = C) => como(db, ctx, (tx) => tx.query(`select * from ${S}.activacion_envio_historial($1)`, [cli]).then((r) => r.rows));
const servicio = { rol: "service_role", claims: { role: "service_role" } };

test("el envío real arranca APAGADO, tenga o no configuración el cliente", async () => {
  assert.equal((await estado(MKT)).habilitado, false);
  assert.equal((await estado(MKT, OTRO)).habilitado, false, "sin fila en activacion_config también está apagado");
});
test("solo Marketing lo ve, lo enciende y lee el historial; anónimo y General no", async () => {
  await assert.rejects(estado(GEN), /solo para el rol Marketing/);
  await assert.rejects(habilitar(GEN, true), /solo para el rol Marketing/);
  await assert.rejects(historial(GEN), /solo para el rol Marketing/);
  await assert.rejects(como(db, { rol: "anon" }, (tx) => tx.query(`select * from ${S}.activacion_envio_estado($1)`, [C])), /permission denied/);
  assert.equal((await estado(MKT)).habilitado, false, "los intentos rechazados no cambiaron nada");
});
// Cada `como` se deshace al terminar: los pasos que dependen uno del otro van juntos en la misma transacción.
const q = (tx, sql, p = []) => tx.query(sql, p).then((r) => r.rows);
test("encender y apagar queda registrado con quién y cuándo", async () => {
  await como(db, MKT, async (tx) => {
    await q(tx, `select ${S}.activacion_envio_habilitar($1, true)`, [C]);
    const [e] = await q(tx, `select * from ${S}.activacion_envio_estado($1)`, [C]);
    assert.equal(e.habilitado, true); assert.equal(e.habilitado_por, "mkt@taquion.com.ar"); assert.ok(e.habilitado_en);
    await q(tx, `select ${S}.activacion_envio_habilitar($1, false)`, [C]);
    assert.equal((await q(tx, `select * from ${S}.activacion_envio_estado($1)`, [C]))[0].habilitado, false);
    const h = await q(tx, `select * from ${S}.activacion_envio_historial($1)`, [C]);
    assert.deepEqual(h.map((f) => f.tipo), ["deshabilitar", "habilitar"], "lo más nuevo primero");
    assert.ok(h.every((f) => f.usuario === "mkt@taquion.com.ar"));
  });
  assert.equal((await estado(MKT)).habilitado, false, "al deshacer la prueba vuelve a estar apagado");
});
test("un cliente sin fila de configuración se puede encender y un cliente inexistente no", async () => {
  await como(db, MKT, async (tx) => {
    await q(tx, `select ${S}.activacion_envio_habilitar($1, true)`, [OTRO]);
    assert.equal((await q(tx, `select * from ${S}.activacion_envio_estado($1)`, [OTRO]))[0].habilitado, true);
  });
  await assert.rejects(habilitar(MKT, true, "00000000-0000-0000-0000-0000000000ff"), /no existe/);
});
test("el registro lo escribe solo la función del servidor (service_role); el panel no toca las tablas", async () => {
  await como(db, servicio, async (tx) => {
    await q(tx, `insert into ${S}.activacion_envio_registro (cliente_id, tipo, usuario, campana, asunto, destinatarios) values ($1, 'prueba', 'mkt@taquion.com.ar', 'abc123def', 'Hola', 2), ($1, 'envio', 'mkt@taquion.com.ar', 'abc123def', 'Hola', 40)`, [C]);
    assert.equal((await q(tx, `select count(*)::int n from ${S}.activacion_envio_registro`))[0].n, 2);
  });
  await assert.rejects(como(db, servicio, (tx) => tx.query(`insert into ${S}.activacion_envio_registro (cliente_id, tipo) values ($1, 'cualquiera')`, [C])), /check constraint|violates/);
  await assert.rejects(como(db, MKT, (tx) => tx.query(`select * from ${S}.activacion_envio_registro`)), /permission denied/);
  await assert.rejects(como(db, MKT, (tx) => tx.query(`insert into ${S}.activacion_envio_registro (cliente_id, tipo) values ($1, 'envio')`, [C])), /permission denied/);
  await assert.rejects(como(db, MKT, (tx) => tx.query(`update ${S}.activacion_config set envio_habilitado = true`)), /permission denied/);
});
test("el historial de un cliente no muestra los movimientos de otro", async () => {
  await como(db, servicio, async (tx) => {
    await q(tx, `insert into ${S}.activacion_envio_registro (cliente_id, tipo, campana) values ($1, 'prueba', 'abc123def'), ($2, 'prueba', 'zzz999zzz')`, [C, OTRO]);
    await tx.exec(`reset role`);
    await tx.exec(`set local role authenticated`);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: "authenticated", ...MKT.claims })]);
    const h = await q(tx, `select * from ${S}.activacion_envio_historial($1)`, [OTRO]);
    assert.deepEqual(h.map((f) => f.campana), ["zzz999zzz"]);
  });
});
