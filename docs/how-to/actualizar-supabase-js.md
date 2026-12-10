# Cómo actualizar supabase-js del CRM

El CRM no baja `supabase-js` de internet al abrirse: usa una copia propia, `public/vendor/supabase-js.mjs` (un solo archivo, ~220 KB). Así no depende de `esm.sh` para arrancar (auditoría del 10/12/2026: 14 de los 21 pedidos de arranque iban a ese servidor).

## Cuándo
Cuando haya una versión nueva que necesites, o por un aviso de seguridad. No hace falta actualizarla seguido.

## Pasos
1. `npm install --save-dev @supabase/supabase-js@2` (o la versión que quieras).
2. `npm run vendor` regenera `public/vendor/supabase-js.mjs`. La primera línea del archivo dice qué versión es.
3. `npm test` (la prueba `vendor-supabase` comprueba que exporta `createClient`).
4. Abrí el CRM en el navegador (con `?v=algo` para evitar la caché) y mirá que cargue y que no haya errores en la consola.
5. Commit del archivo regenerado y del `package.json`.

## Qué no cambia
La exportación a Excel todavía baja `xlsx` de `esm.sh` **solo cuando se exporta** (no al abrir). Si ese servidor cae, el CRM abre igual y solo falla esa exportación.
