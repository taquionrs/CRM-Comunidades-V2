// La conexión a la base central «equipo» (otro proyecto de Supabase, que se administra desde Taquion Gluon). El CRM entra con el rol
// equipo_plataformas, que no lee ninguna tabla: solo ejecuta equipo.acceso_a y equipo.sembrar_accesos (contrato, secciones 1 y 3).
//
// El cliente de Postgres (postgres.js) llega por parámetro: las funciones Edge pasan cómo cargar npm:postgres y las pruebas uno de
// mentira (tests/accesos-equipo.test.mjs). Así este archivo no depende de nada y lo corre Node igual que Deno.
//
// La cadena de conexión sale del secreto EQUIPO_DATABASE_URL. Sin ella crearCentral devuelve null: nadie le pregunta nada a la central
// y el cliente de Postgres ni siquiera se carga.

import { AUTOR, PLATAFORMA, leerAcceso } from "./equipo.mjs";

/** Lo que se espera a la central antes de darla por caída: es un paso de cada ingreso. */
export const TOPE_MS = 3_000;
/** La siembra y la reconciliación mandan la lista entera y no las espera una persona. */
export const TOPE_LISTA_MS = 10_000;

// Cómo falla una conexión que el pooler cerró mientras la función dormía (recién al usarla).
const CORTES = new Set(["CONNECTION_CLOSED", "CONNECTION_DESTROYED", "ECONNRESET", "EPIPE"]);

/**
 * La cadena de conexión y lo que se le pasa a postgres.js. De lo que venga después del «?» solo se mira sslmode: postgres.js le manda
 * al servidor como parámetro de arranque todo lo que no conoce, y una URL copiada de una aplicación con Prisma
 * (?pgbouncer=true&connection_limit=1) no conectaría.
 */
export function leerConexion(valor, { topeMs = TOPE_MS } = {}) {
  const [url, consulta = ""] = String(valor ?? "").trim().split("?");
  if (!url) return null;
  const sslmode = new URLSearchParams(consulta).get("sslmode");
  return {
    url,
    opciones: {
      prepare: false,   // el pooler está en modo transacción: no hay sentencias preparadas (contrato, 1.2)
      max: 1,           // una conexión por instancia de la función
      // Siempre cifrado, salvo que la URL lo apague para una base de prueba en la compu.
      ssl: sslmode === "disable" ? false : sslmode === "verify-full" ? "verify-full" : "require",
      connect_timeout: Math.ceil(topeMs / 1000),
      idle_timeout: 20,     // la función duerme entre pedidos: mejor soltar la conexión que encontrarla cortada al despertar
      fetch_types: false,   // ahorra una consulta al catálogo en cada conexión nueva (y el rol no tiene por qué leerlo)
      onnotice: () => {},   // los avisos del servidor no van al registro de la función
      connection: { application_name: PLATAFORMA },
    },
  };
}

/**
 * @param {object} o
 * @param {string|undefined} o.url          El valor de EQUIPO_DATABASE_URL.
 * @param {Function} [o.postgres]           postgres.js (o algo con su misma forma), ya cargado.
 * @param {Function} [o.cargarPostgres]     O cómo cargarlo cuando haga falta: () => Promise<postgres>. Es lo que usan las funciones Edge.
 * @returns {null | {accesoA: Function, accesosDe: Function, sembrar: Function, cerrar: Function}}  null = sin la variable.
 */
