// Genera public/vendor/supabase-js.mjs: supabase-js empaquetado en UN archivo, para no depender de esm.sh al abrir el CRM.
// Se corre a mano al actualizar la versión (npm run vendor) y el resultado se commitea. Ver docs/how-to/actualizar-supabase-js.md.
const path = require('path');
const esbuild = require('esbuild');
const pkg = require('@supabase/supabase-js/package.json');

esbuild.build({
  stdin: { contents: "export { createClient } from '@supabase/supabase-js';", resolveDir: path.join(__dirname, '..'), loader: 'js' },
  bundle: true, format: 'esm', minify: true, target: 'es2020', platform: 'browser',
  banner: { js: `/* @supabase/supabase-js ${pkg.version} (empaquetado con esbuild por scripts/vendor-supabase.js — no editar a mano) */` },
  outfile: path.join(__dirname, '..', 'public', 'vendor', 'supabase-js.mjs'),
  legalComments: 'inline',
}).then(() => console.log('[vendor-supabase] supabase-js ' + pkg.version + ' → public/vendor/supabase-js.mjs'))
  .catch((e) => { console.error(e); process.exit(1); });
