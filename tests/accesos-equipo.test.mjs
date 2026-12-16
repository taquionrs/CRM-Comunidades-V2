// Pruebas de los accesos del CRM desde la base central «equipo» (Taquion Gluon): las reglas (supabase/functions/_shared/equipo.mjs),
// la conexión (_shared/equipo-central.mjs, con un postgres.js de mentira) y el pedido de la reconciliación (accesos-equipo/logica.mjs).
// La central y la base del CRM se simulan en memoria: nada sale de la máquina. Correr: npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
  AUTOR, MAIL_TESTIGO, PLATAFORMA, SIEMBRA_CADA_MS, crearLocal, decidirIngreso, describirError, leerAcceso, listaParaSembrar, mismaClave,
  nivelDeUsuario, planDeReconciliacion, reconciliar, resolverIngreso, rolDeNivel, sembrar,
} from "../supabase/functions/_shared/equipo.mjs";
import { crearCentral, leerConexion } from "../supabase/functions/_shared/equipo-central.mjs";
import { crearManejador } from "../supabase/functions/accesos-equipo/logica.mjs";

const URL_CENTRAL = "postgresql://equipo_plataformas.ref:clave-secreta@pooler.example.com:6543/postgres";
const silencio = () => {};

// ---------------------------------------------------------------------------
// Niveles
// ---------------------------------------------------------------------------
test("niveles de la central → rol del CRM: marketing y general son los roles; admin es Marketing + administrador; otro no entra", () => {
  assert.deepEqual(rolDeNivel("marketing"), { rol: "marketing", admin: false });
  assert.deepEqual(rolDeNivel("general"), { rol: "general", admin: false });
  assert.deepEqual(rolDeNivel("admin"), { rol: "marketing", admin: true });
  for (const raro of ["Admin", "analista", "", null, undefined, 7]) assert.equal(rolDeNivel(raro), null, String(raro));
});

test("rol del CRM → nivel para sembrar: el rol, o admin si es administrador con rol Marketing; un General administrador no sube a admin", () => {
  assert.equal(nivelDeUsuario({ rol: "marketing", admin: false }), "marketing");
  assert.equal(nivelDeUsuario({ rol: "general", admin: false }), "general");
  assert.equal(nivelDeUsuario({ rol: "marketing", admin: true }), "admin");
  assert.equal(nivelDeUsuario({ rol: "general", admin: true }), "general", "admin en la central es Marketing + ajustes: le daría la plata que hoy no ve");
  assert.equal(nivelDeUsuario({ rol: "otro", admin: true }), null);
  assert.equal(nivelDeUsuario(null), null);
  // Ida y vuelta: lo que se siembra vuelve como el mismo rol.
  for (const u of [{ rol: "marketing", admin: false }, { rol: "general", admin: false }, { rol: "marketing", admin: true }]) {
    assert.deepEqual(rolDeNivel(nivelDeUsuario(u)), u);
  }
});

test("leerAcceso: solo acepta la fila del contrato (central y permitido booleanos)", () => {
  assert.deepEqual(leerAcceso({ central: true, permitido: true, nivel: "admin", niveles: ["admin"], nombre: "Ana" }), { central: true, permitido: true, nivel: "admin" });
  assert.deepEqual(leerAcceso({ central: false, permitido: false, nivel: null }), { central: false, permitido: false, nivel: null });
  for (const mala of [undefined, null, {}, { central: "t", permitido: true }, { central: true, permitido: 1 }, { central: true }]) {
    assert.throws(() => leerAcceso(mala), /fila del contrato/);
  }
});

// ---------------------------------------------------------------------------
// La siembra
// ---------------------------------------------------------------------------
test("siembra: el JSON es [{ mail, niveles: [uno] }] con el mail normalizado; van los fijos; lo que no es un mail o no tiene rol no viaja", () => {
  const lista = listaParaSembrar([
    { email: "fija@taquion.com.ar", rol: "marketing", admin: true, fijo: true },
    { email: " Ana@Taquion.com.ar ", rol: "marketing", admin: false, fijo: false },
    { email: "beto@taquion.com.ar", rol: "general", admin: false, fijo: false },
    { email: "caro@taquion.com.ar", rol: "general", admin: true, fijo: false },
    { email: "sin-arroba", rol: "general", admin: false },
    { email: "dos@@taquion.com.ar", rol: "general", admin: false },
    { email: "sin-punto@localhost", rol: "general", admin: false },   // la central exige algo@algo.algo
    { email: "raro@taquion.com.ar", rol: "visitante", admin: false },
    { email: null, rol: "general" },
  ]);
  assert.deepEqual(lista, [
    { mail: "fija@taquion.com.ar", niveles: ["admin"] },
    { mail: "ana@taquion.com.ar", niveles: ["marketing"] },
    { mail: "beto@taquion.com.ar", niveles: ["general"] },
    { mail: "caro@taquion.com.ar", niveles: ["general"] },
  ]);
  assert.equal(JSON.stringify(lista[0]), '{"mail":"fija@taquion.com.ar","niveles":["admin"]}');
  assert.deepEqual(listaParaSembrar([]), []);
  assert.deepEqual(listaParaSembrar(null), []);
});

// ---------------------------------------------------------------------------
// La decisión del ingreso (contrato, 4.3)
// ---------------------------------------------------------------------------
const MKT = { rol: "marketing", admin: false, fijo: false };
const GEN = { rol: "general", admin: false, fijo: false };
const FIJO = { rol: "marketing", admin: true, fijo: true };
const decide = (s) => decidirIngreso({ configurada: true, dominioPropio: true, local: null, centralizado: false, central: null, ...s });
const SI = (nivel) => ({ central: true, permitido: true, nivel });
const NO = { central: true, permitido: false, nivel: null };
const NO_MANDA = { central: false, permitido: false, nivel: null };

test("decisión — sin la variable: decide la tabla local como siempre, y lo que diga la central ni se mira", () => {
  const sin = (s) => decide({ configurada: false, ...s });
  assert.deepEqual(sin({ local: MKT }), { entra: true, error: null, manda: "local", anotar: null, sembrar: false, sincronizar: null });
  assert.deepEqual(sin({ local: null }), { entra: false, error: "sin_alta", manda: "local", anotar: null, sembrar: false, sincronizar: null });
  assert.deepEqual(sin({ local: MKT, dominioPropio: false }), { entra: false, error: "dominio", manda: "local", anotar: null, sembrar: false, sincronizar: null });
  // Aunque llegara una respuesta de la central o la marca estuviera puesta: sin la variable no cuentan.
  assert.deepEqual(sin({ local: MKT, central: NO, centralizado: true }), sin({ local: MKT }));
  assert.deepEqual(sin({ local: null, central: SI("admin"), centralizado: true }), sin({ local: null }));
});

test("decisión — central = false: decide la tabla local como siempre y se siembra", () => {
  assert.deepEqual(decide({ central: NO_MANDA, local: GEN }), { entra: true, error: null, manda: "local", anotar: false, sembrar: true, sincronizar: null });
  assert.deepEqual(decide({ central: NO_MANDA, local: null }), { entra: false, error: "sin_alta", manda: "local", anotar: false, sembrar: true, sincronizar: null });
  assert.equal(decide({ central: NO_MANDA, local: MKT, dominioPropio: false }).error, "dominio");
  // Aunque la central ya tenga cargado a alguien: mientras no mande, lo que dice no tiene efecto.
  assert.equal(decide({ central: { central: false, permitido: true, nivel: "admin" }, local: null }).error, "sin_alta");
  // Y aunque alguna vez haya mandado (volvieron atrás el pase en Gluon): si contesta que no manda, decide la lista local.
  assert.equal(decide({ central: NO_MANDA, local: GEN, centralizado: true }).entra, true);
});

