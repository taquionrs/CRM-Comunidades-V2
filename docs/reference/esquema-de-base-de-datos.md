# Referencia: esquema de base de datos

> **Generado automáticamente** desde las 91 migraciones de [`db/`](../../db/) con `node scripts/generar-esquema.mjs` (Postgres local, sin tocar ninguna base real). Para actualizarlo después de una migración nueva, volver a correr el script. Los comentarios de cada tabla, vista y función son los que están escritos en las propias migraciones.
>
> Resumen: **43 tablas, 4 vistas y 105 funciones** en el schema `crm_comunidades_v2`. El schema vive en el mismo proyecto de Supabase que Pulso y que el schema `landings` de Norte-KPI, pero sin ninguna tabla propia compartida; el CRM **lee** `landings` (formularios, eventos, contenido publicado) desde las funciones de Marketing.

## Cómo está organizada la información

- **El cliente** es una cuenta de ManyChat con sus comunidades. **La persona** es `(cliente_id, telefono_id)`: `telefono_id` es el teléfono en dígitos (mínimo 8) o `ig:<id>` si vino por Instagram, así que **es un dato personal**. Dos clientes con el mismo teléfono son dos personas distintas.
- **Lo que entra:** eventos del bot (`evento_crudo`, solo se agrega), listas de miembros de los grupos (`miembro_comunidad`) y formularios de las landings (`landings.form_submissions`).
- **La atribución** es por primer contacto (vista `evento_deduplicado`). **El enriquecimiento** (nombre, email, barrio donde vive, etiquetas, estado) está en `usuario_curado`, con historial del estado.
- **Seguridad:** desde `031` toda tabla tiene RLS y no se lee nada sin sesión; los datos personales y la plata son solo del rol Marketing; el rol General ve conteos sin importes. Ver [configurar el login](../how-to/configurar-sso-cloudflare.md).

