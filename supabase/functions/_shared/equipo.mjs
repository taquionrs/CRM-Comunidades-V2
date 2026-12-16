// Accesos del CRM desde la base central «equipo», que se administra en Taquion Gluon: ahí quien lidera el área define qué personas
// (por su mail; empleados o proveedores) entran al CRM y con qué nivel. Acá están las reglas, sin base ni red, para probarlas con Node
// (tests/accesos-equipo.test.mjs): cómo se traduce cada nivel, la tabla de decisión del ingreso, el JSON de la siembra y el plan de la
// reconciliación. Y las operaciones que las usan (resolver un ingreso, sembrar y reconciliar), que reciben por parámetro con qué
// hablarle a la central (_shared/equipo-central.mjs) y a la base del CRM (crearLocal, más abajo).
//
// Contrato: docs/contrato.md del repo base-equipo (secciones 1, 4.3 y 4.5). Decisiones: specs/2026-12-16-accesos-desde-gluon.md.
// La autorización de cada pedido NO cambia: sigue en la base (mi_acceso() y las políticas de db/030 y db/031, que miran usuario_crm).
// Lo que cambia es quién escribe usuario_crm cuando la central manda (db/077).

/** La clave del CRM en equipo.plataformas. */
export const PLATAFORMA = "crm-comunidades";
/** Lo que queda en equipo.cambios cuando escribe este proceso y no una persona (contrato, 1.3). */
export const AUTOR = "sincronizacion-crm-comunidades";
/** Para saber si la central ya manda cuando no hay ningún usuario por quien preguntar (.invalid no puede ser un buzón real). */
export const MAIL_TESTIGO = "reconciliacion@crm-comunidades.invalid";
/** Un ingreso vuelve a sembrar recién pasado este tiempo: la tarea programada (db/078) ya siembra cada 15 minutos. */
export const SIEMBRA_CADA_MS = 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Niveles de la central ↔ fila de usuario_crm
// ---------------------------------------------------------------------------
/**
 * Nivel de la central → { rol, admin } de usuario_crm. `admin` es «marketing + ajustes» (contrato, 2.3): rol Marketing y administrador.
 * Un nivel que el CRM no conoce no da acceso: mejor afuera que adentro con un rol supuesto.
 */
export function rolDeNivel(nivel) {
  if (nivel === "marketing") return { rol: "marketing", admin: false };
  if (nivel === "general") return { rol: "general", admin: false };
  if (nivel === "admin") return { rol: "marketing", admin: true };
  return null;
}

/**
 * Fila de usuario_crm → nivel de la central, para sembrarla. Un administrador con rol General viaja como `general`: en la central
 * `admin` es Marketing + ajustes, y sembrarlo así le daría la plata y los datos personales que hoy no ve. Subirlo es una decisión
 * de quien revisa la lista en Gluon, no de la siembra.
 */
export function nivelDeUsuario(u) {
  if (u?.rol === "marketing") return u.admin === true ? "admin" : "marketing";
  if (u?.rol === "general") return "general";
  return null;
}

/**
 * La fila de equipo.acceso_a, revisada. Si no trae lo que dice el contrato, falla: una respuesta que no se entiende vale lo mismo
 * que una central que no responde, nunca un «sí».
 */
export function leerAcceso(fila) {
  if (!fila || typeof fila.central !== "boolean" || typeof fila.permitido !== "boolean") throw new Error("acceso_a no devolvió la fila del contrato");
  return { central: fila.central, permitido: fila.permitido, nivel: typeof fila.nivel === "string" ? fila.nivel : null };
}

/** La forma de mail que acepta la central (la restricción de equipo.accesos): algo@algo.algo, sin espacios. */
const ES_MAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * La lista local como la espera equipo.sembrar_accesos (contrato, 4.5): [{ mail, niveles: [nivel] }], un solo nivel por persona.
 * Van todos, también los fijos: son personas que hoy entran y en Gluon tienen que figurar. Lo que no tiene nivel o no es un mail
 * no viaja (la central lo saltearía igual).
 */
