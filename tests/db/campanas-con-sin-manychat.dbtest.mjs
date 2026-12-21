// Pruebas de las campañas con ManyChat / sin ManyChat (db/082) sobre un Postgres local con TODAS las migraciones del repo.
// Lo más importante: lo que ya estaba configurado no cambia. Correr: npm run test:db (no toca ninguna base real).
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { nuevaBase, como } from "./harness.mjs";
import fs from "node:fs";

const S = "crm_comunidades_v2";
const CLI = "00000000-0000-0000-0000-0000000000c1";
const PAL = "00000000-0000-0000-0000-0000000000a1", GEN = "00000000-0000-0000-0000-0000000000a2";
const BARRIO = "TQN_TRAFICO_WHATSAPP", GLOB = "TQN_LEADS_INSTAGRAM", INTE = "TQN_INTE_MANUAL", NOCUENTA = "TQN_LEADS_WHATSAPP";
let db;
const U = {};

before(async () => {
  // Base hasta la 081 (como estaba en producción), con reglas YA configuradas; después se aplica la 082 sobre eso.
  const { migraciones } = await import("./harness.mjs");
  db = await nuevaBase(migraciones({ hasta: 81 }));
  await db.exec(`
    set search_path = crm_comunidades_v2, public;
    create table windsor_raw.facebook_ads ("date" date, account_id text, campaign text, adset_name text, spend numeric, impressions numeric, clicks numeric,
      actions_onsite_conversion_messaging_conversation_started_7d numeric, actions_onsite_conversion_lead_grouped numeric);
    insert into windsor_raw.facebook_ads values
      ('2026-10-20', 'acc', '${BARRIO}', 'PALERMO', 200, 20, 2, 5, 0),
      ('2026-10-20', 'acc', '${GLOB}', 'A', 1000, 100, 10, 7, 0),
      ('2026-10-21', 'acc', '${GLOB}', 'A', 300, 30, 3, 1, 0),
      ('2026-10-20', 'acc', '${INTE}', 'POST', 4000, 4000, 400, 1, 0),
      ('2026-10-21', 'acc', '${INTE}', 'DARK', 1500, 1500, 150, 0, 0),
      ('2026-10-20', 'acc', '${NOCUENTA}', 'X', 50, 5, 1, 1, 0);
    insert into cliente (id, nombre, slug) values ('${CLI}', 'Cliente Uno', 'cliente-uno');
    insert into comunidad (id, cliente_id, nombre, miembros_iniciales, miembros_finales, oculta) values
      ('${PAL}', '${CLI}', 'Palermo', 10, 12, false), ('${GEN}', '${CLI}', 'Cliente Uno (general)', 5, 8, true);
    insert into usuario_crm (email, rol, admin) values ('general@taquion.com.ar', 'general', false), ('mkt@taquion.com.ar', 'marketing', false);
    -- Configuración "de antes": barrio -> Palermo, global, INTE -> (general) oculta, y una que no cuenta.
    insert into comunidad_meta_origen (cliente_id, comunidad_id, campana_nombre, adset_nombre, cuenta) values
      ('${CLI}', '${PAL}', '${BARRIO}', 'PALERMO', true),
      ('${CLI}', null, '${GLOB}', null, true),
      ('${CLI}', '${GEN}', '${INTE}', null, true),
      ('${CLI}', '${PAL}', '${NOCUENTA}', null, false);
  `);
  await db.query(`select * from ${S}.sincronizar_meta_desde_windsor('windsor_raw.facebook_ads')`);
  for (const email of ["general@taquion.com.ar", "mkt@taquion.com.ar"]) {
    const { rows: [u] } = await db.query(`insert into auth.users (email) values ($1) returning id`, [email]);
    const { rows: [s] } = await db.query(`insert into auth.sessions (user_id, created_at) values ($1, now() - interval '1 hour') returning id`, [u.id]);
    U[email.split("@")[0]] = { id: u.id, email, sesion: s.id };
  }
});