test("decisión — central = true y permite: entra con cada nivel y su fila local queda como dice la central", () => {
  assert.deepEqual(decide({ central: SI("marketing") }), { entra: true, error: null, manda: "central", anotar: true, sembrar: false, sincronizar: { rol: "marketing", admin: false } });
  assert.deepEqual(decide({ central: SI("general") }).sincronizar, { rol: "general", admin: false });
  assert.deepEqual(decide({ central: SI("admin") }).sincronizar, { rol: "marketing", admin: true });
  // Con la fila ya igual no hay nada que escribir.
  assert.equal(decide({ central: SI("marketing"), local: MKT }).sincronizar, null);
  assert.equal(decide({ central: SI("general"), local: GEN }).sincronizar, null);
  assert.equal(decide({ central: SI("admin"), local: { rol: "marketing", admin: true, fijo: false } }).sincronizar, null);
  // Con la fila distinta, se cambia: también para BAJAR un permiso.
  assert.deepEqual(decide({ central: SI("general"), local: MKT }).sincronizar, { rol: "general", admin: false });
  assert.deepEqual(decide({ central: SI("marketing"), local: { rol: "marketing", admin: true, fijo: false } }).sincronizar, { rol: "marketing", admin: false });
  assert.deepEqual(decide({ central: SI("admin"), local: GEN }).sincronizar, { rol: "marketing", admin: true });
});

test("decisión — central = true y permite a un mail de afuera de taquion.com.ar: entra (un proveedor habilitado por quien lidera el área)", () => {
  const d = decide({ central: SI("general"), dominioPropio: false });
  assert.equal(d.entra, true);
  assert.equal(d.manda, "central");
  assert.deepEqual(d.sincronizar, { rol: "general", admin: false });
});

test("decisión — central = true y no permite: no entra aunque la tabla local diga que sí, y esa fila se da de baja", () => {
  assert.deepEqual(decide({ central: NO, local: MKT }), { entra: false, error: "sin_acceso", manda: "central", anotar: true, sembrar: false, sincronizar: { baja: true } });
  assert.deepEqual(decide({ central: NO, local: null }), { entra: false, error: "sin_acceso", manda: "central", anotar: true, sembrar: false, sincronizar: null });
  assert.equal(decide({ central: NO, dominioPropio: false }).error, "sin_acceso", "con la central mandando el motivo ya no es el dominio");
  // Un nivel que el CRM no conoce vale lo mismo que un no.
  assert.deepEqual(decide({ central: SI("analista"), local: GEN }).sincronizar, { baja: true });
  assert.equal(decide({ central: SI("analista"), local: GEN }).entra, false);
  assert.equal(decide({ central: { central: true, permitido: true, nivel: null }, local: GEN }).entra, false);
});

test("decisión — la central no responde y nunca mandó: decide la tabla local como siempre (sin sembrar ni anotar)", () => {
  assert.deepEqual(decide({ central: null, centralizado: false, local: MKT }), { entra: true, error: null, manda: "local", anotar: null, sembrar: false, sincronizar: null });
  assert.equal(decide({ central: null, centralizado: false, local: null }).error, "sin_alta");
  assert.equal(decide({ central: null, centralizado: false, local: MKT, dominioPropio: false }).error, "dominio");
});

test("decisión — la central no responde después de haberse centralizado: nadie nuevo entra, tenga o no fila local", () => {
  assert.deepEqual(decide({ central: null, centralizado: true, local: MKT }), { entra: false, error: "sin_verificar", manda: "nadie", anotar: null, sembrar: false, sincronizar: null });
  assert.equal(decide({ central: null, centralizado: true, local: null }).error, "sin_verificar");
  assert.equal(decide({ central: null, centralizado: true, local: GEN, dominioPropio: false }).error, "sin_verificar");
});

test("decisión — los usuarios fijos son el acceso de emergencia: entran con su fila aunque la central diga que no o esté caída, y nunca se tocan", () => {
  assert.deepEqual(decide({ central: NO, local: FIJO }), { entra: true, error: null, manda: "emergencia", anotar: true, sembrar: false, sincronizar: null });
  assert.deepEqual(decide({ central: null, centralizado: true, local: FIJO }), { entra: true, error: null, manda: "emergencia", anotar: null, sembrar: false, sincronizar: null });
  // Si la central lo permite, entra igual; y aunque le haya dado otro nivel, su fila no cambia.
  assert.deepEqual(decide({ central: SI("general"), local: FIJO }), { entra: true, error: null, manda: "central", anotar: true, sembrar: false, sincronizar: null });
  // Mientras la central no manda, un fijo es un usuario más de la lista local.
  assert.equal(decide({ central: NO_MANDA, local: FIJO }).manda, "local");
  assert.equal(decide({ configurada: false, local: FIJO }).manda, "local");
});

test("decisión — en todas las combinaciones: lo que la central no confirmó no entra, y la fila local solo se escribe cuando la central manda", () => {
  const locales = [null, MKT, GEN, { rol: "marketing", admin: true, fijo: false }, FIJO];
  const centrales = [null, NO_MANDA, { central: false, permitido: true, nivel: "marketing" }, NO, SI("marketing"), SI("general"), SI("admin"), SI("otro")];
  let casos = 0;
  for (const configurada of [false, true]) for (const dominioPropio of [false, true]) for (const local of locales)
    for (const centralizado of [false, true]) for (const central of centrales) {
      casos++;
      const s = { configurada, dominioPropio, local, centralizado, central };
      const d = decidirIngreso(s);
      const etiqueta = JSON.stringify(s);
      const fijo = !!local && local.fijo;
      const comoSiempre = dominioPropio && !!local;
      assert.equal(d.error === null, d.entra, etiqueta);
      if (!configurada) {
        assert.equal(d.entra, comoSiempre, etiqueta);
        assert.deepEqual([d.anotar, d.sembrar, d.sincronizar], [null, false, null], etiqueta);
        continue;
      }
      if (central && central.central === false) {
        assert.equal(d.entra, comoSiempre, etiqueta);
        assert.deepEqual([d.anotar, d.sembrar, d.sincronizar], [false, true, null], etiqueta);
      } else if (central) {
        const permite = central.permitido && rolDeNivel(central.nivel) !== null;
        assert.equal(d.entra, permite || fijo, etiqueta);
        assert.equal(d.anotar, true, etiqueta);
        assert.equal(d.sembrar, false, etiqueta);
        if (local && local.fijo) assert.equal(d.sincronizar, null, etiqueta);
      } else {
        assert.equal(d.entra, centralizado ? fijo : comoSiempre, etiqueta);
        assert.deepEqual([d.anotar, d.sembrar, d.sincronizar], [null, false, null], etiqueta);
      }
    }
  assert.equal(casos, 2 * 2 * 5 * 2 * 8);
});

// ---------------------------------------------------------------------------
// El plan de la reconciliación
// ---------------------------------------------------------------------------
test("plan de reconciliación: baja a quien la central ya no permite, cambia el rol de quien cambió y no toca a los fijos ni a los que están igual", () => {
  const usuarios = [
    { email: "fija@taquion.com.ar", ...FIJO },
    { email: "ana@taquion.com.ar", ...MKT },
    { email: "beto@taquion.com.ar", ...GEN },
    { email: "caro@taquion.com.ar", ...MKT },
    { email: "dani@estudio.com.ar", ...GEN },
    { email: "eli@taquion.com.ar", rol: "marketing", admin: true, fijo: false },
  ];
  const respuestas = [
    { mail: "ana@taquion.com.ar", ...SI("marketing") },      // igual
    { mail: "beto@taquion.com.ar", ...NO },                  // se fue: baja
    { mail: "CARO@taquion.com.ar", ...SI("admin") },         // subió a admin
    { mail: "dani@estudio.com.ar", ...SI("analista") },      // nivel que el CRM no conoce: baja
    { mail: "eli@taquion.com.ar", ...SI("general") },        // bajó a general
  ];
  assert.deepEqual(planDeReconciliacion(usuarios, respuestas), {
    cambios: [
      { email: "beto@taquion.com.ar", baja: true },
      { email: "caro@taquion.com.ar", rol: "marketing", admin: true },
      { email: "dani@estudio.com.ar", baja: true },
      { email: "eli@taquion.com.ar", rol: "general", admin: false },
    ],
    resumen: { revisados: 5, bajas: 2, cambios: 2, sin_cambios: 1, fijos: 1 },
  });
});

