# Cómo mudar el CRM de Vercel a Netlify

El repo ya trae lo necesario (`netlify.toml` y `netlify/functions/biblioteca.mjs`). Vercel ignora esos archivos: mientras no se mude, todo sigue igual. Probado en local con `netlify dev`: el panel carga y `/api/biblioteca` responde igual que en Vercel (401 sin sesión o con sesión vencida).

## Qué se mueve y qué no
- **Se mueve**: el panel (`public/`, estático) y la ruta `/api/biblioteca` (Biblioteca con login).
- **No se mueve**: la base, las Edge Functions y las tareas programadas (pg_cron) viven en Supabase.

## Pasos
1. Crear el sitio en Netlify desde el repo `taquionrs/CRM-Comunidades-V2` (rama `master`). Build y carpeta salen de `netlify.toml`.
2. Cargar `SUPABASE_URL` y `SUPABASE_ANON_KEY` (los mismos valores que en Vercel; ver [variables de entorno](../reference/variables-de-entorno.md)). Valen para el build y para la función.
3. Probar en la URL de Netlify **antes** de tocar nada más: ingresar, abrir una pestaña con datos y abrir un documento de la Biblioteca.
4. Ajustar la URL nueva en: secreto `PANEL_URL` de Supabase (`supabase secrets set PANEL_URL=...`; lo usa el login con SSO), la aplicación de Cloudflare Zero Trust si su URL de retorno apunta al panel, y los textos de README y docs que nombran `crm-comunidades-v2.vercel.app`.
5. Recomendado: usar un dominio propio para el panel; así una mudanza futura no cambia la dirección.
6. Cuando todo ande, dejar de desplegar en Vercel.

## Avisos
- Cambiar de dirección borra la sesión guardada en el navegador: cada persona vuelve a entrar con el SSO una vez.
- Netlify no despliega solo si no se conecta el repo: conectarlo en el paso 1 o desplegar a mano con `netlify deploy --build --prod`.
- Si se agrega un PDF a la Biblioteca, el flujo es el mismo (carpeta `biblioteca/` + ficha); `netlify.toml` ya la copia a la función.