## Migraciones que no están (a propósito)
- **`005_rls_por_cliente`**: se borró. Pensaba restringir la lectura por cliente antes del login; quedó reemplazada por `030` (usuarios y SSO) y `031` (cerrar el acceso por rol), que cierran todo de una vez. Varios comentarios de migraciones viejas todavía la nombran como "futura".
- **`033_objetivos_puesto`**: se quitó (PR #63) junto con la pestaña Objetivos, porque nunca se aplicó. El número quedó libre.

## Tablas

### `accion_pospuesta` (045)
Acciones del centro de acciones puestas en silencio hasta una fecha, con el motivo. Solo se escribe con posponer_accion().

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `codigo` | text | no nulo |
| `hasta` | date | no nulo |
| `motivo` | text |  |
| `por` | text |  |
| `creada_en` | timestamp with time zone | no nulo · por defecto now() |

### `activacion_config` (074)
Activación (Email) por cliente: páginas (landings) cuyos formularios cuentan para saber quién aceptó recibir emails. Solo se lee con activacion_destinatarios().

| Columna | Tipo | Notas |
|---|---|---|
| `cliente_id` | uuid | PK · no nulo |
| `landings` | text[] | no nulo · por defecto '{}'::text[] |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto now() |
| `envio_habilitado` | boolean | no nulo · por defecto false |
| `envio_habilitado_por` | text |  |
| `envio_habilitado_en` | timestamp with time zone |  |

### `activacion_envio_registro` (087)
Activación (Email): registro de quién habilitó el envío, subió contactos, mandó pruebas y envió campañas (con campaña, asunto y cantidad). Solo lo escribe la función activacion-email.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | bigint | PK · no nulo · por defecto nextval('activacion_envio_registro_id_seq'::regclass) |
| `cliente_id` | uuid | no nulo |
| `tipo` | text | no nulo |
| `usuario` | text |  |
| `campana` | text |  |
| `asunto` | text |  |
| `destinatarios` | integer |  |
| `detalle` | text |  |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |

### `ads_campana_dia` (029)
Gasto y resultados por día, medio, campaña, conjunto y comunidad (solo lo que cuenta para las métricas). Lo escribe la sincronización con Windsor. Sin datos personales.

| Columna | Tipo | Notas |
|---|---|---|
| `medio` | text | no nulo · por defecto 'Meta Ads'::text |
| `cliente_id` | uuid | no nulo |
| `comunidad_id` | uuid |  |
| `fecha` | date | no nulo |
| `campana` | text | no nulo |
| `adset` | text | no nulo · por defecto ''::text |
| `inversion` | numeric(14,2) | no nulo · por defecto 0 |
| `conversaciones` | integer | no nulo · por defecto 0 |
| `impresiones` | integer | no nulo · por defecto 0 |
| `clics` | integer | no nulo · por defecto 0 |
| `leads` | integer | no nulo · por defecto 0 |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto clock_timestamp() |
| `clics_enlace` | integer |  |

### `anuncio_codigo` (039)
Catálogo de códigos por anuncio: el código que va al final del mensaje precargado de cada anuncio de Meta. Lo lee el webhook de ManyChat.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `comunidad_id` | uuid | no nulo |
| `codigo` | text | no nulo |
| `anuncio_nombre` | text | no nulo |
| `campana_nombre` | text |  |
| `activo` | boolean | no nulo · por defecto true |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |
| `ad_id` | text | ID del anuncio en Meta (Windsor). Con él se vincula el código con las métricas por anuncio. |
| `adset_nombre` | text |  |
| `automatico` | boolean | no nulo · por defecto false · true = el código lo generó el CRM al ver el anuncio en Windsor; false = se cargó a mano. |

### `campania_regla_historial` (026)
Cambios hechos desde el panel al mapeo de campañas de Meta: quién, cuándo, qué y el estado de las reglas antes y después. Sin datos personales.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cambiado_en` | timestamp with time zone | no nulo · por defecto clock_timestamp() |
| `cambiado_por` | text |  |
| `campana` | text |  |
| `adset` | text |  |
| `accion` | text | no nulo |
| `destino` | text |  |
| `antes` | jsonb |  |
| `despues` | jsonb |  |

### `carga_miembros` (019)
Cada carga de la lista de miembros de un grupo de WhatsApp (botón "Cargar miembros"). Solo se escribe con cargar_miembros_grupo().

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `comunidad_id` | uuid | no nulo |
| `archivo` | text |  |
| `cargada_en` | timestamp with time zone | no nulo · por defecto clock_timestamp() |
| `cargada_por` | text |  |
| `filas_leidas` | integer | no nulo · por defecto 0 |
| `numeros_validos` | integer | no nulo |
| `repetidos` | integer | no nulo · por defecto 0 |
| `invalidos` | integer | no nulo · por defecto 0 |
| `coincidencias_crm` | integer | no nulo · por defecto 0 |
| `nuevos` | integer |  |
| `salieron` | integer |  |
| `uso_como_mi` | boolean | no nulo · por defecto false |
| `duplicados` | integer | no nulo · por defecto 0 |
| `duplicados_accion` | text |  |
| `lista_completa` | boolean | no nulo · por defecto false |
| `fechas_actualizadas` | integer | no nulo · por defecto 0 |
| `sin_fecha` | integer | no nulo · por defecto 0 |

### `clic_me_sumo` (013)
Avisos "la persona tocó el botón Me sumo" que manda ManyChat desde la salida propia del botón. No son contactos: no entran a evento_crudo ni a la atribución.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `comunidad_id` | uuid | no nulo |
| `telefono_id` | text | no nulo |
| `recibido_en` | timestamp with time zone | no nulo · por defecto now() |

### `cliente` (004)
Un cliente de Taquion = una cuenta de ManyChat = un universo aislado de comunidades, personas y métricas. Es la base del selector de cliente del panel.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `nombre` | text | no nulo |
| `slug` | text | no nulo |
| `manychat_account_id` | text |  |
| `webhook_secret_hash` | text |  |
| `activo` | boolean | no nulo · por defecto true |
| `created_at` | timestamp with time zone | no nulo · por defecto now() |
| `updated_at` | timestamp with time zone | no nulo · por defecto now() |
| `meta_cuenta_id` | text | ID de la cuenta publicitaria de Meta (Windsor, conector facebook) de la que sale la inversión del cliente. |

### `cliente_embudo` (080)
Pasos del embudo de cada cliente, en orden, con la fuente de cada número. Cada cliente tiene su propia lógica.

| Columna | Tipo | Notas |
|---|---|---|
| `cliente_id` | uuid | PK · no nulo |
| `orden` | integer | PK · no nulo |
| `etiqueta` | text | no nulo |
| `fuente` | text | no nulo |
| `nota` | text |  |

### `comunidad` (001)
Entidad mínima — solo lo que pide el documento de Jaz. Sin etapa/temporada/arquetipos (eso es de V1, no de este documento).

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `nombre` | text | no nulo |
| `adset_name` | text |  |
| `miembros_iniciales` | integer | no nulo · por defecto 0 · Snapshot manual (Mi del documento) — no hay fuente automática descripta para este dato. |
| `miembros_finales` | integer | no nulo · por defecto 0 · Snapshot manual (Mf del documento, "stock actual de miembros reales") — se recarga a mano cuando alguien vuelve a contar el grupo de WhatsApp. |
| `created_at` | timestamp with time zone | no nulo · por defecto now() |
| `updated_at` | timestamp with time zone | no nulo · por defecto now() |
| `cliente_id` | uuid | no nulo |
| `oculta` | boolean | no nulo · por defecto false · true = no se muestra ni se cuenta en el CRM (por ejemplo, el canal oficial "(general)", que no es una comunidad). Los datos no se borran. |

### `comunidad_meta_origen` (010)
Qué campaña / conjunto de anuncios de Meta pertenece a cada comunidad. adset_nombre NULL = toda la campaña. Lo lee scripts/windsor-importar.mjs.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `comunidad_id` | uuid |  |
| `campana_nombre` | text | no nulo |
| `adset_nombre` | text |  |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |
| `cuenta` | boolean | no nulo · por defecto true · true = el gasto de esta regla cuenta para las métricas; false = se registra en Consultas pero no se suma (por ejemplo, campañas de interacción). |
| `motivo_exclusion` | text | Por qué una regla no cuenta (solo si cuenta = false). |
| `canal` | text | manychat = el anuncio lleva a un flow de ManyChat (suma a comunidades, costo por mensaje, por miembro y cobertura). sin_manychat = no hay flow detrás: va a un bloque aparte, siempre global del cliente. NULL = sin clasificar (se comporta como antes). |

### `config_carga_miembros` (019)
Hash de la clave de carga (sha256). El valor real de la clave no se guarda en ningún archivo del repositorio.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | boolean | PK · no nulo · por defecto true |
| `clave_hash` | text | no nulo |
| `cambiada_en` | timestamp with time zone | no nulo · por defecto now() |

### `config_conteo_automatico` (088)
Hash (sha256) de la clave del programa de conteo. El valor real no se guarda en el repositorio.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | boolean | PK · no nulo · por defecto true |
| `clave_hash` | text | no nulo |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto clock_timestamp() |
| `carga_habilitada` | boolean | no nulo · por defecto false |

### `config_n8n` (023)
Hash (sha256) del secreto que n8n manda en el encabezado x-crm-secret. El valor real no se guarda en ningún archivo del repositorio.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | boolean | PK · no nulo · por defecto true |
| `clave_hash` | text | no nulo |
| `cambiada_en` | timestamp with time zone | no nulo · por defecto now() |

### `conteo_automatico_registro` (088)
Cada conteo automático recibido: solo cantidades por comunidad, sin teléfonos.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | bigint | PK · no nulo |
| `recibido_en` | timestamp with time zone | no nulo · por defecto clock_timestamp() |
| `cliente_id` | uuid |  |
| `detalle` | jsonb | no nulo |
| `modo` | text | no nulo · por defecto 'comparacion'::text |

### `destacadas_config` (073)
Configuración de Destacadas por cliente: página donde se publica, barrios posibles y canal de YouTube. Solo se lee con destacadas_de_cliente().

| Columna | Tipo | Notas |
|---|---|---|
| `cliente_id` | uuid | PK · no nulo |
| `landing` | text | no nulo |
| `barrios` | text[] | no nulo · por defecto '{}'::text[] |
| `youtube_canal` | text |  |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto now() |

### `email_tema` (086)
Diseño de cada cliente para armar emails en Activación (Email): colores, tipografía, logo y ancho (JSON). Solo Marketing.

| Columna | Tipo | Notas |
|---|---|---|
| `cliente_id` | uuid | PK · no nulo |
| `tema` | jsonb | no nulo |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto now() |

### `encuentro_asistencia` (062)
Asistencia a encuentros marcada a mano: una fila por (página, encuentro, persona) con asistió sí/no, quién lo marcó y cuándo. Persona = clave de Contactos (últimos 10 dígitos del teléfono). Dato personal: solo se lee y escribe con las funciones de Marketing.

| Columna | Tipo | Notas |
|---|---|---|
| `landing` | text | PK · no nulo |
| `encuentro_id` | text | PK · no nulo |
| `persona_clave` | text | PK · no nulo |
| `asistio` | boolean | no nulo |
| `marcado_por` | text | no nulo · por defecto 'sin usuario'::text |
| `marcado_en` | timestamp with time zone | no nulo · por defecto now() |

### `encuentro_meta` (076)
Plazo de la meta de cada encuentro, en días (en cuánto se espera llenar el cupo): una fila por (página, encuentro), con quién y cuándo lo eligió. Solo se escribe con fijar_meta_encuentro().

| Columna | Tipo | Notas |
|---|---|---|
| `landing` | text | PK · no nulo |
| `encuentro_id` | text | PK · no nulo |
| `dias` | integer | no nulo |
| `elegida_por` | text | no nulo · por defecto 'sin usuario'::text |
| `elegida_en` | timestamp with time zone | no nulo · por defecto now() |

### `envio_planilla` (023)
Resultado de enviar cada evento_crudo a la planilla de Google (n8n). Una fila por evento; si n8n reintenta, se actualiza.

| Columna | Tipo | Notas |
|---|---|---|
| `evento_id` | uuid | PK · no nulo |
| `cliente_id` | uuid | no nulo |
| `estado` | text | no nulo |
| `motivo` | text |  |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto clock_timestamp() |

### `evento_crudo` (001)
Nivel Crudo del documento de Jaz (Sección 2): "registro cronológico de todos los eventos/clics, incluye duplicados y reintentos". Nunca se edita ni se borra una fila.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `comunidad_id` | uuid | no nulo |
| `telefono_id` | text | no nulo · Identificador de la persona: teléfono (solo dígitos, WhatsApp) o ig:<id numérico> (Instagram). |
| `tipo` | text | no nulo · por defecto 'webhook_manychat'::text |
| `payload` | jsonb | no nulo · por defecto '{}'::jsonb |
| `recibido_en` | timestamp with time zone | no nulo · por defecto now() |
| `cliente_id` | uuid | no nulo |
| `anuncio_codigo` | text | Código de anuncio reconocido en el primer mensaje de la persona (catálogo anuncio_codigo). null = no venía código. |

### `grupo_wsp` (090)
Qué comunidad del CRM es cada grupo de WhatsApp. Lo completa el conteo automático; se puede corregir a mano.

| Columna | Tipo | Notas |
|---|---|---|
| `grupo_id` | text | PK · no nulo |
| `nombre` | text | no nulo |
| `comunidad_wsp` | text | no nulo |
| `comunidad_id` | uuid | no nulo |
| `primera_vez` | timestamp with time zone | no nulo · por defecto clock_timestamp() |
| `ultima_vez` | timestamp with time zone | no nulo · por defecto clock_timestamp() |

### `ingreso_sin_clasificar` (035)
Avisos "la persona le escribió al número y no eligió comunidad" que manda la respuesta por defecto de ManyChat. No son contactos: no entran a evento_crudo ni a la atribución.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `telefono_id` | text | no nulo |
| `mensaje` | text |  |
| `payload` | jsonb |  |
| `recibido_en` | timestamp with time zone | no nulo · por defecto now() |
| `anuncio_codigo` | text | Código de anuncio reconocido en el mensaje de la persona (catálogo anuncio_codigo). null = no venía código. |

### `landing_cliente` (080)
Nombre interno de cada landing o home (landings.events.client) y el cliente del CRM al que pertenece.

| Columna | Tipo | Notas |
|---|---|---|
| `landing` | text | PK · no nulo |
| `cliente_id` | uuid | no nulo |

### `menu_predeterminado` (072)
Menú predeterminado del equipo (una sola fila). Solo se lee y escribe con las funciones de abajo.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | boolean | PK · no nulo · por defecto true |
| `config` | jsonb | no nulo |
| `actualizado_por` | text | no nulo · por defecto 'sin usuario'::text |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto now() |

### `meta_ads_anuncio_metrica` (040)
Métricas de Meta (Windsor) por día y anuncio. El detalle por anuncio de meta_ads_metrica; la suma de los anuncios de una comunidad y un día tiene que dar lo mismo (meta_anuncios_cuadre).

| Columna | Tipo | Notas |
|---|---|---|
| `cliente_id` | uuid | PK · no nulo |
| `comunidad_id` | uuid |  |
| `fecha` | date | PK · no nulo |
| `ad_id` | text | PK · no nulo |
| `ad_nombre` | text | no nulo · por defecto ''::text |
| `campana_nombre` | text | no nulo · por defecto ''::text |
| `adset_nombre` | text | no nulo · por defecto ''::text |
| `inversion` | numeric(14,2) | no nulo · por defecto 0 |
| `impresiones` | integer | no nulo · por defecto 0 |
| `clics` | integer | no nulo · por defecto 0 |
| `clics_enlace` | integer |  |
| `conversaciones_meta` | integer | no nulo · por defecto 0 |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto now() |
| `alcance` | integer | Personas alcanzadas ese día. No es aditivo entre días (repite personas): sumado es un tope superior. NULL = no llegó. |
| `reproducciones_3s` | integer | Reproducciones de video de 3 segundos. Hook rate = reproducciones_3s / impresiones. NULL = no llegó. |
| `thruplays` | integer | ThruPlays (15 s o el video completo). Hold rate = thruplays / reproducciones_3s. NULL = no llegó. |
| `visitas_perfil` | integer | Visitas al perfil de Instagram atribuidas al anuncio. NULL = no llegó. |
| `seguidores_ig` | integer | Seguidores nuevos de Instagram atribuidos al anuncio (Meta lo informa desde 2025-07-07). NULL = no llegó. |

### `meta_ads_metrica` (001)
Poblada por la función windsor-sync (Sección 4.A del documento) — spend/impresiones/conversaciones de Meta Ads por adset, mapeado a comunidad.adset_name. Sin WINDSOR_API_KEY configurada, esta tabla se mantiene vacía a propósito.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `comunidad_id` | uuid | no nulo |
| `fecha` | date | no nulo |
| `inversion` | numeric(12,2) | no nulo · por defecto 0 |
| `conversaciones_meta` | integer | no nulo · por defecto 0 |
| `impresiones` | integer | no nulo · por defecto 0 |
| `ctr_anuncio` | numeric(6,4) | Sin uso: el CTR se calcula al consultar (clics / impresiones × 100) en comunidad_performance_rango. |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |
| `cliente_id` | uuid | no nulo |
| `clics` | integer | no nulo · por defecto 0 · Clics del anuncio (Windsor.ai, campo clicks). CTR de anuncio = clics / impresiones. |
| `leads_meta` | integer | no nulo · por defecto 0 · Clientes potenciales de Meta (Windsor: actions_onsite_conversion_lead_grouped). No es lo mismo que conversaciones_meta. |
| `clics_enlace` | integer | Clics en el enlace del anuncio (actions_link_click de Windsor). NULL = el día todavía no trae este dato; 0 es un dato real. |

### `meta_ads_metrica_global` (034)
Gasto y resultados de Meta por cliente y día de las campañas globales (el prospecto elige su comunidad en el flow). No se reparte entre comunidades.

| Columna | Tipo | Notas |
|---|---|---|
| `cliente_id` | uuid | PK · no nulo |
| `fecha` | date | PK · no nulo |
| `inversion` | numeric(14,2) | no nulo · por defecto 0 |
| `conversaciones_meta` | integer | no nulo · por defecto 0 |
| `impresiones` | integer | no nulo · por defecto 0 |
| `clics` | integer | no nulo · por defecto 0 |
| `leads_meta` | integer | no nulo · por defecto 0 |
| `clics_enlace` | integer |  |

### `miembro_comunidad` (020)
Miembros de cada grupo (solo teléfono y fecha). Dato personal: solo se lee con ver_miembros_grupo() y la clave de carga.

| Columna | Tipo | Notas |
|---|---|---|
| `comunidad_id` | uuid | PK · no nulo |
| `cliente_id` | uuid | no nulo |
| `telefono_id` | text | PK · no nulo |
| `fecha` | date | no nulo |
| `salio_en` | date |  |
| `carga_id` | uuid |  |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto clock_timestamp() |

### `miembro_grupo` (019)
Números de teléfono (solo dígitos, con código de país) de cada carga: la foto del grupo en esa fecha. Dato personal: solo se lee con ver_miembros_grupo() y la clave de carga.

| Columna | Tipo | Notas |
|---|---|---|
| `carga_id` | uuid | PK · no nulo |
| `cliente_id` | uuid | no nulo |
| `comunidad_id` | uuid | no nulo |
| `telefono_id` | text | PK · no nulo |

### `miembro_movimiento` (093)
Cada entrada y salida de una persona en una comunidad. La escribe un disparador sobre miembro_comunidad. Sin acceso desde el panel.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | bigint | PK · no nulo |
| `comunidad_id` | uuid | no nulo |
| `cliente_id` | uuid | no nulo |
| `telefono_id` | text | no nulo |
| `tipo` | text | no nulo |
| `fecha` | date | no nulo |
| `registrado_en` | timestamp with time zone | no nulo · por defecto clock_timestamp() |

### `segmento_guardado` (067)
Segmentos de Contactos guardados con nombre (combinación de filtros), por cliente. Solo se lee y escribe con las funciones de Marketing.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `nombre` | text | no nulo |
| `filtros` | jsonb | no nulo · por defecto '{}'::jsonb |
| `creado_por` | text | no nulo · por defecto 'sin usuario'::text |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |

### `sponsor` (071)
Sponsors por barrio (comunidad): marca, precio mensual y moneda, vigencia y qué incluye. Solo se lee y escribe con las funciones de Marketing.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `comunidad_id` | uuid | no nulo |
| `marca` | text | no nulo |
| `precio_mensual` | numeric(14,2) | no nulo |
| `moneda` | text | no nulo |
| `desde` | date | no nulo |
| `hasta` | date |  |
| `incluye` | text[] | no nulo · por defecto '{}'::text[] |
| `notas` | text | no nulo · por defecto ''::text |
| `creado_por` | text | no nulo · por defecto 'sin usuario'::text |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |

### `trigger_entregado` (011)
Avisos "se entregó el primer mensaje del flow" que manda ManyChat al empezar. No son contactos: no entran a evento_crudo ni a la atribución.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `comunidad_id` | uuid | no nulo |
| `telefono_id` | text | no nulo |
| `recibido_en` | timestamp with time zone | no nulo · por defecto now() |

### `usuario_crm` (030)
Quién entra al CRM y con qué rol. marketing: ve y edita todo. general: conteos sin plata ni datos personales, solo lectura. admin: además gestiona usuarios. fijo: no se cambia desde el panel (solo por SQL).

| Columna | Tipo | Notas |
|---|---|---|
| `email` | text | PK · no nulo |
| `rol` | text | no nulo |
| `admin` | boolean | no nulo · por defecto false |
| `fijo` | boolean | no nulo · por defecto false |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |
| `creado_por` | text | no nulo · por defecto 'sistema'::text |
| `actualizado_en` | timestamp with time zone | no nulo · por defecto now() |
| `actualizado_por` | text | no nulo · por defecto 'sistema'::text |

### `usuario_crm_auditoria` (030)
Altas, cambios y bajas de usuarios del CRM. Nada se borra.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | bigint | PK · no nulo |
| `en` | timestamp with time zone | no nulo · por defecto now() |
| `por` | text | no nulo |
| `accion` | text | no nulo |
| `email` | text | no nulo |
| `rol` | text |  |
| `admin` | boolean |  |

### `usuario_curado` (001)
Mitad "enriquecimiento" del Nivel Curado, una fila por (cliente, teléfono). La misma persona en dos clientes son dos filas. La atribución de comunidad vive en la vista evento_deduplicado, nunca acá.

| Columna | Tipo | Notas |
|---|---|---|
| `telefono_id` | text | PK · no nulo · Identificador de la persona: teléfono (solo dígitos, WhatsApp) o ig:<id numérico> (Instagram). |
| `nombre` | text | Null = todavía no sincronizado con ManyChat. El panel lo muestra como "Usuario WA" (Sección 3, TAB 3, nota de enriquecimiento) hasta que nominacion-sync lo complete. |
| `email` | text |  |
| `etiquetas` | text[] | no nulo · por defecto '{}'::text[] |
| `estado` | text | no nulo · por defecto 'clic_en_grupo'::text · Estadio actual de la persona dentro de ese cliente. Valor inicial y único confirmado: clic_en_grupo (documento de Jaz). Los estadios siguientes están por definir; cada cambio queda en usuario_estado_historial. |
| `created_at` | timestamp with time zone | no nulo · por defecto now() |
| `updated_at` | timestamp with time zone | no nulo · por defecto now() |
| `cliente_id` | uuid | PK · no nulo |
| `barrio_vive` | text | Barrio donde VIVE la persona (lista de barrios de CABA o "Otro"), tal como lo declaró en un formulario. No es la comunidad atribuida (barrio de la campaña). Null = no lo sabemos. |
| `intereses` | text[] | no nulo · por defecto '{}'::text[] · Intereses que la persona declaró en un formulario (campo estándar «Intereses»). Lista vacía = no los declaró. Las altas de las landings los suman, no los pisan. |

### `usuario_estado_historial` (004)
Log de transiciones de estadio por persona y cliente. Solo se inserta desde el trigger de usuario_curado.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `telefono_id` | text | no nulo |
| `estado_anterior` | text |  |
| `estado_nuevo` | text | no nulo |
| `origen` | text | no nulo · por defecto 'sistema'::text |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |

### `webhook_intento` (007)
Intentos rechazados del webhook de ManyChat, por cliente. Se muestran en Data_Cruda con el filtro Rechazados. No guarda el secreto ni el body.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `cliente_id` | uuid | no nulo |
| `estado` | integer | no nulo |
| `motivo` | text | no nulo |
| `comunidad_recibida` | text |  |
| `telefono_id` | text |  |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |
| `payload` | jsonb | Contenido completo del POST rechazado (JSON de ManyChat). Si no era JSON o superaba 64 KB: {_no_es_json\|_truncado, ...}. Incluye _ig_id_exacto si había ig_id. |

### `webhook_intento_sin_cliente` (009)
Rechazos del webhook sin cliente identificable (headers ausentes o x-cliente inexistente), con el contenido completo. No la lee el panel.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `slug_recibido` | text |  |
| `estado` | integer | no nulo |
| `motivo` | text | no nulo |
| `payload` | jsonb |  |
| `creado_en` | timestamp with time zone | no nulo · por defecto now() |

### `windsor_entrega_log` (018)
Una fila por cada INSERT o DELETE que Windsor hace sobre su tabla cruda: cuántas filas y de qué fechas. Lo escribe un trigger.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `ocurrio_en` | timestamp with time zone | no nulo · por defecto now() |
| `tabla` | text | no nulo |
| `operacion` | text | no nulo |
| `filas` | integer | no nulo |
| `fecha_desde` | date |  |
| `fecha_hasta` | date |  |

### `windsor_sync_log` (015)
Una fila por corrida de sincronizar_meta_desde_windsor: cuántas filas llegaron de Windsor, cuántas se asignaron a una comunidad y cuánto gasto quedó sin comunidad.

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | PK · no nulo · por defecto gen_random_uuid() |
| `corrida_en` | timestamp with time zone | no nulo · por defecto now() |
| `tabla` | text | no nulo |
| `filas_origen` | integer |  |
| `filas_asignadas` | integer |  |
| `registros_escritos` | integer |  |
| `filas_sin_comunidad` | integer |  |
| `gasto_sin_comunidad` | numeric(14,2) |  |
| `error` | text |  |
| `filas_excluidas` | integer | no nulo · por defecto 0 |
| `gasto_excluido` | numeric(14,2) | no nulo · por defecto 0 |
| `registros_borrados` | integer | no nulo · por defecto 0 |

## Vistas

- **`base_limpia`** (002) — sin descripción
- **`comunidad_performance`** (002) — sin descripción
- **`evento_deduplicado`** (001) — Primer evento por (cliente, teléfono). La comunidad de esa fila gana el 100% de la atribución de esa persona dentro de ese cliente; otro cliente no la afecta.
- **`kpis_macro`** (002) — Roll-up por cliente sobre comunidad_performance — una fila por cliente. El panel filtra por el cliente elegido en el selector.

## Funciones

| Función | Desde | Qué hace |
|---|---|---|
| `_anotar_movimiento()` 🔒 | 093 | — |
| `_canal_regla(p_cliente uuid, p_campana text, p_adset text)` | 082 | — |
| `_carga_el_programa(p_comunidad uuid)` 🔒 | 091 | — |
| `_clasificar_carga(p_comunidad uuid, p_filas jsonb)` 🔒 | 020 | — |
| `_email_sesion()` 🔒 | 030 | — |
| `_eventos_sin_robots(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 092 | — |
| `_exigir_admin_crm()` 🔒 | 030 | — |
| `_exigir_marketing()` 🔒 | 030 | — |
| `_nombre_limpio(t text)` | 090 | — |
| `_palabras(t text)` | 090 | — |
| `_sincronizar_conteo(p_conteo jsonb, p_hoy date, p_cargar boolean)` 🔒 | 090 | — |
| `_verificar_clave_carga(p_clave text)` 🔒 | 019 | — |
| `_windsor_aplicar(p_etiqueta text)` | 027 | — |
| `_windsor_asegurar_registro(p_tabla text)` 🔒 | 018 | — |
| `_windsor_normalizar(p_tabla text)` | 015 | — |
| `_windsor_normalizar_json(p_filas jsonb)` | 027 | — |
| `_windsor_registrar_entrega()` 🔒 | 018 | — |
| `acciones_pendientes(p_cliente uuid)` 🔒 | 045 | Centro de acciones: lo que el CRM necesita que completes para sus propias métricas, con el mensaje ya escrito y a dónde lleva. Una fila por acción, por prioridad. Solo Marketing. |
| `acciones_personas(p_cliente uuid, p_hoy date)` 🔒 | 065 | Acciones del centro de acciones que salen de las etapas de las personas (en riesgo, posibles embajadores, nuevos sin grupo). Mismas columnas que acciones_pendientes. Solo Marketing. Solo lee. |
| `acciones_sistema(p_cliente uuid)` 🔒 | 091 | Alertas de funcionamiento y configuración (conteo, grupos, ManyChat, Meta, landing). Mismas columnas que acciones_pendientes. Solo Marketing. Solo lee. |
| `activacion_destinatarios(p_cliente uuid)` 🔒 | 074 | Personas con email que aceptaron recibirlo (formularios de newsletter o suscripción de las páginas del cliente): email, nombre, barrio, página y primera aceptación. Solo Marketing. Solo lee. |
| `activacion_envio_estado(p_cliente uuid)` 🔒 | 087 | Activación (Email): si el envío real está habilitado para el cliente y quién lo habilitó. Solo Marketing. |
| `activacion_envio_habilitar(p_cliente uuid, p_habilitar boolean)` 🔒 | 087 | Activación (Email): enciende o apaga el envío real de un cliente y lo deja registrado. Solo Marketing. |
| `activacion_envio_historial(p_cliente uuid, p_limite integer)` 🔒 | 087 | Activación (Email): últimos movimientos del envío real de un cliente. Solo Marketing. |
| `aprobar_destacadas(p_cliente uuid, p_semana date, p_items jsonb)` 🔒 | 073 | Valida y publica las destacadas de una semana (1 a 3): agrega una versión de contenido de la página con «__destacadas» y conserva el resto. Solo Marketing. |
| `asegurar_usuario_curado()` | 001 | — |
| `asistencia_encuentros()` 🔒 | 062 | Todas las marcas de asistencia a encuentros (página, encuentro, persona, asistió, quién y cuándo). Solo Marketing. Solo lee. |
| `bajas_reales_comunidad(p_comunidad uuid, p_desde date, p_hasta date)` 🔒 | 021 | Cantidad de salidas registradas al cargar la lista completa del grupo. NULL hasta la segunda carga de lista completa. Solo devuelve un número. |
| `borrar_respuesta_formulario(p_id uuid)` 🔒 | 055 | Borra UNA respuesta de formulario (landings.form_submissions) por su id. Irreversible. Solo Marketing. Devuelve cuántas filas borró (0 o 1). |
| `borrar_segmento(p_cliente uuid, p_id uuid)` 🔒 | 067 | Borra un segmento guardado de ese cliente. Devuelve si había algo para borrar. Solo Marketing. |
| `borrar_sponsor(p_cliente uuid, p_id uuid)` 🔒 | 071 | Borra un sponsor de ese cliente. Devuelve si había algo para borrar. Solo Marketing. |
| `campanas_sin_manychat(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 082 | Campañas "sin ManyChat" de un cliente en un período (bloque aparte de Control_Comunidades): inversión, clics en el enlace e impresiones. La inversión solo para Marketing. |
| `campanas_windsor(p_dias integer, p_tabla text)` 🔒 | 026 | Campañas y conjuntos de anuncios que llegan de Windsor (últimos N días) con su gasto, estado (cuenta / no cuenta / sin asignar) y canal (manychat / sin_manychat / sin clasificar). Una campaña sin regla NO suma. Solo Marketing. |
| `cargar_miembros_grupo(p_clave text, p_comunidad uuid, p_archivo text, p_filas jsonb, p_cargada_por text, p_filas_leidas integer, p_repetidos integer, p_invalidos integer, p_sin_fecha integer, p_lista_completa boolean, p_duplicados text, p_confirmo_salidas boolean, p_usar_como_mi boolean)` 🔒 | 019 | — |
| `comunidad_performance_rango(p_cliente uuid, p_desde date, p_hasta date, p_canal text)` 🔒 | 006 | — |
| `consultas_windsor(p_limite integer)` 🔒 | 018 | Línea de tiempo de todo lo que pasa entre Windsor y el CRM (entregas, conversiones, corridas programadas, importaciones por CSV). Sin datos personales. |
| `contactos_repetidos(p_cliente uuid, p_desde date, p_hasta date, p_comunidad uuid, p_limite integer)` | 032 | Contactos con más de un registro (evento aceptado) en un rango de fechas y comunidad opcional: resumen y detalle. Solo Marketing. Alimenta el bloque "Contactos repetidos" de Data_Cruda. |
| `contactos_unificados(p_cliente uuid, p_desde date, p_hasta date, p_limite integer)` 🔒 | 059 | Una fila por persona (clave = últimos 10 dígitos del teléfono, o ig:<id>) con todos los orígenes por los que pasó, el primero, primera/última actividad, comunidad atribuida y grupos en los que sigue. Nombre/email/barrio de usuario_curado. Solo Marketing. Solo lee: no cambia atribución ni métricas. |
| `crr_por_carga(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 043 | CRR = (miembros al final − nuevos) ÷ miembros al inicio × 100, entre dos cargas de lista completa de cada comunidad. Churn = 100 − CRR. Solo conteos. |
| `crr_por_carga_con_inversion(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 046 | CRR por intervalo entre cargas de lista completa (db/043) más la inversión de Meta del intervalo, para el costo por miembro neto. La inversión (plata) solo la ve Marketing; para el resto es null. |
| `cruces_grupos(p_cliente uuid)` 🔒 | 068 | Cruces entre los grupos de un cliente, solo cantidades: integrantes actuales de cada grupo, personas que están en cada par de grupos, personas distintas y personas en 2 o más grupos. Solo Marketing. Solo lee. |
| `datos_comunidad_planilla(p_comunidad uuid)` 🔒 | 030 | Para n8n: nombre de la comunidad y del cliente de un evento. Exige el encabezado x-crm-secret (o webhook-crm-secret), igual que registrar_envio_planilla. |
| `desglose_campanas(p_cliente uuid, p_desde date, p_hasta date, p_comunidad uuid)` | 029 | Desglose por medio, campaña y conjunto de las campañas que cuentan CON ManyChat (o sin clasificar). Las "sin ManyChat" van en campanas_sin_manychat. Solo Marketing. |
| `destacadas_de_cliente(p_cliente uuid)` 🔒 | 073 | Configuración de Destacadas de un cliente (página, barrios, canal de YouTube) y las destacadas vigentes. Solo Marketing. Solo lee. |
| `embudo_cliente(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 080 | Embudo del cliente: cada paso de cliente_embudo con su valor en el período y la fuente del dato (landing, ManyChat, Meta o cargas de miembros). null = la fuente no tiene dato. Solo Marketing. |
| `encuentros_publicados()` 🔒 | 056 | Encuentros publicados por página (clave __encuentros de la última versión de landings.content_versions). Solo lee. Solo Marketing. |
| `entradas_flow_cliente(p_cliente uuid, p_desde date, p_hasta date, p_canal text)` 🔒 | 035 | Entradas al flow de un cliente en un período: clasificadas, sin clasificar (consultas generales sin registrar), total y tasa; más consultas generales (personas que escribieron sin elegir comunidad) y cuántas de ellas ya quedaron registradas en una comunidad. |
| `entradas_por_anuncio(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 039 | Personas distintas por código de anuncio (entradas a flows de comunidad y sin clasificar) en un período. Solo conteos. |
| `envios_rechazados_formularios(p_cliente uuid, p_desde date, p_hasta date, p_limite integer)` 🔒 | 053 | Envíos de formularios de la landing de un cliente que NO se guardaron (descartados por parecer un robot, o rechazados por una validación), de landings.events donde client = cliente.slug. Solo Marketing. Alimenta la sección Envíos rechazados de Respuestas_Formularios. |
| `es_admin_crm()` 🔒 | 030 | — |
| `es_marketing()` 🔒 | 030 | — |
| `es_usuario_crm()` 🔒 | 030 | — |
| `eventos_landing_cliente(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 080 | Conteo de eventos de las landings de un cliente (landings.events, emparejado con landing_cliente): eventos y visitantes distintos por landing, evento y destino. Solo Marketing. |
| `ficha_persona(p_cliente uuid, p_clave text)` 🔒 | 060 | Ficha de una persona (clave de Contactos): sus datos, la línea de tiempo de todos sus registros de cualquier fuente y su estado con el historial de cambios. Más la asistencia a encuentros. Sin consentimientos todavía. Solo Marketing. Solo lee. |
| `fijar_meta_encuentro(p_landing text, p_encuentro text, p_dias integer)` 🔒 | 076 | Elige el plazo (7, 14, 21, 30, 45, 60 o 90 días) en que se espera llenar el cupo de un encuentro publicado; con null borra la elección. Guarda quién y cuándo. Solo Marketing. |
| `frescura_miembros(p_cliente uuid)` 🔒 | 049 | Última carga de lista completa de cada comunidad visible y días transcurridos (null si nunca se cargó). Solo conteos y fechas. |
| `guardar_menu_predeterminado(p_config jsonb)` 🔒 | 072 | — |
| `guardar_regla_campana(p_campana text, p_adset text, p_accion text, p_comunidad uuid, p_motivo text, p_por text, p_cliente uuid, p_canal text)` 🔒 | 026 | — |
| `guardar_segmento(p_cliente uuid, p_nombre text, p_filtros jsonb)` 🔒 | 067 | Guarda (o reemplaza, si el nombre ya existe) un segmento de Contactos: nombre y filtros validados. Hasta 30 por cliente. Solo Marketing. |
| `guardar_sponsor(p_cliente uuid, p_id uuid, p_marca text, p_comunidad uuid, p_precio numeric, p_moneda text, p_desde date, p_hasta date, p_incluye text[], p_notas text)` 🔒 | 071 | Crea (id nulo) o edita un sponsor de un barrio. Valida marca, barrio, precio, moneda USD/ARS, fechas y qué incluye; un barrio no puede tener dos sponsors con fechas que se pisan. Solo Marketing. |
| `guardar_usuario_crm(p_email text, p_rol text, p_admin boolean)` 🔒 | 030 | — |
| `intereses_personas(p_cliente uuid)` 🔒 | 070 | Una fila por persona con los intereses que declaró (misma clave que Contactos). Solo Marketing. Solo lee. |
| `lista_en_texto(p_items text[])` | 045 | — |
| `mapa_grupos(p_cliente uuid, p_hoy date)` 🔒 | 069 | Para el mapa de CABA: por cada grupo del cliente, integrantes actuales, cuántos están también en otro grupo y su reparto por etapa. Solo cantidades. Solo Marketing. Solo lee. |
| `marcar_asistencia(p_landing text, p_encuentro text, p_clave text, p_asistio boolean)` 🔒 | 062 | Marca si una persona (clave de Contactos) asistió a un encuentro publicado: true/false, o null para borrar la marca. Guarda quién y cuándo. Solo Marketing. |
| `menu_predeterminado()` 🔒 | 072 | — |
| `meta_anuncios_aplicar(p_filas jsonb, p_desde date, p_hasta date)` 🔒 | 040 | Guarda en meta_ads_anuncio_metrica las filas por anuncio que la función meta-anuncios trajo de Windsor (gasto, clics, conversaciones, alcance, video y perfil de Instagram), con las reglas de comunidad_meta_origen. Reemplaza los días del rango. Solo service_role. |
| `meta_anuncios_cuadre(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 040 | Suma de los anuncios contra meta_ads_metrica por comunidad (gasto, conversaciones y clics en el enlace). Debe coincidir salvo redondeo. Solo Marketing. |
| `meta_anuncios_programado()` 🔒 | 081 | Pide a la función meta-anuncios (por pg_net) los últimos 3 días de Meta por anuncio. La llama pg_cron una vez por hora, de 08 a 22 h de Argentina. Usa los secretos del Vault crm_service_role_key y crm_project_url. No es llamable desde el panel. |
| `meta_en_vivo_aplicar(p_filas jsonb, p_desde date, p_hasta date)` 🔒 | 027 | Aplica a meta_ads_metrica las filas que la función del servidor trajo de Windsor para un rango (hasta 31 días), con las reglas de comunidad_meta_origen. Solo service_role. |
| `meta_en_vivo_programado()` 🔒 | 075 | Pide a la función meta-en-vivo (por pg_net) los últimos 3 días de Meta. La llama pg_cron cada 4 horas. Usa dos secretos del Vault (crm_service_role_key y crm_project_url). No es llamable desde el panel. |
| `meta_repaso_programado(p_funcion text)` 🔒 | 084 | Repaso nocturno: pide a meta-en-vivo o a meta-anuncios (por pg_net) los últimos 14 días de Meta. Lo llama pg_cron a las 03:30 y 03:50 de Argentina. Usa los secretos del Vault crm_service_role_key y crm_project_url. No es llamable desde el panel. |
| `meta_sin_comunidad(p_tabla text)` | 015 | Conjuntos de anuncios de una campaña mapeada que no tienen comunidad: su gasto no se asigna hasta que se agreguen a comunidad_meta_origen. |
| `metas_encuentros()` 🔒 | 076 | Plazo de la meta de cada encuentro con su fecha de inicio (primera publicación del encuentro; si no se sabe, el día en que se eligió). Solo Marketing. Solo lee. |
| `metricas_globales_cliente(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 034 | Gasto y resultados de las campañas globales CON ManyChat de un cliente en un período (las "sin ManyChat" van aparte, ver campanas_sin_manychat). Solo conteos para el rol General; la inversión solo para Marketing. |
| `mi_acceso()` 🔒 | 030 | Rol y permiso de administrador del usuario de la sesión. Vacío si no tiene acceso o la sesión venció (24 h). |
| `miembros_nuevos_por_semana(p_cliente uuid, p_semanas integer)` 🔒 | 057 | Miembros nuevos por comunidad y por semana (lunes a domingo, hora de Buenos Aires), desde la fecha de ingreso de miembro_comunidad. Solo conteos, sin teléfonos. |
| `normalizar_nombre(t text)` | 010 | Normaliza un nombre de Meta para compararlo: recorta, quita tildes, colapsa espacios, minúsculas. Igual a normalizarNombre() de scripts/lib/windsor-mapeo.mjs. |
| `numero_anuncio(p_nombre text)` | 042 | — |
| `personas_etapa(p_cliente uuid, p_hoy date, p_clave text)` 🔒 | 064 | Etapa (salio, embajador, en_riesgo, participa, nuevo, en_grupo, contacto) y puntaje de participación de cada persona, calculados al leer sobre Contactos, el registro unificado y la asistencia a encuentros. Solo Marketing. Solo lee. |
| `posponer_accion(p_cliente uuid, p_codigo text, p_dias integer, p_motivo text)` 🔒 | 045 | Pone una acción del centro de acciones en silencio de 1 a 30 días, con un motivo. Solo Marketing. |
| `prefijo_zona(p_nombre text)` | 042 | — |
| `quitar_usuario_crm(p_email text)` 🔒 | 030 | — |
| `recalcular_meta_windsor(p_por text)` 🔒 | 026 | Corre la sincronización de Meta con Windsor ya mismo, con las reglas vigentes. Deja constancia en el historial. Máximo una vez cada 10 segundos. |
| `registrar_anuncios_en_catalogo(p_cliente uuid)` | 042 | Registra en anuncio_codigo cada anuncio de meta_ads_anuncio_metrica que todavía no tiene código (ZONA-NN) y actualiza los nombres. Idempotente. La corre meta_anuncios_aplicar. |
| `registrar_cambio_estado()` 🔒 | 004 | — |
| `registrar_envio_planilla(p_evento_id uuid, p_estado text, p_motivo text)` 🔒 | 023 | Registra si n8n pudo escribir un evento en la planilla. Exige el encabezado x-crm-secret (hash en config_n8n). Solo guarda estado y motivo. |
| `registro_unificado(p_cliente uuid, p_desde date, p_hasta date, p_origen text, p_limite integer)` 🔒 | 058 | Registro unificado de personas: una fila por hecho de cualquier fuente (bot de WhatsApp, Instagram, lista de miembros, formulario web, formulario de encuentro) con su ORIGEN y la clave de persona (últimos 10 dígitos del teléfono). Del más nuevo al más viejo, período en fechas de Argentina. Solo Marketing. Solo lee: no cambia la atribución ni ninguna métrica. |
| `rendimiento_por_anuncio(p_cliente uuid, p_desde date, p_hasta date, p_comunidad uuid)` 🔒 | 041 | Rendimiento por anuncio: Meta (gasto, clics en el enlace, conversaciones) y CRM por código (entradas, sin clasificar). Un código "visto" es el que ya llegó en alguna entrada; los demás muestran null. Solo Marketing. |
| `reporte_semanal(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 044 | Reporte semanal: pauta del período por comunidad (inversión, chats, entradas, cobertura, costo por entrada) y miembros del último intervalo cerrado entre cargas de lista completa (CRR, churn, CPMN, triaje, frescura), más el total del cliente. Solo Marketing. |
| `respuestas_formularios(p_cliente uuid, p_desde date, p_hasta date, p_limite integer)` 🔒 | 052 | Respuestas de los formularios de las landings de un cliente (landings.form_submissions donde landing = cliente.slug o la landing está asignada al cliente en landings.config con la clave crm_cliente:<landing>), de la más nueva a la más vieja, con el período en fechas de Argentina. Solo Marketing. |
| `respuestas_formularios_todas(p_desde date, p_hasta date, p_limite integer)` 🔒 | 055 | Respuestas de los formularios de TODAS las páginas (landings.form_submissions), de la más nueva a la más vieja, con el período en fechas de Argentina. Solo Marketing. Solo lee. |
| `resumen_crm(p_cliente uuid, p_desde date, p_hasta date)` 🔒 | 061 | Resumen del crecimiento de la base de personas (sobre Contactos): contactos, altas contra el período anterior, activos en 30 días, altas por primer origen y por semana, acumulado y calidad de datos (teléfono, email, barrio, nombre). Alta = primera actividad en cualquier fuente. Solo Marketing. Solo lee. |
| `resumen_intereses(p_cliente uuid)` 🔒 | 070 | Cuántas personas declararon cada interés (solo cantidades) y cuántas declararon alguno. Solo Marketing. Solo lee. |
| `retencion_por_alta(p_cliente uuid, p_hoy date)` 🔒 | 066 | Por mes de alta de las personas: cuántas son, cuántas entraron a un grupo, cuántas siguen, cuántas salieron y cuántas tuvieron actividad en los últimos 30 días. Solo Marketing. Solo lee. |
| `segmentos_guardados(p_cliente uuid)` 🔒 | 067 | Lista los segmentos guardados de un cliente, del más nuevo al más viejo. Solo Marketing. Solo lee. |
| `semaforo_clientes()` 🔒 | 079 | Semáforo por cliente activo: acciones pendientes (db/045) contadas por prioridad. Rojo = prioridad 1, amarillo = 2. Solo Marketing. |
| `set_updated_at()` | 001 | — |
| `sincronizar_conteo(p_clave text, p_conteo jsonb)` 🔒 | 090 | — |
| `sincronizar_meta_desde_windsor(p_tabla text)` | 015 | Convierte la tabla cruda que aterriza Windsor (windsor_raw) en meta_ads_metrica por comunidad, con comunidad_meta_origen. Idempotente. Deja el resultado en windsor_sync_log. |
| `sponsors_cliente(p_cliente uuid, p_hoy date)` 🔒 | 071 | Barrios del cliente (con integrantes actuales) y todos sus sponsors con su estado hoy (activo, próximo o vencido). Solo Marketing. Solo lee. |
| `usuarios_crm()` 🔒 | 030 | — |
| `ver_miembros_grupo(p_clave text, p_comunidad uuid)` 🔒 | 019 | — |
| `video_por_anuncio(p_cliente uuid, p_desde date, p_hasta date, p_comunidad uuid)` 🔒 | 079 | Video y perfil por anuncio (db/077): sumas por anuncio para calcular Hook y Hold. null = Meta no lo informó. El alcance no se suma. Solo Marketing. |
| `vista_previa_carga_miembros(p_clave text, p_comunidad uuid, p_filas jsonb, p_lista_completa boolean)` 🔒 | 019 | — |

🔒 = corre con permisos del dueño (`security definer`) y valida el rol dentro de la función.
