# Referencia de herramientas (fase 1, todas de solo lectura)

| Herramienta | Qué hace | Datos de entrada |
|---|---|---|
| `taquion_estado` | Qué claves están cargadas (sí/no) y si Supabase y Windsor contestan | — |
| `brujula_respuestas_formularios` | Respuestas guardadas por Brújula | `landing`, `form_id`, `desde`, `limite` (máx. 200) |
| `brujula_tests` | Tests A/B | `estado` |
| `brujula_links_utm` | Links con UTMs | `landing`, `campana`, `limite` |
| `brujula_estado_paginas` | Si cada página publicada responde | `slug` |
| `crm_clientes` | Clientes del CRM | — |
| `crm_respuestas_formularios` | Respuestas vistas por el CRM (todas las páginas) | `desde`, `hasta`, `limite` |
| `crm_resumen` | Resumen de un cliente | `cliente` (slug, nombre o id), `desde`, `hasta` |
| `crm_frescura_miembros` | Última carga de miembros por comunidad | `cliente` |
| `pulso_consumo_pauta` | Gasto, impresiones y clics de Meta (Windsor en vivo) | `desde`, `hasta`, `por_campana`, `cuenta` |

Las herramientas con datos de personas aceptan `completo: true` para mostrar correos y teléfonos sin tapar. Las respuestas largas se recortan (60.000 caracteres).

**Variables del `.env`:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (Brújula y CRM), `WINDSOR_API_KEY` (Pulso). Otra ubicación: variable `TAQUION_MCP_ENV`.