export function listaParaSembrar(usuarios) {
  const lista = [];
  for (const u of usuarios || []) {
    const mail = String(u?.email ?? "").trim().toLowerCase();
    const nivel = nivelDeUsuario(u);
    if (nivel && ES_MAIL.test(mail)) lista.push({ mail, niveles: [nivel] });
  }
  return lista;
}

// ---------------------------------------------------------------------------
// La decisión del ingreso (contrato, 4.3)
// ---------------------------------------------------------------------------
/**
 * Quién decide si una cuenta entra, y qué hay que dejar escrito por haberlo decidido. Función pura.
 *
 * | Situación                                                         | Decide               | Qué pasa                                                    |
 * |-------------------------------------------------------------------|----------------------|-------------------------------------------------------------|
 * | Falta EQUIPO_DATABASE_URL                                         | la tabla local       | Como siempre: dominio permitido y fila en usuario_crm       |
 * | La central responde `central = false`                             | la tabla local       | Como siempre, y se le siembra la lista local                |
 * | La central responde `central = true` y permite                    | la central           | Entra, sea del dominio que sea; su fila queda con ese nivel |
 * | La central responde `central = true` y no permite (o nivel raro)  | la central           | No entra aunque tenga fila local; esa fila se da de baja    |
 * | La central no responde y nunca mandó (sin marca)                  | la tabla local       | Como siempre (no hay a quién sembrar)                       |
 * | La central no responde y ya mandó alguna vez (con marca)          | nadie                | No entra: «No pudimos verificar tu acceso…»                 |
 * | Usuario fijo, con la central mandando (diga lo que diga) o caída  | su fila (emergencia) | Entra con su fila local; la central no la cambia            |
 *
 * @param {object} s
 * @param {boolean} s.configurada      Está cargada EQUIPO_DATABASE_URL. Sin ella todo lo demás de la central se ignora.
 * @param {boolean} s.dominioPropio    El mail es de un dominio de ALLOWED_EMAIL_DOMAINS (taquion.com.ar).
 * @param {{rol: string, admin: boolean, fijo: boolean}|null} s.local   La fila de la persona en usuario_crm, si tiene.
 * @param {boolean} s.centralizado     La marca de acceso_central (db/077): la central ya mandó alguna vez.
 * @param {{central: boolean, permitido: boolean, nivel: string|null}|null} s.central   Lo que contestó acceso_a; null si no respondió.
 * @returns {{entra: boolean, error: null|'dominio'|'sin_alta'|'sin_acceso'|'sin_verificar', manda: 'local'|'central'|'emergencia'|'nadie',
 *            anotar: boolean|null, sembrar: boolean, sincronizar: null|{rol: string, admin: boolean}|{baja: true}}}
 *   `anotar`: lo que dijo la central de sí misma, para la marca (null si no respondió). `sembrar`: le sirve recibir la lista local.
 *   `sincronizar`: cómo tiene que quedar la fila local de la persona (null = no hay nada que cambiar).
 */
export function decidirIngreso(s) {
  const central = s.configurada ? (s.central ?? null) : null;
  const efectos = { anotar: central ? central.central : null, sembrar: central?.central === false, sincronizar: null };
  const entra = (manda) => ({ entra: true, error: null, manda, ...efectos });
  const noEntra = (error, manda) => ({ entra: false, error, manda, ...efectos });
  // Lo de siempre: cuenta de un dominio permitido y dada de alta en usuario_crm.
  const comoSiempre = () => (!s.dominioPropio ? noEntra("dominio", "local") : !s.local ? noEntra("sin_alta", "local") : entra("local"));

  if (!s.configurada || central?.central === false) return comoSiempre();

  // Desde acá la central manda (respondió central = true) o no respondió. Los fijos son el acceso de emergencia de Tecnología: entran
  // con su fila aunque la central diga que no o esté caída. Si no, un error en Gluon o un corte dejaría al CRM sin nadie que lo abra.
  // La marca de fijo solo se pone por SQL, así que alcanza con ella: acá el dominio ya no decide.
  const fijo = s.local?.fijo === true;
  if (!central) {
    if (!s.centralizado) return comoSiempre();   // nunca mandó: la lista local sigue siendo la que vale
    // Ya mandó: la lista local puede tener accesos que la central ya quitó. No se usa para dejar entrar a nadie.
    return fijo ? entra("emergencia") : noEntra("sin_verificar", "nadie");
  }

  const destino = central.permitido ? rolDeNivel(central.nivel) : null;
  if (fijo) return entra(destino ? "central" : "emergencia");   // con el sí de la central o sin él, su fila no se toca
  if (!destino) return { ...noEntra("sin_acceso", "central"), sincronizar: s.local ? { baja: true } : null };
  // Vale cualquier dominio: un proveedor de afuera entra si quien lidera el área lo habilitó en Gluon.
  const igual = !!s.local && s.local.rol === destino.rol && (s.local.admin === true) === destino.admin;
  return { ...entra("central"), sincronizar: igual ? null : destino };
}

