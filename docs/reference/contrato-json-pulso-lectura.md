# Contrato JSON de pulso-lectura

La Edge Function `pulso-lectura` es lo que lee la **Vista general de Pulso** (`/crm` en Pulso, una copia de lectura de este CRM). Este CRM es la fuente de verdad: Pulso no calcula el resumen, solo lo pide. Código: [`supabase/functions/pulso-lectura/`](../../supabase/functions/pulso-lectura/).

## Por qué una función propia (y no `panel-data`)

`panel-data` acepta la clave de servicio de Supabase, que da acceso total a la base: no se le da a Pulso. `pulso-lectura` tiene su **propio token de solo lectura** (`PULSO_LECTURA_TOKEN`), y con él solo se pueden pedir estas cuatro consultas. Solo `GET`, sin CORS (la llama el servidor de Pulso, no un navegador) y **sin datos personales**: nada de nombres ni teléfonos de personas, solo agregados.

## Pedido

`GET /functions/v1/pulso-lectura?recurso=<recurso>[...]` con `Authorization: Bearer <PULSO_LECTURA_TOKEN>`.

| `recurso` | Parámetros | Función de base |
|---|---|---|
| `semaforo` | — | `semaforo_clientes()` |
| `video` | `cliente=<slug>`, `desde`, `hasta`, opcional `comunidad=<uuid>` | `video_por_anuncio(cliente, desde, hasta, comunidad)` |
| `embudo` | `cliente=<slug>`, `desde`, `hasta` | `embudo_cliente(cliente, desde, hasta)` |
| `eventos` | `cliente=<slug>`, `desde`, `hasta` | `eventos_landing_cliente(cliente, desde, hasta)` |

Fechas `AAAA-MM-DD`, `desde` ≤ `hasta`, hasta 366 días. El `cliente` es el **slug** (`cliente.slug`) de un cliente **activo**; la función lo traduce al id interno, que no sale del CRM.

## Respuesta

```json
{ "timestamp_update": "2026-12-18T15:00:00.000Z", "ultimo_dia_meta": "2026-12-17", "datos": [ ... ] }
```

`ultimo_dia_meta` es el último día con datos de Meta del cliente (en `semaforo`, el más reciente entre todos). `datos` trae las columnas que devuelve cada función de base (db/079 y db/080), con una excepción: `semaforo` **no incluye `cliente_id`**.

| Recurso | Columnas de `datos` |
|---|---|
| `semaforo` | `nombre, slug, rojas, amarillas, otras, principal, ultimo_dia_meta` |
| `video` | `comunidad_id, comunidad, ad_id, ad_nombre, campana_nombre, adset_nombre, dias, inversion, impresiones, conversaciones, imp_con_video, reproducciones_3s, thruplays, visitas_perfil, seguidores_ig` (Hook y Hold los calcula Pulso con estas columnas; `null` = Meta no lo informó) |
| `embudo` | `orden, etiqueta, fuente, valor, nota, origen` |
| `eventos` | `landing, evento, destino, eventos, visitantes` |

## Errores

| Código | Cuándo |
|---|---|
| 400 | Recurso, cliente o fechas inválidos. |
| 401 | Sin token o token incorrecto. |
| 404 | No hay un cliente activo con ese slug. |
| 405 | Cualquier método que no sea `GET`. |
| 429 | Más de 60 pedidos por minuto (límite por instancia de la función). |
| 503 | La función está **cerrada** (no hay `PULSO_LECTURA_TOKEN` cargado) o la base no respondió. El mensaje no incluye el detalle del error. |

El token nunca se escribe en una respuesta ni en un log. La comparación es de tiempo constante.

## Probar

`node --test tests/pulso-lectura.test.mjs` (base simulada; no hace falta Deno ni red). Cómo desplegarla y cargar el token: [Configurar pulso-lectura](../how-to/configurar-pulso-lectura.md).