test("plan de reconciliación: si falta la respuesta de alguien, o no vino con central = true, no propone nada (falla entero)", () => {
  const usuarios = [{ email: "ana@taquion.com.ar", ...MKT }, { email: "beto@taquion.com.ar", ...GEN }];
  assert.throws(() => planDeReconciliacion(usuarios, [{ mail: "ana@taquion.com.ar", ...SI("marketing") }]), /falta la respuesta/);
  assert.throws(() => planDeReconciliacion(usuarios, [{ mail: "ana@taquion.com.ar", ...SI("marketing") }, { mail: "beto@taquion.com.ar", ...NO_MANDA }]), /falta la respuesta/);
  assert.deepEqual(planDeReconciliacion([], []).cambios, []);
});

// ---------------------------------------------------------------------------
// Detalles que cuidan secretos
// ---------------------------------------------------------------------------
test("describirError: código y mensaje, sin la cadena de conexión (lleva la contraseña) y recortado", () => {
  assert.equal(describirError({ code: "28P01", message: "password authentication failed" }), "28P01 password authentication failed");
  const conUrl = describirError(new Error(`no se pudo conectar a ${URL_CENTRAL} (timeout)`));
  assert.ok(!conUrl.includes("clave-secreta") && conUrl.includes("postgresql://***"), conUrl);
  assert.equal(describirError("x".repeat(500)).length, 200);
  assert.equal(describirError(undefined), "undefined");
});

test("mismaClave: solo la clave exacta; vacías o de otro tipo, nunca", async () => {
  assert.equal(await mismaClave("service-key", "service-key"), true);
  assert.equal(await mismaClave("service-key", "service-kez"), false);
  assert.equal(await mismaClave("service-key", "service-key "), false);
  assert.equal(await mismaClave("", ""), false);
  assert.equal(await mismaClave(undefined, undefined), false);
  assert.equal(await mismaClave("x", null), false);
});

// ---------------------------------------------------------------------------
// La conexión a la central, con un postgres.js de mentira
// ---------------------------------------------------------------------------
/** Imita lo que se usa de postgres.js: la plantilla etiquetada, json(), begin() y end(). `responder(consulta, n)` decide qué contesta. */
function postgresFalso(responder) {
  const clientes = [];
  const fabrica = (url, opciones) => {
    const cliente = { url, opciones, consultas: [], cerrado: false };
    const sql = (partes, ...valores) => {
      const consulta = { texto: partes.join("$").replace(/\s+/g, " ").trim(), valores, cliente: clientes.indexOf(cliente) };
      cliente.consultas.push(consulta);
      return Promise.resolve().then(() => responder(consulta));
    };
    sql.json = (valor) => ({ json: valor });
    sql.begin = async (fn) => {
      cliente.consultas.push({ texto: "begin", valores: [] });
      try {
        const r = await fn(sql);
        cliente.consultas.push({ texto: "commit", valores: [] });
        return r;
      } catch (e) {
        cliente.consultas.push({ texto: "rollback", valores: [] });
        throw e;
      }
    };
    sql.end = async () => { cliente.cerrado = true; };
    clientes.push(cliente);
    return sql;
  };
  return { fabrica, clientes };
}

test("central: sin EQUIPO_DATABASE_URL no hay central (null), no se crea ningún cliente y ni se carga el cliente de Postgres", () => {
  const pg = postgresFalso(() => []);
  let cargas = 0;
  const cargarPostgres = () => { cargas++; throw new Error("no tenía que cargarse"); };
  for (const url of [undefined, null, "", "   "]) {
    assert.equal(crearCentral({ url, postgres: pg.fabrica }), null);
    assert.equal(crearCentral({ url, cargarPostgres }), null);
  }
  assert.equal(pg.clientes.length, 0);
  assert.equal(cargas, 0);
});

test("central: el cliente de Postgres se carga recién en la primera consulta, una sola vez aunque lleguen varias juntas", async () => {
  const pg = postgresFalso(() => [{ central: false, permitido: false, nivel: null }]);
  let cargas = 0;
  // Como lo cargan las funciones Edge: () => import("npm:postgres@…").then((m) => m.default)
  const cargarPostgres = async () => { cargas++; await new Promise((ok) => setTimeout(ok, 5)); return pg.fabrica; };
  const central = crearCentral({ url: URL_CENTRAL, cargarPostgres });
  assert.equal(cargas, 0, "crear la central no carga nada");
  await Promise.all([central.accesoA("ana@taquion.com.ar"), central.accesoA("beto@taquion.com.ar"), central.accesoA("caro@taquion.com.ar")]);
  assert.equal(cargas, 1);
  assert.equal(pg.clientes.length, 1, "y una sola conexión");
  await central.accesoA("dani@taquion.com.ar");
  await central.cerrar();
  await central.accesoA("eli@taquion.com.ar");   // después de soltar la conexión no hace falta volver a cargar el cliente
  assert.equal(cargas, 1);
  assert.equal(pg.clientes.length, 2);
});

test("central: si el cliente de Postgres no se puede cargar, esa consulta falla como una central que no responde y la siguiente lo reintenta", async () => {
  const pg = postgresFalso(() => [{ central: true, permitido: true, nivel: "general" }]);
  let cargas = 0;
  const central = crearCentral({ url: URL_CENTRAL, cargarPostgres: async () => { if (++cargas === 1) throw new Error("no se encontró el módulo"); return pg.fabrica; } });
  await assert.rejects(central.accesoA("ana@taquion.com.ar"), /^Error: no se pudo cargar el cliente de Postgres \(no se encontró el módulo\)$/);
  assert.deepEqual(await central.accesoA("ana@taquion.com.ar"), { central: true, permitido: true, nivel: "general" });
  assert.equal(cargas, 2);

  // Un módulo que no trae lo esperado, o una carga que no termina nunca: también es «no responde», dentro del tope.
  await assert.rejects(crearCentral({ url: URL_CENTRAL, cargarPostgres: async () => ({ otra: "cosa" }) }).accesoA("a@b.c"), /no se pudo cargar el cliente de Postgres/);
  await assert.rejects(crearCentral({ url: URL_CENTRAL, topeMs: 30, cargarPostgres: () => new Promise(() => {}) }).accesoA("a@b.c"), /no respondió a tiempo/);
  await assert.rejects(crearCentral({ url: URL_CENTRAL }).accesoA("a@b.c"), /no se pudo cargar el cliente de Postgres/);

  // En un ingreso eso es «la central no responde»: antes de centralizar decide la lista local; después, nadie nuevo entra.
  const rota = crearCentral({ url: URL_CENTRAL, cargarPostgres: async () => { throw new Error("no se encontró el módulo"); } });
  const antes = await resolverIngreso({ email: "ana@taquion.com.ar", dominioPropio: true, central: rota, local: localFalso({ usuarios: USUARIOS }), avisar: silencio });
  assert.equal(antes.entra, true);
  const despues = await resolverIngreso({ email: "ana@taquion.com.ar", dominioPropio: true, central: rota, avisar: silencio,
    local: localFalso({ usuarios: USUARIOS, estado: { central_manda: true, centralizado_en: "2026-12-10T12:00:00Z" } }) });
  assert.equal(despues.error, "sin_verificar");
});