// ---------------------------------------------------------------------------
// La reconciliación (para que una baja se note sin esperar al próximo ingreso)
// ---------------------------------------------------------------------------
/**
 * Con la central mandando: qué filas locales hay que cambiar para que digan lo mismo que la central. Función pura.
 * Los fijos no se tocan. A quien la central ya no permite (o le dio un nivel que el CRM no conoce) se lo da de baja.
 * No da de alta a nadie: quien recibió el acceso en Gluon y nunca entró tiene su fila recién cuando entra.
 * Si falta la respuesta de alguien, falla sin proponer nada: no se cambia una parte de la lista con una respuesta a medias.
 *
 * @param {{email: string, rol: string, admin: boolean, fijo: boolean}[]} usuarios   Las filas de usuario_crm.
 * @param {{mail: string, central: boolean, permitido: boolean, nivel: string|null}[]} respuestas   Lo que contestó acceso_a por cada mail.
 */
export function planDeReconciliacion(usuarios, respuestas) {
  const porMail = new Map((respuestas || []).map((r) => [String(r.mail).trim().toLowerCase(), r]));
  const cambios = [];
  const resumen = { revisados: 0, bajas: 0, cambios: 0, sin_cambios: 0, fijos: 0 };
  for (const u of usuarios || []) {
    if (u.fijo === true) { resumen.fijos++; continue; }
    const r = porMail.get(String(u.email).trim().toLowerCase());
    if (!r || r.central !== true) throw new Error("falta la respuesta de la central para un usuario");
    resumen.revisados++;
    const destino = r.permitido ? rolDeNivel(r.nivel) : null;
    if (!destino) { cambios.push({ email: u.email, baja: true }); resumen.bajas++; }
    else if (u.rol !== destino.rol || (u.admin === true) !== destino.admin) { cambios.push({ email: u.email, ...destino }); resumen.cambios++; }
    else resumen.sin_cambios++;
  }
  return { cambios, resumen };
}

// ---------------------------------------------------------------------------
// Lo que toca la red: recibe `central` (equipo-central.mjs) y `local` (crearLocal)
// ---------------------------------------------------------------------------
/** Solo el código y el mensaje: el error del cliente de Postgres lleva colgados los parámetros de la consulta, que son mails. */
export function describirError(e) {
  const texto = [e?.code, e?.message ?? String(e)].filter(Boolean).join(" ");
  // Por si algún mensaje trae la cadena de conexión: lleva la contraseña del rol.
  return texto.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://***").slice(0, 200);
}

/** Compara dos claves sin cortar en la primera diferencia (se comparan sus huellas SHA-256, que miden siempre lo mismo). */
export async function mismaClave(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const huella = async (t) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
  const [x, y] = await Promise.all([huella(a), huella(b)]);
  let distinto = 0;
  for (let i = 0; i < x.length; i++) distinto |= x[i] ^ y[i];
  return distinto === 0;
}

const ESQUEMA = "crm_comunidades_v2";

/**
 * La base del CRM, con la clave de servicio (PostgREST): las filas de usuario_crm, el estado de acceso_central y las dos funciones
 * de db/077 que solo esa clave puede ejecutar.
 */
