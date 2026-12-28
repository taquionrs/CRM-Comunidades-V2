# Conteo automático de miembros

El programa del repo `conteo-miembros-wsp` envía una vez por día todos los grupos que están dentro de una Comunidad de WhatsApp. Mientras la carga automática esté apagada, el CRM solo compara y no cambia nada; la carga sigue siendo la manual ([cargar-miembros-de-un-grupo.md](cargar-miembros-de-un-grupo.md)).

## Cómo se crea un grupo nuevo

1. Crear el grupo **dentro** de la Comunidad de WhatsApp del cliente. El nombre de la comunidad tiene que ser el nombre del cliente; el del grupo, la localidad.
2. Agregar el número del programa al grupo.

En el siguiente conteo se crea en el CRM lo que falte (comunidad, y cliente si es nuevo) y ese primer conteo queda como sus miembros iniciales (Mi). La inversión de Meta, ManyChat y las landings se configuran aparte.

Si un grupo cayó en la comunidad equivocada, se corrige en la tabla `grupo_wsp` (columna `comunidad_id`).

## Puesta en marcha (una sola vez)

1. Aplicar `db/088` a `db/090`.
2. Generar la clave en una PC (la copia al portapapeles, espera, y después copia el comando SQL):

```powershell
$c = -join ((48..57 + 65..90 + 97..122) * 2 | Get-Random -Count 40 | ForEach-Object { [char]$_ }); Set-Clipboard $c; Read-Host "Clave copiada. Guardala en tu gestor y apreta Enter" | Out-Null; $h = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($c)) | ForEach-Object { $_.ToString('x2') }); Set-Clipboard "insert into crm_comunidades_v2.config_conteo_automatico (clave_hash) values ('$h') on conflict (id) do update set clave_hash = excluded.clave_hash, actualizado_en = now();"; "Ahora pega en el editor SQL de Supabase y apreta Run."
```

3. En el programa, cargar `CRM_URL`, `CRM_ANON_KEY` (la clave pública del proyecto) y `CRM_CONTEO_CLAVE`.

## Encender la carga automática

Antes, aplicar `db/093` (guarda cada entrada y salida desde el primer día). Lo hace una persona en el editor SQL, cuando las comparaciones coincidan con la realidad:

```sql
update crm_comunidades_v2.config_conteo_automatico set carga_habilitada = true;
```

Para apagarla, lo mismo con `false`.

Con la carga encendida:
- Miembros y Mf se actualizan todos los días.
- La foto para el CRR se guarda lunes y jueves (como la carga manual), no todos los días.
- **Freno:** si una comunidad traería más bajas que el máximo entre 3 y el 10 %, o más altas que el máximo entre 15 y el 50 %, no se toca y se avisa. Se revisa y se carga a mano.

## Qué se ve

- En el mensaje de Google Chat: por comunidad, miembros, altas y bajas; lo que se creó, lo que se frenó y los grupos sueltos.
- En la base: `conteo_automatico_registro`, una fila por envío, con cantidades.

## Repetir el conteo del día

El programa cuenta una vez por día. Si el envío falló, en la consola del servicio: `rm /data/conteos/ultimo-dia.txt` y reiniciar el servicio.

## Riesgo

La entrada se llama desde internet. **Con la carga encendida, quien tuviera la clave podría crear clientes y comunidades falsos o alterar miembros** (dentro del freno). No puede listar ni leer teléfonos. Si la clave se filtra, apagar la carga y cambiarla.