test("central: conexión para el pooler en modo transacción (sin sentencias preparadas, una conexión, cifrada) y sin abrir nada hasta la primera consulta", async () => {
  const pg = postgresFalso(() => [{ central: false, permitido: false, nivel: null }]);
  const central = crearCentral({ url: `  ${URL_CENTRAL}?pgbouncer=true&connection_limit=1  `, postgres: pg.fabrica });
  assert.equal(pg.clientes.length, 0, "crear la central no conecta");
  await central.accesoA("ana@taquion.com.ar");
  assert.equal(pg.clientes.length, 1);
  const { url, opciones } = pg.clientes[0];
  assert.equal(url, URL_CENTRAL, "los parámetros de Prisma no viajan: postgres.js se los mandaría al servidor");
  assert.equal(opciones.prepare, false);
  assert.equal(opciones.max, 1);
  assert.equal(opciones.ssl, "require");
  assert.equal(opciones.fetch_types, false);
  assert.equal(opciones.connect_timeout, 3);
  assert.equal(opciones.connection.application_name, "crm-comunidades");
  await central.accesoA("beto@taquion.com.ar");
  assert.equal(pg.clientes.length, 1, "la misma conexión sirve para la consulta siguiente");

  assert.equal(leerConexion(`${URL_CENTRAL}?sslmode=disable`).opciones.ssl, false);
  assert.equal(leerConexion(`${URL_CENTRAL}?sslmode=verify-full`).opciones.ssl, "verify-full");
  assert.equal(leerConexion(`${URL_CENTRAL}?sslmode=prefer`).opciones.ssl, "require", "nunca sin cifrar por un valor que no se conoce");
});

test("central: accesoA llama a equipo.acceso_a('crm-comunidades', mail) y devuelve central, permitido y nivel", async () => {
  const pg = postgresFalso(() => [{ central: true, permitido: true, nivel: "admin" }]);
  const central = crearCentral({ url: URL_CENTRAL, postgres: pg.fabrica });
  assert.deepEqual(await central.accesoA("ana@taquion.com.ar"), { central: true, permitido: true, nivel: "admin" });
  const [c] = pg.clientes[0].consultas;
  assert.equal(c.texto, "select central, permitido, nivel from equipo.acceso_a($, $)");
  assert.deepEqual(c.valores, [PLATAFORMA, "ana@taquion.com.ar"]);
  assert.equal(PLATAFORMA, "crm-comunidades");
});

test("central: una respuesta que no es la del contrato vale como falla, nunca como un sí", async () => {
  for (const filas of [[], [{ central: "true", permitido: true, nivel: "admin" }], [{ permitido: true, nivel: "admin" }]]) {
    const central = crearCentral({ url: URL_CENTRAL, postgres: postgresFalso(() => filas).fabrica });
    await assert.rejects(central.accesoA("ana@taquion.com.ar"), /fila del contrato/);
  }
});

test("central: accesosDe pregunta por toda la lista en una sola consulta y exige una respuesta por mail", async () => {
  const mails = ["ana@taquion.com.ar", "beto@taquion.com.ar"];
  const pg = postgresFalso((c) => c.valores[0].json.map((mail) => ({ mail, central: true, permitido: mail.startsWith("ana"), nivel: mail.startsWith("ana") ? "general" : null })));
  const central = crearCentral({ url: URL_CENTRAL, postgres: pg.fabrica });
  assert.deepEqual(await central.accesosDe(mails), [
    { mail: "ana@taquion.com.ar", central: true, permitido: true, nivel: "general" },
    { mail: "beto@taquion.com.ar", central: true, permitido: false, nivel: null },
  ]);
  assert.equal(pg.clientes[0].consultas.length, 1);
  const [c] = pg.clientes[0].consultas;
  assert.match(c.texto, /jsonb_array_elements_text\(\$\) as m\(mail\) cross join lateral equipo\.acceso_a\(\$, m\.mail\)/);
  assert.deepEqual(c.valores, [{ json: mails }, PLATAFORMA]);
  assert.deepEqual(await central.accesosDe([]), []);
  assert.equal(pg.clientes[0].consultas.length, 1, "sin mails no se consulta");

  const corta = crearCentral({ url: URL_CENTRAL, postgres: postgresFalso(() => [{ mail: mails[0], central: true, permitido: true, nivel: "general" }]).fabrica });
  await assert.rejects(corta.accesosDe(mails), /no contestó por todos/);
});

test("central: sembrar va en una transacción que primero dice quién escribe (equipo.autor) y después manda la lista como JSON", async () => {
  const lista = [{ mail: "ana@taquion.com.ar", niveles: ["marketing"] }, { mail: "beto@taquion.com.ar", niveles: ["general"] }];
  const pg = postgresFalso((c) => (c.texto.includes("sembrar_accesos") ? [{ agregados: "2" }] : [{ set_config: AUTOR }]));
  const central = crearCentral({ url: URL_CENTRAL, postgres: pg.fabrica });
  assert.equal(await central.sembrar(lista), 2);
  const c = pg.clientes[0].consultas;
  assert.deepEqual(c.map((x) => x.texto), [
    "begin",
    "select set_config('equipo.autor', $, true)",
    "select equipo.sembrar_accesos($, $) as agregados",
    "commit",
  ]);
  assert.deepEqual(c[1].valores, ["sincronizacion-crm-comunidades"]);
  assert.deepEqual(c[2].valores, [PLATAFORMA, { json: lista }]);
});

test("central: si no responde a tiempo se la da por caída, se tira la conexión y la consulta siguiente arma otra", async () => {
  let colgada = true;
  const pg = postgresFalso(() => (colgada ? new Promise(() => {}) : [{ central: true, permitido: true, nivel: "general" }]));
  const central = crearCentral({ url: URL_CENTRAL, postgres: pg.fabrica, topeMs: 40 });
  const t0 = Date.now();
  await assert.rejects(central.accesoA("ana@taquion.com.ar"), /no respondió a tiempo/);
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(pg.clientes[0].cerrado, true);
  colgada = false;
  assert.equal((await central.accesoA("ana@taquion.com.ar")).permitido, true);
  assert.equal(pg.clientes.length, 2);
});

test("central: una conexión que el pooler cortó se reintenta una vez; cualquier otra falla no se reintenta", async () => {
  let n = 0;
  const cortada = postgresFalso(() => {
    if (++n === 1) throw Object.assign(new Error("write CONNECTION_CLOSED pooler.example.com:6543"), { code: "CONNECTION_CLOSED" });
    return [{ central: false, permitido: false, nivel: null }];
  });
  const central = crearCentral({ url: URL_CENTRAL, postgres: cortada.fabrica });
  assert.deepEqual(await central.accesoA("ana@taquion.com.ar"), { central: false, permitido: false, nivel: null });
  assert.equal(cortada.clientes.length, 2, "el segundo intento usa una conexión nueva");
  assert.equal(cortada.clientes[0].cerrado, true);

  const siempreCortada = postgresFalso(() => { throw Object.assign(new Error("CONNECTION_CLOSED"), { code: "CONNECTION_CLOSED" }); });
  await assert.rejects(crearCentral({ url: URL_CENTRAL, postgres: siempreCortada.fabrica }).accesoA("a@b.c"), /CONNECTION_CLOSED/);
  assert.equal(siempreCortada.clientes.length, 2, "un reintento, no más");

  const sinPermiso = postgresFalso(() => { throw Object.assign(new Error("permission denied for function acceso_a"), { code: "42501" }); });
  await assert.rejects(crearCentral({ url: URL_CENTRAL, postgres: sinPermiso.fabrica }).accesoA("a@b.c"), /permission denied/);
  assert.equal(sinPermiso.clientes.length, 1);

  // Una cadena de conexión que el cliente no acepta también es «no responde» (no rompe la función al cargar).
  const rota = crearCentral({ url: "esto-no-es-una-url", postgres: () => { throw new Error("Invalid URL"); } });
  await assert.rejects(rota.accesoA("a@b.c"), /Invalid URL/);
  await rota.cerrar();
});

