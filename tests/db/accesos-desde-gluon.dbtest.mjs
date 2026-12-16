// Pruebas de db/077 y db/078 (accesos del CRM desde Taquion Gluon) sobre un Postgres local con TODAS las migraciones del repo:
// la función que sincroniza una fila con la base central, la marca de «la central manda» y la pestaña Usuarios de solo lectura.
// Correr: npm run test:db (usa @electric-sql/pglite, no toca ninguna base real).
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";

let db;
const U = {}; // usuario → { id, email, sesion }
const S = "crm_comunidades_v2";
const SVC = { rol: "service_role" };
const ANON = { rol: "anon" };

before(async () => {
  db = await nuevaBase();
  await db.exec(`
    insert into ${S}.cliente (id, nombre, slug) values ('00000000-0000-0000-0000-0000000000c1', 'Cliente Uno', 'cliente-uno');
    insert into ${S}.comunidad (cliente_id, nombre) values ('00000000-0000-0000-0000-0000000000c1', 'Comunidad Norte');
    insert into ${S}.usuario_crm (email, rol, admin) values ('general@taquion.com.ar', 'general', false), ('mkt@taquion.com.ar', 'marketing', false);
  `);
  for (const email of ["felipe.pampin@taquion.com.ar", "general@taquion.com.ar", "mkt@taquion.com.ar", "proveedora@estudio.com.ar"]) {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id) values ($1) returning id`, [u.id]);
    U[email.split(/[@.]/)[0]] = { id: u.id, email, sesion: s.id };
  }
});

const sesion = (k) => ({ rol: "authenticated", claims: { sub: U[k].id, email: U[k].email, session_id: U[k].sesion } });
const filas = async (ctx, sql, params = []) => (await como(db, ctx, (tx) => tx.query(sql, params))).rows;
const falla = (ctx, sql, re, params = []) => assert.rejects(como(db, ctx, (tx) => tx.query(sql, params)), re);
const sincronizar = (tx, email, rol, admin = false) =>
  tx.query(`select ${S}.sincronizar_usuario_crm($1, $2, $3) as r`, [email, rol, admin]).then((r) => r.rows[0].r);
const estado = (tx) => tx.query(`select * from ${S}.acceso_central`).then((r) => r.rows[0]);
// Pasa la sesión del pedido a otra persona (para ver lo que ve ella dentro de la misma transacción).
const pasarA = async (tx, k) => {
  await tx.exec(`reset role`);
  await tx.exec(`set local role authenticated`);
  await tx.query(`select set_config('request.jwt.claims', $1, true)`,
    [JSON.stringify({ role: "authenticated", sub: U[k].id, email: U[k].email, session_id: U[k].sesion })]);
};

// ---------------------------------------------------------------------------
test("recién aplicada no cambia nada: la central no manda, la pestaña Usuarios sigue editable y hay una sola fila de estado", async () => {
  const e = (await db.query(`select * from ${S}.acceso_central`)).rows;
  assert.equal(e.length, 1);
  assert.equal(e[0].central_manda, false);
  assert.equal(e[0].centralizado_en, null);
  await assert.rejects(db.query(`insert into ${S}.acceso_central (id) values (false)`), /check/i, "no puede haber otra fila");

  const r = await como(db, sesion("felipe"), async (tx) => {
    const lista = (await tx.query(`select ${S}.usuarios_crm() as r`)).rows[0].r;
    const alta = (await tx.query(`select ${S}.guardar_usuario_crm('nueva@taquion.com.ar', 'general', false) as u`)).rows[0].u;
    const baja = (await tx.query(`select ${S}.quitar_usuario_crm('nueva@taquion.com.ar') as ok`)).rows[0].ok;
    return { lista, alta, baja };
  });
  assert.equal(r.lista.central.manda, false);
  assert.equal(r.lista.usuarios.filter((u) => u.fijo).length, 3);
  assert.equal(r.alta.email, "nueva@taquion.com.ar");
  assert.equal(r.baja, true);
  await falla(sesion("felipe"), `select ${S}.guardar_usuario_crm('alguien@gmail.com', 'general', false)`, /@taquion\.com\.ar/);
});

test("sincronizar_usuario_crm: solo la clave de servicio (o una conexión directa); nadie desde el panel", async () => {
  await falla(ANON, `select ${S}.sincronizar_usuario_crm('x@taquion.com.ar', 'marketing', true)`, /permission denied/);
  for (const k of ["felipe", "mkt", "general"]) {
    await falla(sesion(k), `select ${S}.sincronizar_usuario_crm('x@taquion.com.ar', 'marketing', true)`, /permission denied/);
    await falla(sesion(k), `select ${S}.anotar_central(true)`, /permission denied/);
  }
  await falla(ANON, `select ${S}.anotar_central(true)`, /permission denied/);
  assert.equal(await como(db, SVC, (tx) => sincronizar(tx, "x@taquion.com.ar", "marketing", true)), "alta");

  // Aunque alguien le diera el permiso por error a las sesiones del panel, la función misma lo rechaza.
  const DESHACER = new Error("deshacer");
  await assert.rejects(db.transaction(async (tx) => {
    await tx.exec(`grant execute on function ${S}.sincronizar_usuario_crm(text, text, boolean), ${S}.anotar_central(boolean, integer, jsonb, text) to authenticated`);
    await pasarA(tx, "felipe");
    await assert.rejects(tx.query(`select ${S}.sincronizar_usuario_crm('x@taquion.com.ar', 'marketing', true)`), /Solo la sincronización/);
    throw DESHACER;
  }), (e) => e === DESHACER);
  await assert.rejects(db.transaction(async (tx) => {
    await tx.exec(`grant execute on function ${S}.anotar_central(boolean, integer, jsonb, text) to authenticated`);
    await pasarA(tx, "felipe");
    await assert.rejects(tx.query(`select ${S}.anotar_central(true)`), /Solo la sincronización/);
    throw DESHACER;
  }), (e) => e === DESHACER);

  // Conexión directa (SQL Editor): sin JWT, pasa. Se deshace para no dejar la marca puesta.
  await assert.rejects(db.transaction(async (tx) => {
    assert.equal(await sincronizar(tx, "directa@taquion.com.ar", "general"), "alta");
    throw DESHACER;
  }), (e) => e === DESHACER);
});

test("sincronizar_usuario_crm: alta (de cualquier dominio), cambio, sin cambios y baja, con auditoría a nombre de Taquion Gluon", async () => {
  const r = await como(db, SVC, async (tx) => {
    const pasos = [];
    pasos.push(await sincronizar(tx, "  Proveedora@Estudio.com.ar ", "general"));           // alta, mail de afuera, se normaliza
    pasos.push(await sincronizar(tx, "proveedora@estudio.com.ar", "general"));               // igual
    pasos.push(await sincronizar(tx, "proveedora@estudio.com.ar", "marketing", true));       // cambio (nivel admin)
    const fila = (await tx.query(`select * from ${S}.usuario_crm where email = 'proveedora@estudio.com.ar'`)).rows[0];
    pasos.push(await sincronizar(tx, "proveedora@estudio.com.ar", null));                    // baja
    pasos.push(await sincronizar(tx, "proveedora@estudio.com.ar", null));                    // ya no está
    const queda = (await tx.query(`select count(*)::int as n from ${S}.usuario_crm where email = 'proveedora@estudio.com.ar'`)).rows[0].n;
    const aud = (await tx.query(`select por, accion, email, rol, admin from ${S}.usuario_crm_auditoria where email = 'proveedora@estudio.com.ar' order by id`)).rows;
    return { pasos, fila, queda, aud };
  });
  assert.deepEqual(r.pasos, ["alta", "sin_cambios", "cambio", "baja", "sin_cambios"]);
  assert.equal(r.fila.rol, "marketing");
  assert.equal(r.fila.admin, true);
  assert.equal(r.fila.fijo, false);
  assert.equal(r.fila.creado_por, "Taquion Gluon");
  assert.equal(r.fila.actualizado_por, "Taquion Gluon");
  assert.equal(r.queda, 0);
  assert.deepEqual(r.aud, [
    { por: "Taquion Gluon", accion: "alta", email: "proveedora@estudio.com.ar", rol: "general", admin: false },
    { por: "Taquion Gluon", accion: "cambio", email: "proveedora@estudio.com.ar", rol: "marketing", admin: true },
    { por: "Taquion Gluon", accion: "baja", email: "proveedora@estudio.com.ar", rol: "marketing", admin: true },
  ]);
});

test("sincronizar_usuario_crm: rechaza lo que no es un mail o un rol del CRM, y a un usuario fijo no lo toca", async () => {
  await falla(SVC, `select ${S}.sincronizar_usuario_crm('sin-arroba', 'general')`, /email no es válido/);
  await falla(SVC, `select ${S}.sincronizar_usuario_crm('a b@x.com', 'general')`, /email no es válido/);
  await falla(SVC, `select ${S}.sincronizar_usuario_crm('alguien@sin-punto', 'general')`, /email no es válido/);   // la central tampoco lo acepta
  await falla(SVC, `select ${S}.sincronizar_usuario_crm(null, 'general')`, /email no es válido/);
  await falla(SVC, `select ${S}.sincronizar_usuario_crm('x@taquion.com.ar', 'admin')`, /Rol inválido/);

  const r = await como(db, SVC, async (tx) => {
    const cambio = await sincronizar(tx, "felipe.pampin@taquion.com.ar", "general", false);
    const baja = await sincronizar(tx, "marketing@taquion.com.ar", null);
    const fijos = (await tx.query(`select email, rol, admin from ${S}.usuario_crm where fijo order by email`)).rows;
    const aud = (await tx.query(`select count(*)::int as n from ${S}.usuario_crm_auditoria`)).rows[0].n;
    return { cambio, baja, fijos, aud };
  });
  assert.equal(r.cambio, "fijo");
  assert.equal(r.baja, "fijo");
  assert.equal(r.fijos.length, 3);
  assert.ok(r.fijos.every((u) => u.rol === "marketing" && u.admin === true), "los fijos siguen como estaban");
  assert.equal(r.aud, 0, "no queda auditoría de un cambio que no se hizo");
});

test("lo que la central sincroniza es lo que autoriza la base: el proveedor de afuera ve según su rol y la baja rige en el pedido siguiente", async () => {
  const visto = await como(db, SVC, async (tx) => {
    await sincronizar(tx, "proveedora@estudio.com.ar", "general");
    await pasarA(tx, "proveedora");
    const general = { acceso: (await tx.query(`select * from ${S}.mi_acceso()`)).rows, comunidades: (await tx.query(`select * from ${S}.comunidad`)).rows.length };
    await tx.exec(`reset role`);
    await tx.query(`select set_config('request.jwt.claims', '', true)`);
    await sincronizar(tx, "proveedora@estudio.com.ar", "marketing", true);     // le subieron el nivel a admin en Gluon
    await pasarA(tx, "proveedora");
    const admin = (await tx.query(`select * from ${S}.mi_acceso()`)).rows;
    await tx.exec(`reset role`);
    await tx.query(`select set_config('request.jwt.claims', '', true)`);
    await sincronizar(tx, "proveedora@estudio.com.ar", null);                  // le quitaron el acceso
    await pasarA(tx, "proveedora");
    const despues = { acceso: (await tx.query(`select * from ${S}.mi_acceso()`)).rows, comunidades: (await tx.query(`select * from ${S}.comunidad`)).rows.length };
    return { general, admin, despues };
  });
  assert.deepEqual(visto.general, { acceso: [{ email: "proveedora@estudio.com.ar", rol: "general", admin: false }], comunidades: 1 });
  assert.deepEqual(visto.admin, [{ email: "proveedora@estudio.com.ar", rol: "marketing", admin: true }]);
  assert.deepEqual(visto.despues, { acceso: [], comunidades: 0 });
});

test("cuando la central manda: queda la marca, la pestaña Usuarios pasa a solo lectura y la base rechaza altas, cambios y bajas", async () => {
  const r = await como(db, SVC, async (tx) => {
    const antes = await estado(tx);
    await sincronizar(tx, "mkt@taquion.com.ar", "marketing", false);   // sin cambios en la fila, pero se llamó: la central manda
    const despues = await estado(tx);
    await pasarA(tx, "felipe");
    const lista = (await tx.query(`select ${S}.usuarios_crm() as r`)).rows[0].r;
    const errores = [];
    for (const sql of [
      `select ${S}.guardar_usuario_crm('nueva@taquion.com.ar', 'general', false)`,
      `select ${S}.guardar_usuario_crm('general@taquion.com.ar', 'marketing', false)`,
      `select ${S}.quitar_usuario_crm('general@taquion.com.ar')`,
    ]) {
      await tx.exec(`savepoint intento`);
      errores.push(await tx.query(sql).then(() => "pasó", (e) => e.message));
      await tx.exec(`rollback to savepoint intento`);
    }
    const quedan = (await tx.query(`select ${S}.usuarios_crm() as r`)).rows[0].r.usuarios.map((u) => u.email);
    return { antes, despues, lista, errores, quedan };
  });
  assert.equal(r.antes.central_manda, false);
  assert.equal(r.despues.central_manda, true);
  assert.ok(r.despues.centralizado_en && r.despues.ultima_respuesta_en);
  assert.equal(r.lista.central.manda, true);
  assert.ok(r.lista.central.centralizado_en);
  assert.deepEqual(r.errores, Array(3).fill("Los accesos al CRM se administran desde Taquion Gluon."));
  assert.ok(r.quedan.includes("general@taquion.com.ar") && !r.quedan.includes("nueva@taquion.com.ar"));
  // Quien no es administrador sigue recibiendo el rechazo de siempre, antes que el de Gluon.
  await falla(sesion("mkt"), `select ${S}.guardar_usuario_crm('nueva@taquion.com.ar', 'general', false)`, /Solo un administrador/);
});

test("anotar_central: guarda lo que contestó la central; la marca de «ya mandó» se pone una vez y no se saca sola", async () => {
  const r = await como(db, SVC, async (tx) => {
    const anotar = (sql) => tx.query(`select ${S}.anotar_central(${sql})`);
    await anotar(`p_central => false`);
    const a = await estado(tx);
    await anotar(`p_sembrados => 4`);
    const b = await estado(tx);
    await anotar(`p_central => true, p_resumen => '{"revisados": 2, "bajas": 1}'`);
    const c = await estado(tx);
    await anotar(`p_error => 'la central no respondió a tiempo ' || repeat('x', 400)`);
    const d = await estado(tx);
    await anotar(`p_central => false`);                                // deshicieron el pase en Gluon
    const e = await estado(tx);
    await pasarA(tx, "felipe");
    const alta = (await tx.query(`select ${S}.guardar_usuario_crm('nueva@taquion.com.ar', 'general', false) as u`)).rows[0].u;
    return { a, b, c, d, e, alta };
  });
  assert.equal(r.a.central_manda, false);
  assert.equal(r.a.centralizado_en, null);
  assert.ok(r.a.ultima_respuesta_en);
  assert.equal(r.b.ultima_siembra_agregados, 4);
  assert.ok(r.b.ultima_siembra_en);
  assert.equal(r.b.central_manda, false, "lo que viene en null no se toca");
  assert.equal(r.c.central_manda, true);
  assert.ok(r.c.centralizado_en);
  assert.deepEqual(r.c.ultima_reconciliacion, { revisados: 2, bajas: 1 });
  assert.equal(r.c.ultima_siembra_agregados, 4);
  assert.equal(r.d.ultimo_error.length, 300, "el error se guarda recortado");
  assert.ok(r.d.ultimo_error_en);
  assert.equal(r.d.central_manda, true);
  assert.equal(r.e.central_manda, false);
  assert.deepEqual(r.e.centralizado_en, r.c.centralizado_en, "la marca queda aunque la central vuelva a decir que no manda");
  assert.equal(r.alta.email, "nueva@taquion.com.ar", "con la central sin mandar, la pestaña vuelve a ser editable");
});

test("acceso_central: desde el panel no se lee; la clave de servicio la lee pero no la escribe a mano", async () => {
  await falla(ANON, `select * from ${S}.acceso_central`, /permission denied/);
  await falla(sesion("felipe"), `select * from ${S}.acceso_central`, /permission denied/);
  assert.equal((await filas(SVC, `select central_manda, centralizado_en, ultima_siembra_en from ${S}.acceso_central`)).length, 1);
  await falla(SVC, `update ${S}.acceso_central set centralizado_en = null`, /permission denied/);
  await falla(SVC, `delete from ${S}.acceso_central`, /permission denied/);
});

test("db/078: la reconciliación queda programada cada 15 minutos y no se puede disparar desde el panel", async () => {
  const { rows } = await db.query(`select jobname, schedule, command from cron.job where jobname = 'accesos-equipo-reconciliar'`);
  assert.deepEqual(rows, [{ jobname: "accesos-equipo-reconciliar", schedule: "*/15 * * * *", command: `select ${S}.reconciliar_accesos_programado()` }]);
  // La de Meta (db/075) sigue programada: son dos trabajos distintos.
  assert.equal((await db.query(`select count(*)::int as n from cron.job where jobname = 'meta-en-vivo-programado'`)).rows[0].n, 1);
  await falla(ANON, `select ${S}.reconciliar_accesos_programado()`, /permission denied/);
  await falla(sesion("felipe"), `select ${S}.reconciliar_accesos_programado()`, /permission denied/);
  // Sin el Vault (este Postgres de prueba no lo tiene) avisa qué falta en lugar de llamar a ningún lado.
  await assert.rejects(db.query(`select ${S}.reconciliar_accesos_programado()`), /Falta el Vault/);
});

test("db/078 con el Vault y pg_net: llama a la función accesos-equipo con la clave de servicio, sin cuerpo", async () => {
  const DESHACER = new Error("deshacer");
  let pedido = null;
  await assert.rejects(db.transaction(async (tx) => {
    // Vault y pg_net de mentira, solo para ver qué pedido arma (nada sale de este Postgres local).
    await tx.exec(`
      create schema vault;
      create table vault.decrypted_secrets (name text, decrypted_secret text);
      insert into vault.decrypted_secrets values ('crm_service_role_key', 'clave-de-servicio'), ('crm_project_url', 'https://proyecto.supabase.co/');
      create schema net;
      create table net.pedidos (id bigserial primary key, url text, headers jsonb, body jsonb, timeout_milliseconds int);
      create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as
        $$ insert into net.pedidos (url, headers, body, timeout_milliseconds) values (url, headers, body, timeout_milliseconds) returning id $$;
    `);
    await tx.query(`select ${S}.reconciliar_accesos_programado()`);
    pedido = (await tx.query(`select url, headers, body from net.pedidos`)).rows;
    throw DESHACER;
  }), (e) => e === DESHACER);
  assert.deepEqual(pedido, [{
    url: "https://proyecto.supabase.co/functions/v1/accesos-equipo",
    headers: { Authorization: "Bearer clave-de-servicio", "Content-Type": "application/json" },
    body: {},
  }]);
});
