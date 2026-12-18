# Meta en vivo: traer de Windsor, a pedido y para el rango elegido

Hasta ahora Windsor escribía una vez por día y el panel mostraba eso. Con **"Traer de Meta ahora"** (Control_Comunidades) el CRM le pregunta a Windsor **en el momento**, para el rango de fechas que elegiste, y actualiza el gasto y las conversaciones de Meta. Aplica las mismas reglas de siempre: solo suman las campañas que cuentan y cada una va a su comunidad (ver `configurar-windsor-ai.md`).

## Cómo se usa
1. En Control_Comunidades elegí **Desde** y **Hasta** (hasta **31 días** por vez; no se aceptan fechas futuras). Si dejás las dos vacías, trae los **últimos 7 días hasta ayer**.
2. Tocá **Traer de Meta ahora**. Tarda entre unos segundos y **1 minuto** (Windsor demora unos 15 a 30 segundos por cada 14 días de datos).
3. Al terminar, el panel muestra un resumen ("Windsor devolvió N filas… se actualizaron M registros · no cuenta por regla: …") y se recarga con los números nuevos.
4. Se puede volver a usar pasados **45 segundos**. Cada consulta queda en **Consultas** como una conversión ("windsor_raw.en_vivo desde a hasta").

**Para traer un período más largo, hacerlo en tramos** de hasta 31 días (por ejemplo, del 14/08 al 13/09, y después del 14/09 al 14/10).

## Qué hace por dentro
1. El panel llama a la función del servidor `meta-en-vivo` con el rango.
2. La función pide a Windsor (conector Facebook) el rango en ventanas de 14 días y en paralelo.
3. Le pasa las filas a la base (`meta_en_vivo_aplicar`, `db/027`), que usa **la misma lógica de asignación** que la sincronización diaria: reglas de `comunidad_meta_origen`, campañas que no cuentan, y limpieza de lo que ya no corresponde **solo en las fechas pedidas**.
4. La actualización diaria sigue funcionando igual.

## Puesta en marcha (una vez)
1. **Cargar la clave de Windsor como secreto** de la función. En Supabase → Edge Functions → Secrets, agregar `WINDSOR_API_KEY` (o `supabase secrets set WINDSOR_API_KEY=...`). La clave **nunca** va en el panel, en el repositorio ni en el chat. La función no la devuelve ni la registra: la enmascara en cualquier mensaje de error.
2. **Aplicar `db/027_meta_en_vivo.sql`** (con su ensayo con rollback primero).
3. **Desplegar la función.** El control de acceso lo hace la propia función: exige una sesión del CRM con rol Marketing (`_shared/acceso.mjs`). Por eso se despliega sin la verificación de token de Supabase:

   ```bash
   supabase functions deploy meta-en-vivo --use-api --no-verify-jwt
   ```
4. Probar con un rango corto (por ejemplo, los últimos 3 días) y revisar el resumen y Consultas.

## Carga automática cada hora (db/081)
Desde la migración `db/081`, Meta se trae sola **cada hora, de 08:00 a 22:00 (hora de Argentina)**, sin tocar ningún botón:
- **Agregado** (`meta-en-vivo-programado`, minuto 0): los últimos 3 días, lo que alimenta Control_Comunidades.
- **Por anuncio** (`meta-anuncios-programado`, minuto 20): los últimos 3 días de cada anuncio, con video, Hook y Hold. Es lo que lee la Vista general. Solo guarda los anuncios cuya campaña y conjunto tengan una regla en [clientes y campañas de Meta](../reference/clientes-y-campanas-de-meta.md).
- Usan los dos secretos del Vault de `db/075` (`crm_service_role_key` y `crm_project_url`). Si faltan, la corrida falla y queda el motivo en `cron.job_run_details`.
- Para ver cómo van las corridas: `select j.jobname, d.status, d.start_time, left(d.return_message,150) from cron.job_run_details d join cron.job j using(jobid) where j.jobname like 'meta-%' order by d.start_time desc limit 10;`
- Para frenar: `select cron.unschedule('meta-en-vivo-programado');` y `select cron.unschedule('meta-anuncios-programado');`. Para cambiar el horario, volver a correr el `cron.schedule` de `db/081` con otra expresión.
- Meta y Windsor tienen su propia demora (de minutos a unas horas): «cada hora» es la frecuencia de consulta, no que el dato sea de ese mismo minuto.

## Seguridad
- Solo la puede usar un usuario del CRM con rol **Marketing** y sesión vigente (login con SSO, ver [configurar el login](configurar-sso-cloudflare.md)). Además, la acotan dos límites: **31 días por pedido** y **una consulta cada 45 segundos** (se controla en la base).
- Consume cuota de la API de Windsor. No devuelve teléfonos ni datos de personas: solo un resumen de cuántas filas se actualizaron.
- Con el SSO, la función pasa a exigir usuario.

## Si algo falla
| Mensaje | Causa | Qué hacer |
|---|---|---|
| "Falta cargar la clave de Windsor como secreto de la función" (501) | No está `WINDSOR_API_KEY` | Cargarla como secreto y volver a intentar |
| "Esperá un momento: ya se consultó Windsor hace instantes" (429) | Hubo otra consulta hace menos de 45 s | Esperar un poco |
| "El máximo es de 31 días por vez" | Rango demasiado largo | Traerlo en tramos |
| "Windsor respondió HTTP 429 / 5xx" o "timeout" | Windsor está lento o saturado | Probar con un rango más corto o más tarde |
| La función no existe (404) | No se desplegó | Desplegarla con el comando de arriba |

## Desglose por campaña (debajo de la tabla)

Desde la migración `db/029`, cada vez que se trae Meta (la corrida diaria o "Traer de Meta ahora") se guarda también el detalle por campaña y conjunto de **lo que cuenta**. En Control_Comunidades aparece debajo de la tabla como "Desglose de campañas contempladas": agrupado por medio (hoy Meta Ads), con cada campaña desplegable para ver sus conjuntos y la comunidad a la que suman.

- Muestra solo lo que suma en la tabla de arriba; lo que no cuenta se ve en "Consultas".
- Respeta el período y la comunidad elegidos.
- Los días anteriores a la migración no tienen detalle hasta volver a traerlos: elegí esas fechas y tocá "Traer de Meta ahora" (de a 31 días como máximo). El panel avisa cuánto falta cuando el desglose no coincide con la inversión de la tabla.