const sesion = (k) => ({ rol: "authenticated", claims: { sub: U[k].id, email: U[k].email, session_id: U[k].sesion } });
const SERVICIO = { rol: "service_role" };
const q = (ctx, sql, params = []) => como(db, ctx, (tx) => tx.query(sql, params)).then((r) => r.rows);
const persistente = (ctx, fn) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${ctx.rol}`);
  await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: ctx.rol, ...(ctx.claims || {}) })]);
  return fn(tx);
});
const guardar = (ctx, camp, adset, accion, comunidad = null, cliente = null, canal = null) =>
  persistente(ctx, (tx) => tx.query(`select ${S}.guardar_regla_campana($1, $2, $3, $4::uuid, null, 'prueba', $5::uuid, $6)`, [camp, adset, accion, comunidad, cliente, canal]));
const sincronizar = () => db.query(`select * from ${S}.sincronizar_meta_desde_windsor('windsor_raw.facebook_ads')`);
const glob = (c = "mkt") => q(sesion(c), `select * from ${S}.metricas_globales_cliente('${CLI}', null, null)`).then((r) => r[0]);
const canales = () => q(SERVICIO, `select campana_nombre, canal, cuenta from ${S}.comunidad_meta_origen order by campana_nombre`);

let antes;   // lo que devolvían las funciones ANTES de aplicar la 082
test("línea de base: lo que devuelve la base hasta la 081", async () => {
  antes = {
    glob: await glob(),
    desglose: await q(sesion("mkt"), `select campana, adset, comunidad_nombre, inversion::float as inversion from ${S}.desglose_campanas('${CLI}', null, null, null) order by 1, 2, 3`),
    camp: await q(sesion("mkt"), `select campana, adset, regla_id is not null as con_regla, cuenta, comunidad_id from ${S}.campanas_windsor(90, 'windsor_raw.facebook_ads') order by 1, 2`),
  };
  assert.equal(Number(antes.glob.inversion), 1300);
  assert.equal(antes.desglose.length, 4);   // barrio, global (1 conjunto), INTE POST y DARK (en la (general) oculta)
});

test("aplicar la 082 no cambia nada de lo ya configurado", async () => {
  await db.exec(fs.readFileSync(new URL("../../db/082_campanas_con_y_sin_manychat.sql", import.meta.url), "utf8"));
  await db.exec(fs.readFileSync(new URL("../../db/082_campanas_con_y_sin_manychat.sql", import.meta.url), "utf8"));   // idempotente
  assert.deepEqual(await glob(), antes.glob);
  assert.deepEqual(await q(sesion("mkt"), `select campana, adset, comunidad_nombre, inversion::float as inversion from ${S}.desglose_campanas('${CLI}', null, null, null) order by 1, 2, 3`), antes.desglose);
  const camp = await q(sesion("mkt"), `select campana, adset, regla_id is not null as con_regla, cuenta, comunidad_id from ${S}.campanas_windsor(90, 'windsor_raw.facebook_ads') order by 1, 2`);
  assert.deepEqual(camp, antes.camp);
  assert.deepEqual((await q(sesion("mkt"), `select * from ${S}.campanas_sin_manychat('${CLI}', null, null)`)), []);
});

test("las reglas que ya funcionaban quedan 'con ManyChat'; INTE (en la (general) oculta) y la que no cuenta quedan sin clasificar", async () => {
  const c = Object.fromEntries((await canales()).map((x) => [x.campana_nombre, x.canal]));
  assert.equal(c[BARRIO], "manychat");
  assert.equal(c[GLOB], "manychat");
  assert.equal(c[INTE], null);
  assert.equal(c[NOCUENTA], null);
});

test("un panel viejo (sin canal) sigue funcionando y no marca nada", async () => {
  await persistente(sesion("mkt"), (tx) => tx.query(`select ${S}.guardar_regla_campana($1, null, 'cuenta_global', null, null, 'prueba', $2::uuid)`, [GLOB, CLI]));
  assert.equal((await canales()).find((x) => x.campana_nombre === GLOB).canal, null);
  assert.equal(Number((await glob()).inversion), 1300);   // sigue sumando igual
  await guardar(sesion("mkt"), GLOB, null, "cuenta_global", null, CLI, "manychat");   // se vuelve a dejar con ManyChat
  assert.equal((await canales()).find((x) => x.campana_nombre === GLOB).canal, "manychat");
});

test("INTE pasa a 'sin ManyChat': sale de los totales del cliente y del desglose, y aparece en su propio bloque", async () => {
  await guardar(sesion("mkt"), INTE, null, "cuenta_global", null, CLI, "sin_manychat");
  await sincronizar();
  // El gasto se guarda igual que siempre (global del cliente), pero la fila global y los totales ya no lo incluyen.
  assert.equal(Number((await q(SERVICIO, `select sum(inversion)::float as t from ${S}.meta_ads_metrica_global where cliente_id = '${CLI}'`))[0].t), 6800);
  const g = await glob();
  assert.equal(Number(g.inversion), 1300);   // solo la global CON ManyChat
  assert.equal(Number(g.conversaciones_meta), 8);
  const d = await q(sesion("mkt"), `select distinct campana from ${S}.desglose_campanas('${CLI}', null, null, null)`);
  assert.ok(!d.some((x) => x.campana === INTE));
  const b = await q(sesion("mkt"), `select campana, conjuntos, inversion::float as inversion, clics, ultimo_dia::text as ultimo_dia from ${S}.campanas_sin_manychat('${CLI}', null, null)`);
  assert.deepEqual(b, [{ campana: INTE, conjuntos: 2, inversion: 5500, clics: 550, ultimo_dia: "2026-10-21" }]);
  const rango = await q(sesion("mkt"), `select inversion::float as inversion from ${S}.campanas_sin_manychat('${CLI}', '2026-10-21', '2026-10-21')`);
  assert.deepEqual(rango, [{ inversion: 1500 }]);
});

test("General ve los conteos pero no la inversión del bloque; sin sesión nada", async () => {
  const [b] = await q(sesion("general"), `select inversion, clics from ${S}.campanas_sin_manychat('${CLI}', null, null)`);
  assert.equal(b.inversion, null);
  assert.equal(Number(b.clics), 550);
  assert.equal((await glob("general")).inversion, null);
  await assert.rejects(q({ rol: "anon" }, `select * from ${S}.campanas_sin_manychat('${CLI}', null, null)`), /permission denied/);
});

test("'sin ManyChat' solo vale como campaña global; el historial guarda el canal", async () => {
  await assert.rejects(guardar(sesion("mkt"), INTE, null, "cuenta", PAL, null, "sin_manychat"), /bloque aparte/);
  await assert.rejects(guardar(sesion("mkt"), INTE, null, "cuenta_global", null, CLI, "otra_cosa"), /Canal inválido/);
  const h = await q(SERVICIO, `select destino, despues from ${S}.campania_regla_historial where campana = '${INTE}' order by cambiado_en desc limit 1`);
  assert.equal(h[0].destino, "Cliente Uno / campañas sin ManyChat");
  assert.equal(h[0].despues[0].canal, "sin_manychat");
});

test("volver INTE a 'con ManyChat' o dejarla sin asignar lo devuelve a los totales o lo saca", async () => {
  await guardar(sesion("mkt"), INTE, null, "cuenta_global", null, CLI, "manychat");
  await sincronizar();
  assert.equal(Number((await glob()).inversion), 6800);
  assert.deepEqual(await q(sesion("mkt"), `select * from ${S}.campanas_sin_manychat('${CLI}', null, null)`), []);
  await guardar(sesion("mkt"), INTE, null, "cuenta_global", null, CLI, "sin_manychat");
  await guardar(sesion("mkt"), INTE, null, "no_cuenta");   // no cuenta: sale de todos lados y conserva la regla
  await sincronizar();
  assert.equal(Number((await glob()).inversion), 1300);
  assert.deepEqual(await q(sesion("mkt"), `select * from ${S}.campanas_sin_manychat('${CLI}', null, null)`), []);
});

test("la regla de un conjunto gana sobre la de toda la campaña también para el canal", async () => {
  await guardar(sesion("mkt"), INTE, null, "cuenta_global", null, CLI, "sin_manychat");
  await guardar(sesion("mkt"), INTE, "DARK", "cuenta_global", null, CLI, "manychat");   // un conjunto vuelve a ManyChat
  await sincronizar();
  const b = await q(sesion("mkt"), `select inversion::float as inversion, conjuntos from ${S}.campanas_sin_manychat('${CLI}', null, null)`);
  assert.deepEqual(b, [{ inversion: 4000, conjuntos: 1 }]);   // solo POST
  assert.equal(Number((await glob()).inversion), 2800);        // 1300 + DARK 1500
});

test("la carga por anuncio no falla con una campaña global (sin comunidad) y sigue guardando los anuncios de las comunidades (db/083)", async () => {
  await guardar(sesion("mkt"), INTE, null, "cuenta_global", null, CLI, "sin_manychat");
  const f = (o) => ({ d: "2026-10-20", account_id: "acc", campaign: BARRIO, adset_name: "PALERMO", ad_id: "A1", ad_name: "P1", spend: "10", impressions: "100", clicks: "5", lc: "4", conv: "2", ...o });
  const filas = JSON.stringify([f({}), f({ campaign: INTE, adset_name: "POST", ad_id: "A2", ad_name: "I1" })]);
  const aplicar = () => db.query(`select * from ${S}.meta_anuncios_aplicar($1::jsonb, '2026-10-20', '2026-10-20')`, [filas]);
  await assert.rejects(aplicar(), /comunidad_id/);   // el error de antes de la 083: la carga entera fallaba
  await db.exec(fs.readFileSync(new URL("../../db/083_anuncios_ignoran_campanas_globales.sql", import.meta.url), "utf8"));
  const r = await aplicar();
  assert.equal(r.rows[0].registros_escritos, 1);   // el de Palermo; el global no va por anuncio
  assert.deepEqual((await q(SERVICIO, `select ad_id from ${S}.meta_ads_anuncio_metrica`)).map((x) => x.ad_id), ["A1"]);
});