export function crearCentral({ url, postgres = null, cargarPostgres = null, topeMs = TOPE_MS, topeListaMs = TOPE_LISTA_MS }) {
  const conexion = leerConexion(url, { topeMs });
  if (!conexion) return null;
  let fabrica = postgres;
  let cargando = null;
  let cliente = null;

  // Todo se hace al primer uso: arrancar la función no carga el cliente de Postgres ni abre ninguna conexión. Si el cliente no se
  // puede cargar, esa consulta falla como si la central no respondiera y la siguiente lo vuelve a intentar.
  async function sql() {
    if (!fabrica) {
      // Una sola carga para los pedidos simultáneos.
      cargando ??= Promise.resolve().then(() => (typeof cargarPostgres === "function" ? cargarPostgres() : null)).finally(() => { cargando = null; });
      let cargado = null;
      try {
        cargado = await cargando;
      } catch (e) {
        // Siempre con el mismo texto adelante: es el que busca la guía en acceso_central.ultimo_error.
        throw new Error(`no se pudo cargar el cliente de Postgres (${e?.message ?? e})`);
      }
      if (typeof cargado !== "function") throw new Error("no se pudo cargar el cliente de Postgres");
      fabrica = cargado;
    }
    return (cliente ??= fabrica(conexion.url, conexion.opciones));
  }

  // Después de cualquier falla la conexión se tira y la consulta siguiente arma otra: una que no contesta dejaría trabada la única que
  // hay, y a una que se cortó postgres.js la reconecta esperando cada vez más entre intentos (se pagaría justo cuando la central vuelve).
  function soltar() {
    const vieja = cliente;
    cliente = null;
    try {
      Promise.resolve(vieja?.end({ timeout: 0 })).catch(() => {});
    } catch {
      // ya estaba cerrada
    }
  }

  // Toda consulta pasa por acá: con tope de tiempo, y un segundo intento (dentro del mismo tope) si lo que falló fue una conexión
  // vieja. Las dos funciones de la central se pueden repetir sin efecto.
  async function preguntar(consulta, tope) {
    const hasta = Date.now() + tope;
    for (let intento = 1; ; intento++) {
      let reloj;
      try {
        const vencio = new Promise((_, rechazar) => {
          reloj = setTimeout(() => rechazar(new Error("la central no respondió a tiempo")), Math.max(0, hasta - Date.now()));
        });
        return await Promise.race([sql().then((s) => consulta(s)), vencio]);
      } catch (e) {
        soltar();
        if (intento > 1 || !CORTES.has(e?.code ?? "")) throw e;
      } finally {
        clearTimeout(reloj);
      }
    }
  }

  return {
    /** Lo que dice la central de un mail: { central, permitido, nivel }. Falla si no responde o responde otra cosa. */
    async accesoA(mail) {
      const filas = await preguntar((s) => s`select central, permitido, nivel from equipo.acceso_a(${PLATAFORMA}, ${mail})`, topeMs);
      return leerAcceso(filas[0]);
    },

    /** Lo mismo para una lista de mails, en una sola consulta: [{ mail, central, permitido, nivel }], uno por cada mail pedido. */
    async accesosDe(mails) {
      if (!mails.length) return [];
      const filas = await preguntar((s) => s`
        select m.mail, a.central, a.permitido, a.nivel
          from jsonb_array_elements_text(${s.json(mails)}) as m(mail)
         cross join lateral equipo.acceso_a(${PLATAFORMA}, m.mail) as a`, topeListaMs);
      if (filas.length !== mails.length) throw new Error("la central no contestó por todos los mails");
      return filas.map((f) => ({ mail: String(f.mail), ...leerAcceso(f) }));
    },

    /** Siembra la lista local ([{ mail, niveles }]). Devuelve cuántos accesos agregó la central. */
    sembrar(lista) {
      return preguntar((s) => s.begin(async (tx) => {
        // Quién lo hizo: lo exige el contrato (1.3) a toda transacción que escribe, y solo vale dentro de ella.
        await tx`select set_config('equipo.autor', ${AUTOR}, true)`;
        const filas = await tx`select equipo.sembrar_accesos(${PLATAFORMA}, ${tx.json(lista)}) as agregados`;
        return Number(filas[0]?.agregados ?? 0);
      }), topeListaMs);
    },

    /** Suelta la conexión (la reconciliación la llama al terminar: no hay por qué dejarla abierta 15 minutos). */
    async cerrar() {
      soltar();
    },
  };
}