// ---------------------------------------------------------------------------
// La base del CRM por PostgREST (crearLocal), con un fetch de mentira
// ---------------------------------------------------------------------------
function fetchFalso(responder) {
  const pedidos = [];
  const fetchFn = async (url, init = {}) => {
    const u = new URL(url);
    const pedido = { ruta: u.pathname + u.search, metodo: init.method || "GET", headers: init.headers || {}, cuerpo: init.body ? JSON.parse(init.body) : null };
    pedidos.push(pedido);
    const r = responder(pedido);
    if (r instanceof Response) return r;
    return new Response(r === undefined ? null : JSON.stringify(r), { status: r === undefined ? 204 : 200, headers: { "Content-Type": "application/json" } });
  };
  return { fetchFn, pedidos };
}

test("local: lee usuario_crm y acceso_central y llama a las dos funciones de db/077 con la clave de servicio y el esquema del CRM", async () => {
  const f = fetchFalso((p) => {
    if (p.ruta.startsWith("/rest/v1/usuario_crm?select=email,rol,admin,fijo&email=eq.")) return [{ email: "ana@taquion.com.ar", rol: "general", admin: false, fijo: false }];
    if (p.ruta.startsWith("/rest/v1/usuario_crm?")) return [{ email: "ana@taquion.com.ar" }, { email: "beto@taquion.com.ar" }];
    if (p.ruta.startsWith("/rest/v1/acceso_central?")) return [{ central_manda: true, centralizado_en: "2026-12-16T12:00:00Z", ultima_siembra_en: null }];
    if (p.ruta === "/rest/v1/rpc/sincronizar_usuario_crm") return "alta";
    if (p.ruta === "/rest/v1/rpc/anotar_central") return undefined;   // una función que devuelve void: 204 sin cuerpo
    return new Response("{}", { status: 404 });
  });
  const local = crearLocal({ supabaseUrl: "https://proyecto.supabase.co/", serviceKey: "service-key", fetchFn: f.fetchFn });

  assert.equal((await local.usuario("ana+crm@taquion.com.ar")).rol, "general");
  assert.equal((await local.usuarios()).length, 2);
  assert.equal((await local.estado()).central_manda, true);
  assert.equal(await local.sincronizar("ana@taquion.com.ar", "marketing", true), "alta");
  assert.equal(await local.sincronizar("ana@taquion.com.ar", null, false), "alta");
  assert.equal(await local.anotar({ central: true, resumen: { bajas: 1 } }), null);
  assert.equal(await local.anotar({ sembrados: 0 }), null);

  const [uno, todos, estado, alta, baja, anotar, siembra] = f.pedidos;
  assert.equal(uno.ruta, "/rest/v1/usuario_crm?select=email,rol,admin,fijo&email=eq.ana%2Bcrm%40taquion.com.ar");
  assert.equal(todos.ruta, "/rest/v1/usuario_crm?select=email,rol,admin,fijo&order=email");
  assert.equal(estado.ruta, "/rest/v1/acceso_central?select=central_manda,centralizado_en,ultima_siembra_en");
  for (const p of [uno, todos, estado]) {
    assert.equal(p.headers["Accept-Profile"], "crm_comunidades_v2");
    assert.equal(p.headers.Authorization, "Bearer service-key");
    assert.equal(p.headers.apikey, "service-key");
  }
  for (const p of [alta, baja, anotar, siembra]) {
    assert.equal(p.metodo, "POST");
    assert.equal(p.headers["Content-Profile"], "crm_comunidades_v2");
    assert.equal(p.headers.Authorization, "Bearer service-key");
  }
  assert.deepEqual(alta.cuerpo, { p_email: "ana@taquion.com.ar", p_rol: "marketing", p_admin: true });
  assert.deepEqual(baja.cuerpo, { p_email: "ana@taquion.com.ar", p_admin: false }, "sin p_rol: la función lo toma como baja");
  assert.deepEqual(anotar.cuerpo, { p_central: true, p_resumen: { bajas: 1 } }, "lo que no se anota no viaja");
  assert.deepEqual(siembra.cuerpo, { p_sembrados: 0 });
});

test("local: si la base del CRM no contesta bien, falla (y sin la fila de estado también)", async () => {
  const caida = crearLocal({ supabaseUrl: "https://proyecto.supabase.co", serviceKey: "k", fetchFn: fetchFalso(() => new Response("{}", { status: 500 })).fetchFn });
  await assert.rejects(caida.usuario("ana@taquion.com.ar"), /registro de usuarios \(HTTP 500\)/);
  await assert.rejects(caida.estado(), /estado de los accesos \(HTTP 500\)/);
  await assert.rejects(caida.sincronizar("ana@taquion.com.ar", "general", false), /sincronizar el usuario con la central \(HTTP 500\)/);
  await assert.rejects(caida.anotar({ central: true }), /HTTP 500/);
  const vacia = crearLocal({ supabaseUrl: "https://proyecto.supabase.co", serviceKey: "k", fetchFn: fetchFalso(() => []).fetchFn });
  assert.equal(await vacia.usuario("ana@taquion.com.ar"), null);
  await assert.rejects(vacia.estado(), /sin fila/);
});

// ---------------------------------------------------------------------------
// Un ingreso y una reconciliación de punta a punta, con la central y la base del CRM en memoria
// ---------------------------------------------------------------------------
/** La central según el contrato (4.3 y 4.5): `integrada` es lo que contesta como `central`; `accesos` es mail → nivel. */
function centralFalsa({ integrada = false, accesos = {}, caida = false } = {}) {
  const c = {
    integrada, accesos: new Map(Object.entries(accesos)), caida, preguntas: [], siembras: [],
    responder(mail) {
      const nivel = c.accesos.get(String(mail).trim().toLowerCase()) ?? null;
      return { central: c.integrada, permitido: nivel !== null, nivel };
    },
    async accesoA(mail) {
      c.preguntas.push(mail);
      if (c.caida) throw Object.assign(new Error("la central no respondió a tiempo"), { code: "ETIMEDOUT" });
      return c.responder(mail);
    },
    async accesosDe(mails) {
      c.preguntas.push(mails);
      if (c.caida) throw new Error("la central no respondió a tiempo");
      return mails.map((mail) => ({ mail, ...c.responder(mail) }));
    },
    async sembrar(lista) {
      c.siembras.push(lista);
      if (c.caida || c.fallaAlSembrar) throw new Error("no se pudo sembrar");
      if (c.integrada) return 0;   // con la plataforma integrada no hace nada (contrato, 4.5)
      let agregados = 0;
      for (const { mail, niveles } of lista) if (!c.accesos.has(mail)) { c.accesos.set(mail, niveles[0]); agregados++; }
      return agregados;
    },
    async cerrar() { c.cerrada = true; },
  };
  return c;
}

