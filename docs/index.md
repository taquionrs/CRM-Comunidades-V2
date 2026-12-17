# Documentación — CRM de Comunidades V2

Organizada según [Diátaxis](https://diataxis.fr/): agrupa por lo que necesitás en el momento en que lo buscás, no por tema.

| Si necesitás... | Mirá en... |
|---|---|
| Levantar el proyecto por primera vez | [`tutorials/`](tutorials/) |
| Resolver una tarea concreta (deployar, configurar Windsor.ai/ManyChat) | [`how-to/`](how-to/) |
| El dato exacto — una columna, el contrato JSON, una variable de entorno | [`reference/`](reference/) |
| Entender **por qué** algo está hecho así | [`explanation/`](explanation/) |

## Tutoriales

- [Primer arranque en local](tutorials/primer-arranque-local.md)

## Guías prácticas

- [Desplegar](how-to/desplegar.md)
- [Configurar el login con SSO (Cloudflare) y los usuarios](how-to/configurar-sso-cloudflare.md)
- [Configurar el menú lateral](how-to/configurar-el-menu.md)
- [Agregar un documento a la Biblioteca](how-to/agregar-un-documento-a-la-biblioteca.md): los PDF viven en `biblioteca/` y se ven en el CRM, debajo de Configuración
- [Agregar un cliente](how-to/agregar-un-cliente.md)
- [Configurar Windsor.ai](how-to/configurar-windsor-ai.md)
- [Configurar el webhook y la nominación de ManyChat](how-to/configurar-webhook-manychat.md)
- [SOP-001: alta de un cliente en el CRM (PDF)](../biblioteca/procedimientos/sop-001-alta-de-cliente.pdf), con la prueba final en Data_Cruda

## Referencia

- [Esquema de base de datos](reference/esquema-de-base-de-datos.md)
- [Contrato JSON de panel-data](reference/contrato-json-panel-data.md)
- [Variables de entorno](reference/variables-de-entorno.md)
- [Respuestas_Formularios: formularios de las landings](reference/respuestas-de-formularios.md): de dónde salen, quién las ve, la columna En el CRM y sus límites
- [Etapas y puntaje de participación](reference/etapas-y-puntaje.md): las reglas de cada etapa y cómo se suma el puntaje
- [Encuentros: anotados y recordatorio](reference/encuentros.md): de dónde salen, qué se ve y qué no se puede hacer desde el CRM
- [Auditoría de métricas (26/10/2026)](reference/auditoria-de-metricas.md): qué dice cada métrica, de dónde sale y qué límite tiene
- [Informe: contactos sin registro en el CRM (4 al 11/11/2026)](reference/informe-contactos-sin-registro-2026-11.md): qué se reportó, qué se verificó, causas, qué se descartó y qué quedó abierto

## Explicación

- [Arquitectura](explanation/arquitectura.md)
- [Modularización del panel (en curso)](explanation/modularizacion-del-panel.md)
- [Modelo First-Contact Attribution](explanation/modelo-first-contact.md)
- [Flujo de información: de la campaña al panel](explanation/flujo-de-informacion.md)

---

La spec fundacional (por qué existe este repo, decisiones de arquitectura) vive en [`specs/2026-09-25-v2-desde-cero.md`](../specs/2026-09-25-v2-desde-cero.md). El documento original de Jaz que originó este proyecto no vive en este repo.
