// Accesos del CRM desde Taquion Gluon: la reconciliación con la base central «equipo». La llama pg_cron cada 15 minutos (db/078).
// La lógica está en _shared/equipo.mjs y en logica.mjs (probadas con npm test).
//
// POST (sin cuerpo), con la clave de servicio en Authorization → solo cantidades, nunca mails:
//   { ok, estado: "apagado" }                                                  falta EQUIPO_DATABASE_URL: no hace nada
//   { ok, estado: "sembrando", en_la_lista, agregados }                        la central todavía no manda: se le copió la lista local
//   { ok, estado: "reconciliado", revisados, bajas, cambios, sin_cambios, fijos, errores }
//                                                                              la central manda: las filas locales quedaron como ella dice
//   { ok: false, estado: "sin_respuesta" }                                     la central no respondió: no se tocó nada
//
// Por qué existe: la autorización de cada pedido mira la tabla local (usuario_crm). Sin esto, a quien le quitan el acceso en Gluon
// le seguiría andando la sesión abierta hasta que venza (24 h).
//
// Secreto: EQUIPO_DATABASE_URL (el mismo que usa auth-cloudflare). SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
// Seguridad: solo acepta la clave de servicio. Se despliega con --no-verify-jwt porque el control lo hace la función.
//
// Deploy: supabase functions deploy accesos-equipo --use-api --no-verify-jwt
// Paso a paso: docs/how-to/pasar-los-accesos-a-gluon.md

import { crearManejador } from "./logica.mjs";

// El cliente de Postgres se carga recién cuando hay que hablarle a la central (sin el secreto, nunca). La versión va fija, igual que
// en auth-cloudflare: las dos funciones tienen que hablarle a la central con el mismo cliente.
const cargarPostgres = () => import("npm:postgres@3.4.11").then((m) => m.default);

Deno.serve(crearManejador({ env: Deno.env.toObject(), cargarPostgres }));