export function crearLocal({ supabaseUrl, serviceKey, fetchFn = fetch }) {
  const base = String(supabaseUrl).replace(/\/+$/, "") + "/rest/v1";
  const cabeceras = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };
  async function leer(ruta, que) {
    const r = await fetchFn(`${base}/${ruta}`, { headers: { ...cabeceras, "Accept-Profile": ESQUEMA } });
    if (!r.ok) throw new Error(`No se pudo consultar ${que} (HTTP ${r.status}).`);
    const filas = await r.json();
    if (!Array.isArray(filas)) throw new Error(`No se pudo consultar ${que} (respuesta inesperada).`);
    return filas;
  }
  async function llamar(funcion, argumentos, que) {
    // Los argumentos sin valor no viajan: toman el valor por defecto de la función.
    const cuerpo = Object.fromEntries(Object.entries(argumentos).filter(([, v]) => v !== null && v !== undefined));
    const r = await fetchFn(`${base}/rpc/${funcion}`, { method: "POST", headers: { ...cabeceras, "Content-Profile": ESQUEMA }, body: JSON.stringify(cuerpo) });
    if (!r.ok) throw new Error(`No se pudo ${que} (HTTP ${r.status}).`);
    const texto = await r.text();   // una función que no devuelve nada contesta sin cuerpo
    return texto ? JSON.parse(texto) : null;
  }
  return {
    /** La fila de una persona, o null. */
    async usuario(email) {
      return (await leer(`usuario_crm?select=email,rol,admin,fijo&email=eq.${encodeURIComponent(email)}`, "el registro de usuarios"))[0] ?? null;
    },
    /** Todas las filas. */
    usuarios: () => leer("usuario_crm?select=email,rol,admin,fijo&order=email", "el registro de usuarios"),
    /** La fila de acceso_central. Falla si no se puede leer (por ejemplo, si falta aplicar db/077). */
    async estado() {
      const fila = (await leer("acceso_central?select=central_manda,centralizado_en,ultima_siembra_en", "el estado de los accesos"))[0];
      if (!fila) throw new Error("No se pudo consultar el estado de los accesos (sin fila).");
      return fila;
    },
    anotar: ({ central = null, sembrados = null, resumen = null, error = null } = {}) =>
      llamar("anotar_central", { p_central: central, p_sembrados: sembrados, p_resumen: resumen, p_error: error }, "anotar lo que contestó la central"),
    /** Deja la fila como dice la central; con rol null, la da de baja. Devuelve alta, cambio, baja, sin_cambios o fijo. */
    sincronizar: (email, rol, admin) =>
      llamar("sincronizar_usuario_crm", { p_email: email, p_rol: rol, p_admin: admin === true }, "sincronizar el usuario con la central"),
  };
}

/**
 * Le manda a la central la lista local, para que el pase no deje a nadie afuera (contrato, 4.5): la central agrega los que le faltan y
 * no toca los que ya tiene. Devuelve cuántos había en la lista y cuántos agregó, o null si no se pudo. Nunca falla hacia afuera: de
 * esto no puede depender que alguien entre.
 */
export async function sembrar({ central, local, avisar = console.error }) {
  try {
    const lista = listaParaSembrar(await local.usuarios());
    const agregados = lista.length ? await central.sembrar(lista) : 0;
    await local.anotar({ sembrados: agregados }).catch((e) => avisar(`equipo: no se pudo anotar la siembra: ${describirError(e)}`));
    return { en_la_lista: lista.length, agregados };
  } catch (e) {
    avisar(`equipo: no se pudieron sembrar los accesos: ${describirError(e)}`);
    return null;
  }
}

/**
 * Un ingreso con la central configurada: junta lo que hace falta, decide (decidirIngreso) y deja escrito lo que la decisión pide.
 * Falla si no se puede leer el registro de usuarios (como siempre) o si no se puede dejar en la fila local lo que mandó la central:
 * en ese caso la base seguiría autorizando con el rol viejo (o con ninguno), así que esa persona no entra.
 */