/** La base del CRM como la deja db/077: usuario_crm, acceso_central y las dos funciones de la sincronización. */
function localFalso({ usuarios = [], estado = {}, falla = {} } = {}) {
  const l = {
    filas: new Map(usuarios.map((u) => [u.email, { admin: false, fijo: false, ...u }])),
    fila: { central_manda: false, centralizado_en: null, ultima_siembra_en: null, ...estado },
    escrituras: [],
    async usuario(email) {
      if (falla.usuario) throw new Error("No se pudo consultar el registro de usuarios (HTTP 500).");
      return l.filas.get(email) ?? null;
    },
    async usuarios() {
      if (falla.usuarios) throw new Error("No se pudo consultar el registro de usuarios (HTTP 500).");
      return [...l.filas.values()];
    },
    async estado() {
      if (falla.estado) throw new Error("No se pudo consultar el estado de los accesos (HTTP 404).");
      return { ...l.fila };
    },
    async anotar(que) {
      l.escrituras.push(["anotar", que]);
      if (falla.anotar) throw new Error("No se pudo anotar lo que contestó la central (HTTP 500).");
      if (typeof que.central === "boolean") { l.fila.central_manda = que.central; if (que.central) l.fila.centralizado_en ??= "2026-12-16T12:00:00Z"; }
      if (que.sembrados != null) l.fila.ultima_siembra_en = new Date(l.ahora ?? Date.now()).toISOString();
      if (que.resumen) l.fila.ultima_reconciliacion = que.resumen;
      if (que.error) l.fila.ultimo_error = que.error;
      return null;
    },
    async sincronizar(email, rol, admin) {
      l.escrituras.push(["sincronizar", email, rol, admin]);
      if (falla.sincronizar) throw new Error("No se pudo sincronizar el usuario con la central (HTTP 500).");
      l.fila.central_manda = true;
      l.fila.centralizado_en ??= "2026-12-16T12:00:00Z";
      const previa = l.filas.get(email);
      if (previa?.fijo) return "fijo";
      if (rol === null) return l.filas.delete(email) ? "baja" : "sin_cambios";
      l.filas.set(email, { email, rol, admin, fijo: false });
      return previa ? "cambio" : "alta";
    },
  };
  return l;
}
const USUARIOS = [
  { email: "fija@taquion.com.ar", rol: "marketing", admin: true, fijo: true },
  { email: "ana@taquion.com.ar", rol: "marketing" },
  { email: "beto@taquion.com.ar", rol: "general" },
];
const ingreso = (email, central, local, extra = {}) =>
  resolverIngreso({ email, dominioPropio: email.endsWith("@taquion.com.ar"), central, local, avisar: silencio, ...extra });

test("ingreso con central = false: entra por la lista local y, de paso, se siembra la central (sin tocar ninguna fila local)", async () => {
  const central = centralFalsa({ integrada: false });
  const local = localFalso({ usuarios: USUARIOS });
  const d = await ingreso("ana@taquion.com.ar", central, local);
  assert.equal(d.entra, true);
  assert.equal(d.manda, "local");
  assert.deepEqual(central.siembras, [[
    { mail: "fija@taquion.com.ar", niveles: ["admin"] },
    { mail: "ana@taquion.com.ar", niveles: ["marketing"] },
    { mail: "beto@taquion.com.ar", niveles: ["general"] },
  ]]);
  assert.deepEqual(local.escrituras, [["anotar", { sembrados: 3 }]], "la central ya figuraba como que no manda: solo se anota la siembra");
  assert.equal(local.filas.size, 3);

  // Quien no está en la lista local sigue sin entrar, como siempre.
  assert.equal((await ingreso("nadie@taquion.com.ar", central, local)).error, "sin_alta");
  assert.equal((await ingreso("alguien@gmail.com", central, local)).error, "dominio");
});

test("ingreso con central = false: la siembra de paso corre como mucho una vez por hora, y si falla el ingreso sigue igual", async () => {
  const ahora = Date.parse("2026-12-16T15:00:00Z");
  const central = centralFalsa({ integrada: false });
  const reciente = localFalso({ usuarios: USUARIOS, estado: { ultima_siembra_en: new Date(ahora - SIEMBRA_CADA_MS + 60_000).toISOString() } });
  assert.equal((await ingreso("ana@taquion.com.ar", central, reciente, { ahora: () => ahora })).entra, true);
  assert.equal(central.siembras.length, 0, "se sembró hace menos de una hora (la tarea programada lo hace cada 15 minutos)");

  const vieja = localFalso({ usuarios: USUARIOS, estado: { ultima_siembra_en: new Date(ahora - SIEMBRA_CADA_MS - 60_000).toISOString() } });
  assert.equal((await ingreso("ana@taquion.com.ar", central, vieja, { ahora: () => ahora })).entra, true);
  assert.equal(central.siembras.length, 1);

  const avisos = [];
  const rota = centralFalsa({ integrada: false });
  rota.fallaAlSembrar = true;
  const d = await ingreso("beto@taquion.com.ar", rota, localFalso({ usuarios: USUARIOS }), { avisar: (m) => avisos.push(m) });
  assert.equal(d.entra, true, "una siembra que falla no rompe el ingreso");
  assert.match(avisos.join("\n"), /no se pudieron sembrar los accesos/);
  assert.ok(!avisos.join("\n").includes("@"), "el registro no lleva mails");

  // Tampoco lo rompe que no se pueda anotar el resultado.
  const sinAnotar = localFalso({ usuarios: USUARIOS, falla: { anotar: true } });
  assert.equal((await ingreso("ana@taquion.com.ar", centralFalsa(), sinAnotar)).entra, true);
});

test("ingreso con central = true: manda la central — crea la fila de quien nunca entró (también de afuera), la actualiza si cambió y deja la marca", async () => {
  const central = centralFalsa({ integrada: true, accesos: { "ana@taquion.com.ar": "general", "nueva@taquion.com.ar": "admin", "proveedora@estudio.com.ar": "marketing" } });
  const local = localFalso({ usuarios: USUARIOS });

  assert.equal((await ingreso("nueva@taquion.com.ar", central, local)).entra, true);
  assert.deepEqual(local.filas.get("nueva@taquion.com.ar"), { email: "nueva@taquion.com.ar", rol: "marketing", admin: true, fijo: false });
  assert.equal(local.fila.central_manda, true);
  assert.ok(local.fila.centralizado_en);

  assert.equal((await ingreso("proveedora@estudio.com.ar", central, local)).entra, true);
  assert.equal(local.filas.get("proveedora@estudio.com.ar").rol, "marketing");

  assert.equal((await ingreso("ana@taquion.com.ar", central, local)).entra, true);   // en la lista local era Marketing
  assert.equal(local.filas.get("ana@taquion.com.ar").rol, "general", "vale el nivel de la central, también para bajar");

  local.escrituras.length = 0;
  assert.equal((await ingreso("ana@taquion.com.ar", central, local)).entra, true);
  assert.deepEqual(local.escrituras, [], "un ingreso sin cambios no escribe nada");
  assert.equal(central.siembras.length, 0, "con la central mandando no se siembra");
});

test("ingreso con central = true y sin permiso: no entra aunque tenga fila local, y la fila se da de baja", async () => {
  const central = centralFalsa({ integrada: true, accesos: { "ana@taquion.com.ar": "marketing" } });
  const local = localFalso({ usuarios: USUARIOS });
  const d = await ingreso("beto@taquion.com.ar", central, local);
  assert.equal(d.entra, false);
  assert.equal(d.error, "sin_acceso");
  assert.equal(local.filas.has("beto@taquion.com.ar"), false);
  assert.equal((await ingreso("nadie@gmail.com", central, local)).error, "sin_acceso");

  // Si la baja no se pudo escribir, igual no entra (la hace la reconciliación).
  const sinEscribir = localFalso({ usuarios: USUARIOS, falla: { sincronizar: true } });
  assert.equal((await ingreso("beto@taquion.com.ar", central, sinEscribir)).entra, false);
});

test("ingreso con central = true: si no se puede dejar en la fila local lo que mandó la central, no entra (la base autorizaría con el rol viejo)", async () => {
  const central = centralFalsa({ integrada: true, accesos: { "ana@taquion.com.ar": "general" } });
  const local = localFalso({ usuarios: USUARIOS, falla: { sincronizar: true } });
  await assert.rejects(ingreso("ana@taquion.com.ar", central, local), /sincronizar el usuario con la central/);
});

