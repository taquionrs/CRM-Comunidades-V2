# Modularización del panel (en curso)

**Decisión (10/12/2026):** el panel pasa de un solo archivo a **módulos nativos del navegador** (`<script type="module">`, sin framework ni compilación), con las reglas que dejan abierta una migración posterior a Next.js. Plan completo: `Plan de modularizacion del CRM - V1.md` (en la carpeta de trabajo de Juan).

## Dónde está cada cosa hoy
- `public/index.html`: estilos y armazón (menú lateral, contenedor, encabezado). Carga `config.js` (clave pública, generada en el build) y `app/main.js`.
- `public/app/main.js`: **toda la lógica**, movida tal cual desde el `<script>` de `index.html` (PR 0). De acá se van a separar `util/`, `nucleo/`, `datos/` y `pestanas/`, de a una PR.
- `public/app/util/formato.js` y `util/csv.js` (PR 1): formatos de número, dinero, porcentaje y fecha, `esc()`, `soloDigitos`, `haceCuanto` y las celdas de CSV. Funciones puras, con pruebas directas (`tests/util-formato.test.mjs`). `public/app/package.json` (`"type": "module"`) permite que Node las importe en las pruebas; el navegador no lo necesita.
- `public/app/nucleo/` (PR 2): `roles.js` (qué ve cada rol, recibe el acceso), `menu.js` (menú configurable: orden, ocultas, guardado, pantalla) y `novedades.js` (la campanita: la lista y sus funciones). `main.js` les pasa el estado (`state.acceso`); ellos no lo tocan.
- `public/app/nucleo/estado.js` y `nucleo/tabs.js` (PR 3): `state` (el objeto único de la sesión), `TABS`/`TAB_SUB` (las pestañas y sus subtítulos) y las reglas puras `tabValida` y `tituloDeTab`. Cada clave de `TABS` es una ruta futura (una carpeta de `app/` en Next.js). El despacho de cada pestaña dentro de `renderAll` sigue en `main.js` hasta que cada pestaña tenga su módulo (PR 5 a 9).
- `public/app/datos/` (PR 4): `cliente.js` (único lugar donde se crea el cliente de Supabase), `filtros.js` (período y comunidad sobre una consulta) y `consultas.js` (una función `load…` por pantalla de datos: kpis, comunidades, CRR, acciones, Base_Limpia, Data_Deduplicada, Data_Cruda). Quedan en `main.js` las consultas de pestañas que todavía no tienen módulo (Encuentros, Formularios, Integraciones, Planilla, Meta en vivo, sesión y acceso); se mueven con su pestaña (PR 5 a 9).
- `public/app/pestanas/integraciones.js` (PR 5): la primera pestaña con módulo propio, como modelo para las demás: pantalla (`renderFuentes`), reglas puras (`estadoFuente`, `fuentesDeDatos`) y su consulta (`loadFuentes`). Las lecturas de formularios (`loadRespuestasFormularios`, `loadRechazadosFormularios`) pasaron a `datos/consultas.js` porque las comparten Integraciones y Respuestas_Formularios.
- `public/app/pestanas/miembros-semanales.js`: tabla "Miembros nuevos por semana, por comunidad" de Overview (conteos de `db/057`, signo + / − contra la semana anterior). Si `db/057` no está aplicada, la consulta devuelve `null` y Overview se ve igual, sin la tabla.
- `public/app/pestanas/encuentros.js` (PR 6): pantalla, eventos y consulta de Encuentros. `wireEncuentros(data, recargar)` recibe la función para volver a dibujar, así el módulo no importa `main.js` (regla: las pestañas nunca importan `main.js`). Piezas compartidas que salieron de `main.js`: `util/ui.js` (`kpiGrid`) y `util/paginas.js` (`nombrePagina`).
- `public/app/pestanas/formularios.js` (PR 7): Respuestas_Formularios completa (respuestas, envíos rechazados y la vista Personas). `wireFormularios(recargar, filtroDatos)` recibe la función para volver a dibujar y la del período. `avisoLimite` pasó a `util/ui.js` porque lo usan Data_Cruda y esta pestaña.
- `public/app/pestanas/base-limpia.js`, `dedup.js` y `crudo.js` (PR 8): Base_Limpia, Data_Deduplicada y Data_Cruda (con Contactos repetidos, estado en la planilla y exportación a CSV). Sus `wire…` reciben `recargar`. Piezas compartidas: `nucleo/filtros-datos.js` (la barra de período y comunidad de las tres, más `filtroDatos`) y `util/canal.js` (WhatsApp/Instagram y el aviso del campo Nombre). Las lecturas de la planilla y de contactos repetidos pasaron a `datos/consultas.js`. Una prueba revisa que `main.js` le pase `recargar` a cada `wire…`.
- `public/app/pestanas/atribucion.js` y `usuarios.js` (PR 9, parte 1): Atribución (solo texto) y Usuarios (alta, cambio de rol, baja). `wireUsuarios(recargar)` recibe la función para volver a dibujar y la lectura `loadUsuariosCrm` vive en `datos/consultas.js`. Faltan Overview y Control_Comunidades (PR 9, parte 2), las más grandes.
- `public/app/pantallas/` (PR 9, parte 2a): las tres ventanas de pantalla completa que se abren con un botón: `campanas.js` (Campañas de Meta), `consultas-windsor.js` (trazabilidad de Windsor) y `carga-miembros.js` (Cargar miembros). Cada una exporta solo su función `abrir…`, que `main.js` enlaza a los botones de Overview y Control_Comunidades. Siguen en `main.js`: Overview y Control_Comunidades (tabla, columnas, CRR, exportaciones, reporte semanal, "Traer de Meta"), que se mueven en los pasos siguientes.
- `public/app/nucleo/periodo.js` y `public/app/pestanas/acciones.js` (PR 9, parte 2b): lo que comparten Overview y Control_Comunidades. `periodo.js` tiene los atajos de fecha (hora de Buenos Aires) y los controles de comunidad y período (`wireFiltrosPeriodo(recargar)`). `acciones.js` tiene la franja "Para completar" y los botones de cada acción (`wireAcciones(recargar, traerMetaEnVivo)`; `traerMetaEnVivo` se pasa por parámetro hasta que se mueva Control). Una prueba nueva exige que todo nombre que un archivo importa exista en el módulo de origen.
- `tests/modulos-sin-sueltos.test.mjs` (red de seguridad, PR 6): falla si un módulo usa un nombre que solo existe en `main.js` o usa algo que exporta otro módulo sin importarlo. Es lo que habría detectado el error de la PR 5.
- `public/vendor/supabase-js.mjs`: copia propia de supabase-js (ver `how-to/actualizar-supabase-js.md`).

## Reglas para los módulos nuevos
1. Lógica pura (cálculos, formatos, filtros) separada de la pantalla: recibe datos y devuelve datos, sin tocar `document` ni `state`.
2. Todas las llamadas a Supabase en una capa de datos.
3. Una pestaña = un módulo con `renderX(datos)` y `wireX()`.
4. Estado compartido en un solo módulo.
5. Sin globales en `window` salvo la configuración.
6. Una ruta por pestaña, pensada para coincidir con la de Next.js.

## Pruebas
Las pruebas siguen recortando bloques con marcas (`/* X:INICIO */ … /* X:FIN */`), pero ahora a través de `tests/helpers/fuente.mjs`, que junta `index.html` y todo `public/app/**`. Así un bloque puede cambiar de archivo sin tocar la prueba. La prueba «el script completo del CRM…» compila cada archivo (y falla con una declaración repetida, como la del 9/12).

Después de tocar `public/app/` abrí el CRM real con `?v=algo` y mirá la consola: el navegador cachea cada módulo.