export async function resolverIngreso({ email, dominioPropio, central, local, ahora = () => Date.now(), avisar = console.error }) {
  const [fila, estado, respuesta] = await Promise.all([
    local.usuario(email),
    local.estado().catch(() => null),
    central.accesoA(email).then((r) => ({ ok: true, r }), (error) => ({ ok: false, error })),
  ]);
  const d = decidirIngreso({
    configurada: true,
    dominioPropio,
    local: fila,
    // Sin poder leer la marca no se supone que la central nunca mandó: sería volver a la lista local a ciegas.
    centralizado: estado ? !!estado.centralizado_en : true,
    central: respuesta.ok ? respuesta.r : null,
  });

  if (!respuesta.ok) {
    const motivo = describirError(respuesta.error);
    avisar(`equipo: acceso_a no respondió: ${motivo}`);
    await local.anotar({ error: motivo }).catch(() => {});
  }
  if (d.manda === "emergencia") avisar("equipo: ingreso con un usuario fijo (acceso de emergencia), sin el sí de la central");

  if (d.sincronizar && d.entra) {
    await local.sincronizar(email, d.sincronizar.rol, d.sincronizar.admin);
  } else if (d.sincronizar) {
    // La baja no cambia el resultado (no entra): si no se pudo escribir, la hace la reconciliación.
    await local.sincronizar(email, null, false).catch((e) => avisar(`equipo: no se pudo dar de baja la fila local: ${describirError(e)}`));
  } else if (d.anotar !== null && (!estado || estado.central_manda !== d.anotar || (d.anotar && !estado.centralizado_en))) {
    // La marca se escribe solo cuando cambia (sincronizar_usuario_crm ya la deja): un ingreso común no escribe nada.
    await local.anotar({ central: d.anotar }).catch((e) => avisar(`equipo: no se pudo anotar lo que contestó la central: ${describirError(e)}`));
  }

  const ultimaSiembra = estado?.ultima_siembra_en ? Date.parse(estado.ultima_siembra_en) : NaN;
  if (d.sembrar && !(ahora() - ultimaSiembra < SIEMBRA_CADA_MS)) await sembrar({ central, local, avisar });
  return d;
}

/**
 * La reconciliación periódica (la llama la función accesos-equipo cada 15 minutos, db/078). Devuelve solo cantidades.
 *   - Sin EQUIPO_DATABASE_URL: no hace nada.
 *   - La central todavía no manda: le siembra la lista local.
 *   - La central manda: le pregunta por cada usuario local que no es fijo y deja las filas como ella dice.
 *   - La central no responde, o responde a medias: no toca nada. Nunca se da de baja a nadie por una falla.
 */
export async function reconciliar({ central, local, avisar = console.error }) {
  if (!central) return { ok: true, estado: "apagado" };

  let usuarios;
  try {
    usuarios = await local.usuarios();
    await local.estado();   // si falta db/077 se avisa acá, antes de hablar con la central
  } catch (e) {
    avisar(`equipo: ${describirError(e)}`);
    return { ok: false, estado: "error_local", error: "No se pudo leer la base del CRM (¿falta aplicar db/077?)." };
  }

  const revisables = usuarios.filter((u) => u.fijo !== true).map((u) => u.email);
  let respuestas;
  let plan = null;
  try {
    respuestas = await central.accesosDe(revisables.length ? revisables : [MAIL_TESTIGO]);
    if (!respuestas.length || respuestas.some((r) => r.central !== respuestas[0].central)) throw new Error("la central no contestó lo mismo para todos");
    if (respuestas[0].central === true) plan = planDeReconciliacion(usuarios, respuestas);
  } catch (e) {
    const motivo = describirError(e);
    avisar(`equipo: acceso_a no respondió: ${motivo}`);
    await local.anotar({ error: motivo }).catch(() => {});
    return { ok: false, estado: "sin_respuesta" };
  }

  if (!plan) {
    await local.anotar({ central: false }).catch((e) => avisar(`equipo: no se pudo anotar lo que contestó la central: ${describirError(e)}`));
    const siembra = await sembrar({ central, local, avisar });
    return { ok: siembra !== null, estado: "sembrando", ...(siembra || {}) };
  }

  let errores = 0;
  for (const c of plan.cambios) {
    try {
      await local.sincronizar(c.email, c.baja ? null : c.rol, c.baja ? false : c.admin);
    } catch (e) {
      errores++;
      avisar(`equipo: no se pudo sincronizar una fila: ${describirError(e)}`);
    }
  }
  const final = { ...plan.resumen, errores };
  await local.anotar({ central: true, resumen: final }).catch((e) => avisar(`equipo: no se pudo anotar la reconciliación: ${describirError(e)}`));
  return { ok: errores === 0, estado: "reconciliado", ...final };
}
