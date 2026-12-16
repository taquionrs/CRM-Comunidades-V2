// Login del CRM con Cloudflare Zero Trust (SSO). La lógica está en flujo.mjs (probada con npm test).
//
// Secretos (Supabase → Edge Functions → Secrets): OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, SESSION_SECRET (32+
// caracteres) y PANEL_URL (https://crm-comunidades-v2.vercel.app). Opcional: ALLOWED_EMAIL_DOMAINS (por omisión taquion.com.ar).
// SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.
//
// Opcional: EQUIPO_DATABASE_URL, la conexión a la base central «equipo» (rol equipo_plataformas). Con ella, quién entra y con
// qué nivel se le pregunta a Taquion Gluon (docs/how-to/pasar-los-accesos-a-gluon.md). Sin ella todo sigue como hasta ahora:
// no se abre ninguna conexión y decide la tabla usuario_crm.
//
// Deploy: supabase functions deploy auth-cloudflare --use-api --no-verify-jwt
// (sin verificar JWT: la abre el navegador antes de tener sesión). Paso a paso: docs/how-to/configurar-sso-cloudflare.md

import { crearCentral } from "../_shared/equipo-central.mjs";
import { crearSso } from "./flujo.mjs";

// El cliente de Postgres se carga recién cuando hay que hablarle a la central: sin el secreto EQUIPO_DATABASE_URL esta función sigue
// sin cargar código de terceros, como hasta ahora. La versión va fija (la misma que usa Ideas Growing contra esta base): por acá pasa
// cada ingreso, así que un cambio de versión se decide y se prueba en una PR; no entra solo en un deploy.
const cargarPostgres = () => import("npm:postgres@3.4.11").then((m) => m.default);

const env = Deno.env.toObject();
const sso = crearSso({ env, central: crearCentral({ url: env.EQUIPO_DATABASE_URL, cargarPostgres }) });

Deno.serve((req) => sso.manejar(req));
