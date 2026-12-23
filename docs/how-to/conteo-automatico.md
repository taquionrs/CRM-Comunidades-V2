# Conteo automático de miembros: etapa 1 (comparación)

El programa del repo `conteo-miembros-wsp` envía una vez por día los teléfonos de cada grupo. El CRM los compara con los miembros activos y devuelve solo cantidades. **No cambia ningún miembro**: la carga sigue siendo la manual ([cargar-miembros-de-un-grupo.md](cargar-miembros-de-un-grupo.md)).

## Puesta en marcha (una sola vez)

1. Aplicar `db/088_conteo_automatico.sql`.
2. Generar la clave en una PC. Queda copiada en el portapapeles (guardarla en el gestor de claves) y muestra el comando SQL con su hash:

```powershell
$c = -join ((48..57 + 65..90 + 97..122) * 2 | Get-Random -Count 40 | ForEach-Object { [char]$_ }); Set-Clipboard $c; $h = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($c)) | ForEach-Object { $_.ToString('x2') }); "insert into crm_comunidades_v2.config_conteo_automatico (clave_hash) values ('$h') on conflict (id) do update set clave_hash = excluded.clave_hash, actualizado_en = now();"
```

3. Pegar ese comando SQL en el editor SQL de Supabase y ejecutarlo.
4. En el programa, cargar `CRM_URL`, `CRM_ANON_KEY` (la clave pública del proyecto) y `CRM_CONTEO_CLAVE`.

Para cambiar la clave, repetir los pasos 2 a 4.

## Qué se ve

- En el mensaje de Google Chat: por comunidad, cuántos tiene el CRM, cuántos trae el conteo, cuántos entrarían y cuántos saldrían.
- En la base: `conteo_automatico_registro`, una fila por envío con esas cantidades.

El nombre de cada comunidad tiene que coincidir con el del CRM (sin importar tildes ni mayúsculas). Las que no existen o están ocultas no se comparan y aparecen como «sin comparar».

## Riesgo

La entrada se llama desde internet. Quien tuviera la clave podría enviar un conteo falso (en esta etapa no altera datos) y, enviando un solo número, saber si ya es miembro. No puede listar ni leer teléfonos. Si la clave se filtra, cambiarla.