test("ingreso con la central caída antes de centralizar: decide la lista local, sin sembrar, y queda anotado el error", async () => {
  const central = centralFalsa({ caida: true });
  const local = localFalso({ usuarios: USUARIOS });
  assert.equal((await ingreso("ana@taquion.com.ar", central, local)).entra, true);
  assert.equal((await ingreso("nadie@taquion.com.ar", central, local)).error, "sin_alta");
  assert.equal(central.siembras.length, 0);
  assert.deepEqual(local.escrituras[0], ["anotar", { error: "ETIMEDOUT la central no respondió a tiempo" }]);
  assert.equal(local.fila.centralizado_en, null);
});

test("ingreso con la central caída después de centralizar: nadie nuevo entra aunque esté en la lista local; el fijo sí (emergencia)", async () => {
  const central = centralFalsa({ caida: true });
  const local = localFalso({ usuarios: USUARIOS, estado: { central_manda: true, centralizado_en: "2026-12-10T12:00:00Z" } });
  const avisos = [];
  const d = await ingreso("ana@taquion.com.ar", central, local);
  assert.equal(d.entra, false);
  assert.equal(d.error, "sin_verificar");
  assert.equal(local.filas.has("ana@taquion.com.ar"), true, "no se da de baja a nadie por una falla");
  const fijo = await ingreso("fija@taquion.com.ar", central, local, { avisar: (m) => avisos.push(m) });
  assert.equal(fijo.entra, true);
  assert.equal(fijo.manda, "emergencia");
  assert.match(avisos.join("\n"), /acceso de emergencia/);
});

test("ingreso: si no se puede leer la marca (por ejemplo, falta db/077) y la central no responde, no se vuelve a la lista local a ciegas", async () => {
  const local = localFalso({ usuarios: USUARIOS, falla: { estado: true } });
  assert.equal((await ingreso("ana@taquion.com.ar", centralFalsa({ caida: true }), local)).error, "sin_verificar");
  // Con la central respondiendo no hace falta la marca.
  assert.equal((await ingreso("ana@taquion.com.ar", centralFalsa({ integrada: false }), localFalso({ usuarios: USUARIOS, falla: { estado: true } }))).entra, true);
});

test("ingreso: si no se puede leer el registro de usuarios, falla como siempre", async () => {
  await assert.rejects(ingreso("ana@taquion.com.ar", centralFalsa(), localFalso({ falla: { usuario: true } })), /registro de usuarios/);
});

test("sembrar: manda la lista, anota cuántos se agregaron y nunca falla hacia afuera", async () => {
  const central = centralFalsa({ accesos: { "ana@taquion.com.ar": "general" } });   // ya estaba en la central, con otro nivel
  const local = localFalso({ usuarios: USUARIOS });
  assert.deepEqual(await sembrar({ central, local, avisar: silencio }), { en_la_lista: 3, agregados: 2 });
  assert.equal(central.accesos.get("ana@taquion.com.ar"), "general", "la central no toca los que ya tiene");
  assert.deepEqual(local.escrituras, [["anotar", { sembrados: 2 }]]);
  assert.deepEqual(await sembrar({ central, local, avisar: silencio }), { en_la_lista: 3, agregados: 0 });
  assert.equal(await sembrar({ central: centralFalsa({ caida: true }), local, avisar: silencio }), null);
  assert.equal(await sembrar({ central, local: localFalso({ falla: { usuarios: true } }), avisar: silencio }), null);
  // Sin usuarios no se llama a la central.
  const vacia = centralFalsa();
  assert.deepEqual(await sembrar({ central: vacia, local: localFalso(), avisar: silencio }), { en_la_lista: 0, agregados: 0 });
  assert.equal(vacia.siembras.length, 0);
});

test("reconciliación: sin la variable no hace nada", async () => {
  const local = localFalso({ usuarios: USUARIOS });
  assert.deepEqual(await reconciliar({ central: null, local, avisar: silencio }), { ok: true, estado: "apagado" });
  assert.deepEqual(local.escrituras, []);
});

test("reconciliación con central = false: siembra la lista local y no toca ninguna fila", async () => {
  const central = centralFalsa({ integrada: false });
  const local = localFalso({ usuarios: USUARIOS, estado: { central_manda: true } });
  assert.deepEqual(await reconciliar({ central, local, avisar: silencio }), { ok: true, estado: "sembrando", en_la_lista: 3, agregados: 3 });
  assert.deepEqual(central.preguntas, [["ana@taquion.com.ar", "beto@taquion.com.ar"]], "pregunta por los que no son fijos");
  assert.equal(local.filas.size, 3);
  assert.equal(local.fila.central_manda, false, "queda anotado que la central no manda (la pestaña Usuarios vuelve a ser editable)");
  assert.deepEqual(local.escrituras, [["anotar", { central: false }], ["anotar", { sembrados: 3 }]]);
});

test("reconciliación con central = true: da de baja a quien ya no tiene acceso, actualiza el rol de quien cambió y no toca a los fijos", async () => {
  const central = centralFalsa({ integrada: true, accesos: { "ana@taquion.com.ar": "general", "carla@taquion.com.ar": "admin" } });
  const local = localFalso({ usuarios: [...USUARIOS, { email: "carla@taquion.com.ar", rol: "marketing", admin: true }] });
  const r = await reconciliar({ central, local, avisar: silencio });
  assert.deepEqual(r, { ok: true, estado: "reconciliado", revisados: 3, bajas: 1, cambios: 1, sin_cambios: 1, fijos: 1, errores: 0 });
  assert.deepEqual([...local.filas.keys()].sort(), ["ana@taquion.com.ar", "carla@taquion.com.ar", "fija@taquion.com.ar"]);
  assert.equal(local.filas.get("ana@taquion.com.ar").rol, "general");
  assert.equal(local.filas.get("fija@taquion.com.ar").fijo, true);
  assert.deepEqual(local.escrituras, [
    ["sincronizar", "ana@taquion.com.ar", "general", false],
    ["sincronizar", "beto@taquion.com.ar", null, false],
    ["anotar", { central: true, resumen: { revisados: 3, bajas: 1, cambios: 1, sin_cambios: 1, fijos: 1, errores: 0 } }],
  ]);
  assert.equal(central.siembras.length, 0);
  // La corrida siguiente no tiene nada que cambiar.
  local.escrituras.length = 0;
  assert.equal((await reconciliar({ central, local, avisar: silencio })).sin_cambios, 2);
  assert.deepEqual(local.escrituras.map((e) => e[0]), ["anotar"]);
});

test("reconciliación: si la central no responde, o responde a medias, no se toca ninguna fila (nunca se da de baja por una falla)", async () => {
  const local = localFalso({ usuarios: USUARIOS, estado: { central_manda: true, centralizado_en: "2026-12-10T12:00:00Z" } });
  assert.deepEqual(await reconciliar({ central: centralFalsa({ caida: true }), local, avisar: silencio }), { ok: false, estado: "sin_respuesta" });
  assert.equal(local.filas.size, 3);
  assert.deepEqual(local.escrituras, [["anotar", { error: "la central no respondió a tiempo" }]]);
  assert.equal(local.fila.central_manda, true);

  for (const accesosDe of [
    async () => [],                                                                                          // nada
    async (mails) => [{ mail: mails[0], central: true, permitido: true, nivel: "marketing" }],               // falta uno
    async (mails) => mails.map((mail, i) => ({ mail, central: i === 0, permitido: false, nivel: null })),    // se contradice
  ]) {
    const otra = localFalso({ usuarios: USUARIOS });
    assert.deepEqual(await reconciliar({ central: { ...centralFalsa({ integrada: true }), accesosDe }, local: otra, avisar: silencio }), { ok: false, estado: "sin_respuesta" });
    assert.equal(otra.filas.size, 3);
    assert.ok(otra.escrituras.every((e) => e[0] === "anotar" && e[1].error), "solo se anota el error");
  }
});

