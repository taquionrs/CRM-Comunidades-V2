# Configurar pulso-lectura (la Vista general de Pulso)

Pulso muestra una **Vista general** que es una copia de lectura de este CRM. Para eso lee de la Edge Function `pulso-lectura`, que usa un token propio y de solo lectura. Contrato y errores: [Contrato JSON de pulso-lectura](../reference/contrato-json-pulso-lectura.md).

> Hacerlo es **infraestructura**: lo hace una persona (no un chat), y el token no se pega en chats, PRs ni archivos del repo.

## Pasos

1. **Generar el token** (32 caracteres o más, al azar). Por ejemplo, en PowerShell:
   ```powershell
   [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]]) -replace '[+/=]',''
   ```
   Guardalo en tu gestor de claves (en este equipo, `Desktop\Claves.md\CRM`).
2. **Cargarlo en el CRM** (Supabase), con la CLI logueada y el proyecto linkeado:
   ```powershell
   supabase secrets set PULSO_LECTURA_TOKEN=<el token>
   ```
3. **Desplegar la función**:
   ```powershell
   supabase functions deploy pulso-lectura --use-api --no-verify-jwt
   ```
   `--no-verify-jwt` es a propósito: no usa la sesión de un usuario del CRM, se protege con su propio token (igual que `manychat-webhook`).
4. **Cargar lo mismo en Pulso** (Vercel → Settings → Environment Variables), como *Sensitive*:
   - `CRM_PULSO_URL` = `https://<proyecto>.supabase.co/functions/v1/pulso-lectura`
   - `CRM_PULSO_TOKEN` = el mismo token del paso 1
5. **Redeploy de Pulso** y abrir la Vista general: tiene que mostrar los clientes y la fecha del último dato de Meta.

## Si algo falla

| Se ve en Pulso | Causa |
|---|---|
| «El CRM rechazó el token» | `CRM_PULSO_TOKEN` no coincide con `PULSO_LECTURA_TOKEN`. |
| «…apagada… / HTTP 503» | Falta cargar `PULSO_LECTURA_TOKEN` (la función queda cerrada) o la base no respondió. |
| «El CRM no encontró ese cliente» | El cliente no está activo o el slug cambió. |
| «Falta conectar Pulso con el CRM» | Faltan las variables en Pulso. |

## Cambiar o quitar el token

Para rotarlo: repetí los pasos 1, 2 y 4 (el CRM y Pulso tienen que quedar con el mismo valor). Para apagar la conexión: `supabase secrets unset PULSO_LECTURA_TOKEN`; la función responde 503 y Pulso avisa que no puede leer.