test("reconciliación: con solo usuarios fijos igual averigua si la central manda (pregunta por un mail testigo)", async () => {
  const central = centralFalsa({ integrada: true });
  const local = localFalso({ usuarios: [USUARIOS[0]] });
  assert.deepEqual(await reconciliar({ central, local, avisar: silencio }), { ok: true, estado: "reconciliado", revisados: 0, bajas: 0, cambios: 0, sin_cambios: 0, fijos: 1, errores: 0 });
  assert.deepEqual(central.preguntas, [[MAIL_TESTIGO]]);
  assert.match(MAIL_TESTIGO, /\.invalid$/);
  assert.equal(local.fila.central_manda, true);
});

test("reconciliación: si falta db/077 avisa sin hablar con la central; si una fila no se puede escribir, sigue con las demás y lo informa", async () => {
  const central = centralFalsa({ integrada: true });
  const sinMigracion = await reconciliar({ central, local: localFalso({ usuarios: USUARIOS, falla: { estado: true } }), avisar: silencio });
  assert.equal(sinMigracion.ok, false);
  assert.equal(sinMigracion.estado, "error_local");
  assert.match(sinMigracion.error, /db\/077/);
  assert.equal(central.preguntas.length, 0);

  const local = localFalso({ usuarios: USUARIOS, falla: { sincronizar: true } });
  const r = await reconciliar({ central, local, avisar: silencio });
  assert.equal(r.ok, false);
  assert.equal(r.estado, "reconciliado");
  assert.equal(r.errores, 2);
});

// ---------------------------------------------------------------------------
// El pedido HTTP de la función accesos-equipo
// ---------------------------------------------------------------------------
const pedir = (manejar, { metodo = "POST", token } = {}) =>
  manejar(new Request("https://proyecto.supabase.co/functions/v1/accesos-equipo", { method: metodo, headers: token ? { authorization: `Bearer ${token}` } : {} }));
const ENV = { SUPABASE_URL: "https://proyecto.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-key" };

test("función accesos-equipo: solo POST y solo con la clave de servicio; sin la variable contesta «apagado» sin tocar nada", async () => {
  const f = fetchFalso(() => []);
  const pg = postgresFalso(() => []);
  let cargas = 0;
  const manejar = crearManejador({ env: ENV, cargarPostgres: async () => { cargas++; return pg.fabrica; }, fetchFn: f.fetchFn, avisar: silencio });
  assert.equal((await pedir(manejar, { metodo: "GET", token: "service-key" })).status, 405);
  assert.equal((await pedir(manejar)).status, 401);
  assert.equal((await pedir(manejar, { token: "anon-key" })).status, 401);
  assert.equal((await pedir(manejar, { token: "token-de-una-sesion-del-panel" })).status, 401);
  const r = await pedir(manejar, { token: "service-key" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, estado: "apagado" });
  assert.equal(f.pedidos.length, 0, "sin EQUIPO_DATABASE_URL no se consulta ni la base del CRM");
  assert.equal(pg.clientes.length, 0);
  assert.equal(cargas, 0, "ni se carga el cliente de Postgres");
  // Sin clave de servicio configurada no pasa nadie (ni con el token vacío).
  const sinClave = crearManejador({ env: { SUPABASE_URL: ENV.SUPABASE_URL }, postgres: pg.fabrica, fetchFn: f.fetchFn, avisar: silencio });
  assert.equal((await pedir(sinClave, { token: "" })).status, 401);
  assert.equal((await pedir(sinClave, { token: "undefined" })).status, 401);
});

test("función accesos-equipo: con la variable reconcilia contra la central, devuelve solo cantidades y suelta la conexión", async () => {
  const filas = new Map([["ana@taquion.com.ar", { email: "ana@taquion.com.ar", rol: "marketing", admin: false, fijo: false }],
    ["beto@taquion.com.ar", { email: "beto@taquion.com.ar", rol: "general", admin: false, fijo: false }]]);
  const f = fetchFalso((p) => {
    if (p.ruta.startsWith("/rest/v1/usuario_crm")) return [...filas.values()];
    if (p.ruta.startsWith("/rest/v1/acceso_central")) return [{ central_manda: true, centralizado_en: "2026-12-10T12:00:00Z", ultima_siembra_en: null }];
    if (p.ruta === "/rest/v1/rpc/sincronizar_usuario_crm") { if (p.cuerpo.p_rol) filas.get(p.cuerpo.p_email).rol = p.cuerpo.p_rol; else filas.delete(p.cuerpo.p_email); return "ok"; }
    if (p.ruta === "/rest/v1/rpc/anotar_central") return undefined;
    return new Response("{}", { status: 404 });
  });
  // La central: Ana sigue, con nivel general; Beto ya no tiene acceso.
  const pg = postgresFalso((c) => c.valores[0].json.map((mail) => ({ mail, central: true, permitido: mail.startsWith("ana"), nivel: mail.startsWith("ana") ? "general" : null })));
  // Como en index.ts: el cliente de Postgres no viene cargado, se carga cuando hace falta.
  const manejar = crearManejador({ env: { ...ENV, EQUIPO_DATABASE_URL: URL_CENTRAL }, cargarPostgres: async () => pg.fabrica, fetchFn: f.fetchFn, avisar: silencio });
  const r = await pedir(manejar, { token: "service-key" });
  assert.equal(r.status, 200);
  const cuerpo = await r.text();
  assert.deepEqual(JSON.parse(cuerpo), { ok: true, estado: "reconciliado", revisados: 2, bajas: 1, cambios: 1, sin_cambios: 0, fijos: 0, errores: 0 });
  assert.ok(!cuerpo.includes("@"), "la respuesta no lleva mails");
  assert.deepEqual([...filas.values()], [{ email: "ana@taquion.com.ar", rol: "general", admin: false, fijo: false }]);
  assert.equal(pg.clientes[0].cerrado, true);
});

test("función accesos-equipo: con la central caída contesta 503 y no cambia ningún usuario", async () => {
  const f = fetchFalso((p) => {
    if (p.ruta.startsWith("/rest/v1/usuario_crm")) return [{ email: "ana@taquion.com.ar", rol: "marketing", admin: false, fijo: false }];
    if (p.ruta.startsWith("/rest/v1/acceso_central")) return [{ central_manda: true, centralizado_en: "2026-12-10T12:00:00Z", ultima_siembra_en: null }];
    return undefined;
  });
  const avisos = [];
  const pg = postgresFalso(() => { throw Object.assign(new Error(`connect ECONNREFUSED ${URL_CENTRAL}`), { code: "ECONNREFUSED" }); });
  const manejar = crearManejador({ env: { ...ENV, EQUIPO_DATABASE_URL: URL_CENTRAL }, postgres: pg.fabrica, fetchFn: f.fetchFn, avisar: (m) => avisos.push(m) });
  const r = await pedir(manejar, { token: "service-key" });
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { ok: false, estado: "sin_respuesta" });
  assert.deepEqual(f.pedidos.filter((p) => p.metodo === "POST").map((p) => p.ruta), ["/rest/v1/rpc/anotar_central"], "solo se anota el error");
  const anotado = f.pedidos.find((p) => p.metodo === "POST").cuerpo.p_error;
  assert.ok(!anotado.includes("clave-secreta") && !avisos.join("\n").includes("clave-secreta"), "la contraseña de la central no llega ni al registro ni a la base");
});
