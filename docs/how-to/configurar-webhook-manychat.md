# Cómo: configurar el webhook y la nominación de ManyChat

## Webhook en vivo (`manychat-webhook`)

1. Dar de alta el cliente con el hash de su secreto: ver [agregar un cliente](agregar-un-cliente.md). Cada cuenta de ManyChat tiene su propio secreto.
2. En el flow de ManyChat de esa cuenta (el nodo final del flow; ver abajo cuándo sale realmente), agregar una acción **"External Request"**:
   - Método: `POST`
   - URL: `https://<tu-proyecto>.supabase.co/functions/v1/manychat-webhook`
   - Headers: `x-cliente: <slug del cliente>`, `x-webhook-secret: <el secreto en claro de ese cliente>`, `content-type: application/json`
   - Body (en JSON): `{"community_id": "<nombre exacto de la comunidad en ese cliente, o su uuid>", "contact": <Full Contact Data>}`. `<Full Contact Data>` se inserta con el botón **"+ Añadir Full Contact Data"** del editor de la solicitud (queda como una pastilla azul, sin comillas). Para `community_id`, usar una pastilla de campo personalizado (`Localidad_*`) entre comillas, o el texto fijo de esa rama.
   - `community_id` se busca solo dentro del cliente indicado en `x-cliente`; una comunidad de otro cliente nunca matchea. Si falta, el webhook usa el primer campo personalizado `Localidad*` con valor que venga dentro de `contact.custom_fields`.
   - **No usar el campo "Teléfono" ni `phone`**: para contactos de WhatsApp llegan vacíos. El número viene en `contact.whatsapp_phone` (`+549…`) y el webhook lo normaliza a solo dígitos.
   - **No mandar `timestamp`**: el momento del evento es la hora de recepción del servidor (`last_interaction` puede venir vacío). Si se manda, queda solo en el payload.
   - El nombre (`first_name` + `last_name`) se copia al usuario si todavía no tiene uno y si no es solo dígitos (contacto que no reveló su nombre). El email, si viniera, igual.
   - Formato plano anterior (`{"phone": "…", "community_id": "…"}`): sigue aceptado.
3. Probar con un clic real y confirmar en la tab **Data_Cruda** del panel que llegó el evento.

## Módulo de Nominación (`nominacion-sync`)

1. Generar una API key de ManyChat con permiso de lectura de suscriptores y cargarla: `supabase secrets set MANYCHAT_API_KEY=...`.
2. Desde la tab **Base_Limpia**, botón "Sincronizar nombres" — completa `nombre`/`email` de todo teléfono que todavía figure como "Usuario WA".

⚠️ El endpoint que usa `nominacion-sync` (`GET /wa/subscriber/getInfo`) es el que documenta ManyChat para integraciones de WhatsApp al momento de escribir esto — no se pudo probar contra la API real en este entorno. Confirmar contra la documentación oficial vigente de ManyChat antes del primer uso.

**Alternativa que menciona el documento de Jaz si la API no alcanza**: exportar el reporte de suscriptores de ManyChat como `.csv` y cargarlo a mano semanalmente — no está implementado como feature en este repo (es una tarea operativa, no una integración), pero es la salida de emergencia si el endpoint de arriba cambió.

## Flow de prueba ya armado (Todo un País)

En la cuenta de Todo un País (`fb5616672`) existe el flow **"TEST CRM V2 - POST webhook"**, en borrador y sin publicar. Tiene un solo paso, "Solicitud externa", armado así:

- Método `POST`.
- URL: `https://REEMPLAZAR-POR-TU-PROYECTO.supabase.co/functions/v1/manychat-webhook` — **hay que reemplazar el marcador por la URL real del proyecto de Supabase**.
- Encabezados: `x-cliente: todo-un-pais` y `x-webhook-secret: PEGAR-AQUI-EL-SECRETO-DEL-CLIENTE` — **hay que pegar el secreto real** (el mismo cuyo hash se cargó en `cliente.webhook_secret_hash`).
- Cuerpo: `{"community_id": <campo personalizado Localidad_Sanluis>, "contact": <Full Contact Data>}`.

Para probarlo, una vez deployada la función y dado de alta el cliente `todo-un-pais` con al menos una comunidad cuyo nombre coincida con el valor de `Localidad_Sanluis` (por ejemplo, "Quines"): en el editor de la solicitud, elegir un contacto de prueba en "Contacto para pruebas", revisar la vista previa del cuerpo y apretar "Probar solicitud". La respuesta esperada trae el evento guardado y `telefono_normalizado`. Después hay que ver el evento en la tab Data_Cruda del panel.

El flow no tiene disparador ni mensajes: cuando el POST esté probado, se copia esta acción al final del flow real de comunidades (después de las acciones de cada rama).

**URL real de la función** (proyecto `crm-comunidades`, ref `zyyxsammrryhfrgfwlxr`): `https://zyyxsammrryhfrgfwlxr.supabase.co/functions/v1/manychat-webhook`. Es la que va en lugar del marcador `REEMPLAZAR-POR-TU-PROYECTO`. La función está deployada desde el 2026-09-30 (la versión actual, con soporte de Instagram y registro de rechazos, desde el 2026-10-02).

## Cliente en producción: Cortado en Jarrito (2026-10-01)

- **Cliente:** `cortado-en-jarrito`, cuenta de ManyChat `fb5616665`. Comunidades: `Boedo`, `Palermo`, `Villa Devoto`. El secreto del webhook está en un archivo local ignorado por Git (`SECRETO-cortado-en-jarrito.txt`); en la base solo se guarda su hash.
- **Flow:** "Test Comunidades Cortado en Jarrito", con la acción "Solicitud externa" en el nodo final ("Acciones #8"), junto a Google Sheets y el evento a la API de conversiones de Meta (canal WhatsApp).
- **Número de WhatsApp del cliente:** **+54 9 11 3226-1920** (`5491132261920`), número nuevo informado el 2026-11-11 (Configuración → WhatsApp de la cuenta). El anterior era +54 9 11 2753-5622: si todavía aparece en la biografía de Instagram, en el botón de contacto de la página de Facebook, en algún anuncio o en una plantilla, hay que cambiarlo.
- **Probado de punta a punta** el 2026-10-01: mensaje por WhatsApp → evento en Data_Cruda, asignado a Boedo.

### Cuidado con las condiciones por texto

Los flows de comunidades comparan `Localidad_<zona>` con la **frase completa** que manda el formulario de anuncios con opción múltiple (en Cortado, por ejemplo, `Hola, quiero unirme a la comunidad de Cortado en Jarrito Palermo ☕`). Es a propósito: ese texto sale prellenado del anuncio. Con el operador **"contiene"** coincide aunque la persona agregue algo; con **"es"** cualquier diferencia mínima (un emoji, un espacio) manda a la persona a la última rama (Villa Devoto), lo que ensució la planilla anterior y el primer evento del CRM. Al armar flows nuevos: operador "contiene" y la frase vigente del formulario. **Si se cambia el texto del formulario de anuncios, hay que cambiarlo también en la condición.**

Además, el POST tiene que salir **después** de las acciones de rama (nodo final), porque cada rama reescribe `Localidad_<zona>` con el nombre limpio de la comunidad; el cuerpo usa ese valor como `community_id`.

## Cuándo sale realmente el POST al CRM (leído en el flow de Cortado el 2026-10-08)

En el flow publicado todos los pasos están encadenados con "Siguiente paso": después de enviar el primer mensaje (el del botón "Me sumo") corren solas las acciones de la rama, el mensaje de términos y el nodo final con el POST. Los números del propio flow lo muestran: en Villa Devoto, de 7 mensajes enviados el 71,4 % hizo clic en "Me sumo" (5 personas) y aun así el segundo mensaje se envió a 6. **El POST no espera el toque en "Me sumo"**, y por eso lo que cuenta el CRM como "clics únicos" son **personas que entraron al flow**, no personas que tocaron el botón. (Deducido de esas cifras; falta confirmarlo con una prueba: escribir con un número de prueba, **no** tocar "Me sumo" y ver si aparece en Data_Cruda.) Medir el toque real exigiría que el botón deje de ser un enlace y continúe el flow; por ahora se decidió dejar el flow como está.

## Aviso de "trigger entregado" (opcional)

Control_Comunidades muestra **Trigger entregados**: personas distintas que recibieron el primer mensaje del flow. Con el flow actual este número queda cerca de las entradas al flow (el POST final también sale automáticamente), pero se decidió medirlo desde ManyChat igual. Hay un [instructivo en PDF](../../biblioteca/procedimientos/instructivo-trigger-manychat-cortado.pdf) para quien configura el flow de Cortado. Para que el número aparezca, cada rama del flow manda un segundo POST **antes del primer mensaje**:

- Mismo nodo "Solicitud externa", mismos encabezados (`x-cliente`, `x-webhook-secret`) y misma URL que el POST final.
- Body: igual que el del POST final, **agregando** `"evento": "trigger"`:
  `{"evento": "trigger", "community_id": "<nombre exacto de la comunidad de esa rama>", "contact": <Full Contact Data>}`
  **`community_id` va como texto fijo por rama** (por ejemplo `Palermo`), no con el campo `Localidad_…`: en ese punto del flow el campo todavía tiene la frase completa del anuncio y el webhook la rechazaría con "Comunidad no encontrada".
- Va **en cada rama, entre la condición y el primer mensaje** (el de "Me sumo"): ahí es donde el flow ya sabe de qué comunidad se trata. Si el nombre no coincide con el del CRM, el webhook lo rechaza con "Comunidad no encontrada" y queda en Data_Cruda → Rechazados.
- El POST final **no se toca** y no lleva `evento`.

Qué hace el webhook con ese aviso: lo guarda en la tabla `trigger_entregado` (no en `evento_crudo`), así que **no cuenta como clic único ni cambia la atribución**. Responde `{"ok": true, "evento": "trigger"}`. Si la misma persona dispara el flow varias veces, se cuenta una sola vez en el panel.

Cómo verificar: disparar el flow con un número de prueba y, en Control_Comunidades, la celda "Trigger entregados" de esa comunidad deja de decir "sin fuente" y muestra 1. Los avisos de trigger no aparecen en Data_Cruda (ahí solo están los contactos y los rechazos).

### Simular avisos de trigger (sin tocar ManyChat)

`scripts/simular-trigger.mjs` genera avisos de prueba con teléfonos inventados (`5491199999…`) para ver la columna "Trigger entregados" en Control_Comunidades, y los borra al terminar.

```bash
node scripts/simular-trigger.mjs --cliente cortado-en-jarrito --comunidad Palermo --personas 3 --repeticiones 2
node scripts/simular-trigger.mjs --limpiar
```

- **Modo base** (por defecto): inserta directo en la base con el Supabase CLI. No usa secretos.
- **Modo `--webhook`**: manda POST reales a la Edge Function (prueba secreto, comunidad y guardado). El secreto se toma de la variable de entorno `WEBHOOK_SECRET` y no se imprime.
- La columna cuenta **personas distintas**: 3 personas × 2 avisos = 3 en el panel.

## Aviso de clic en "Me sumo" (mide quién toca el botón)

El botón "Me sumo" es un botón de enlace. En el editor de ManyChat tiene, a la derecha, un **círculo de salida propio** (junto al ícono de enlace) que se activa **solo cuando la persona toca el botón**. Se conecta a un nodo de Acciones con una solicitud externa, por ejemplo `Boedo_clic_me_sumo`:

- **Tipo:** `POST`. **URL, `x-cliente` y `x-webhook-secret`:** los mismos del nodo final.
- **Cuerpo:**
  `{"evento": "clic_me_sumo", "community_id": "<pastilla Localidad_CABA>", "contact": <pastilla Full Contact Data>}`
  El `community_id` usa el campo `Localidad_…` de ese flow (cuando la persona toca el botón, el nodo de Acciones ya fijó su barrio). `"clic_me_sumo"` va como texto fijo.
- **No hay que quitar ni cambiar nada del flow:** la conexión "Siguiente paso" del mensaje sigue como estaba.

Qué hace el webhook: lo guarda en `clic_me_sumo` (db/013), **no** en `evento_crudo`: no es un contacto nuevo y no toca entradas ni atribución. El panel cuenta **personas distintas** que tocaron el botón y calcula "Clic en Me sumo / entradas" y "Costo por clic en Me sumo".

**Regla nueva del webhook:** si el campo `evento` trae cualquier valor que no sea `trigger`, `clic_me_sumo` o `sin_clasificar`, el aviso se **rechaza** (aparece en Data_Cruda → Rechazados) en lugar de contarse como una entrada. Así un nombre mal escrito no duplica a las personas.

Se repite en **cada flow y cada canal** (WhatsApp e Instagram de Cortado y de Todo un País). Para simular avisos sin ManyChat: `node scripts/simular-trigger.mjs --evento clic_me_sumo --comunidad Palermo`.

## Aviso de "sin clasificar" (la persona escribió y no eligió comunidad)

Quien le escribe al número con un texto que no dispara ningún flow de comunidad (por ejemplo "¡Hola! Quiero más información", el saludo por defecto de Meta) queda en ManyChat como contacto suscrito, pero hasta ahora no dejaba ningún rastro en el CRM. Con este aviso queda registrada.

**Dónde se arma:** un flow propio, **"Consultas generales - wsp"** (cómo quedó armado, abajo), que se usa como **respuesta por defecto** de WhatsApp (Configuración → canal WhatsApp → Respuesta predeterminada: se activa solo cuando el mensaje no coincide con ningún otro flow, así no pisa a los de comunidad). No se tocan los flows ni las condiciones existentes. El flow, en este orden:

1. **Condición:** si el contacto ya tiene una etiqueta de comunidad (Palermo, Boedo o Villa Devoto), recibe un mensaje corto y termina.
2. Si no: **etiqueta** `Entró sin frase` (sirve también para contarlos dentro de ManyChat).
3. **Solicitud externa** con el aviso (mismo método, URL y encabezados `x-cliente` y `x-webhook-secret` que los otros avisos):
   `{"evento": "sin_clasificar", "contact": <pastilla Full Contact Data>}`
   **No lleva `community_id`**: la persona todavía no eligió. Si se manda, el webhook lo ignora.
4. El mensaje que le pide elegir su barrio (tres botones) y, al elegir, un botón de enlace que abre el chat con la frase de esa comunidad ya escrita: al enviarla, entra al flow de comunidades como si viniera de un anuncio.

**Qué hace el webhook:** lo guarda en `ingreso_sin_clasificar` (db/035), **no** en `evento_crudo`: no cambia las entradas por comunidad ni la atribución. Responde `{"ok": true, "evento": "sin_clasificar"}`. Guarda el último mensaje de la persona (`contact.last_input_text`) para saber qué escribió. Si después la persona elige comunidad, su entrada se atribuye a esa comunidad como siempre y deja de figurar como pendiente.

**Dónde se ve:** en **Overview**, las tarjetas *Entradas totales al flow*, *Escribieron y no eligieron comunidad* y *Tasa de clasificación* (aparecen cuando llegó el primer aviso); en **Data_Cruda**, el filtro **Sin clasificar** (con el teléfono y el mensaje, para poder contactarlas; solo Marketing).

**Cómo verificar:** con un número de prueba, escribí algo que no sea la frase de ninguna comunidad (por ejemplo "hola"). Tiene que aparecer en Data_Cruda → Sin clasificar y en Overview. Después elegí una comunidad: la persona pasa a las entradas de esa comunidad y el número de "sin clasificar" baja en uno.

### El flow "Consultas generales - wsp", como quedó armado (2026-11-11)

**Disparadores** (el flow tiene tres; el segundo y el tercero comparten la misma exclusión):

| # | Tipo | Reglas |
|---|---|---|
| 1 | **Respuesta predeterminada** | Habilitada, "una vez cada 24 horas" (con "cada vez" una persona recibiría la pregunta repetida) |
| 2 | El usuario envía un mensaje | *contiene palabra completa:* `pruebaconsultas`, `información`, `informacion`, `info`, `consulta`, `duda`, `dudas`, `pregunta`, `ayuda`, `grupo` **y** *no contiene:* `unirme`, `comunidad` |
| 3 | El usuario envía un mensaje | *contiene palabra completa:* `holaa`, `hola`, `buenas`, `buenos`, `buen` **y** *no contiene:* `unirme`, `comunidad` |

Reglas del editor de ManyChat que condicionan este diseño: cada regla admite **hasta 10 palabras**; la "y" entre reglas es un **Y lógico** (se exigen las dos); no existe "es exactamente" (solo *contiene*, *contiene palabra completa*, *empieza con* y *no contiene*). La exclusión `unirme` / `comunidad` es obligatoria: la frase de las comunidades contiene `hola`, `quiero`, `unirme` y `comunidad`, y sin ella dispararía los dos flows a la vez. Las palabras de los disparadores 2 y 3 son un refuerzo; la red de seguridad es el disparador 1, que atrapa cualquier mensaje que ningún otro flow reconozca (un emoji, una foto, un audio).

**Nodos:**

1. *Condición:* ¿tiene la etiqueta Palermo, Boedo o Villa Devoto? **Sí** → mensaje "¡Gracias por escribirnos! 😊 Este canal es automático. Si necesitás algo, dejanos tu consulta y te respondemos a la brevedad." y termina. **No** → sigue.
2. *Acciones:* añadir la etiqueta `Entró sin frase`.
3. *Acciones #1:* **Solicitud externa** POST con `{"evento": "sin_clasificar", "contact": <Full Contact Data>}`. Va **antes** de preguntar, así el CRM registra a la persona aunque no toque ningún botón.
4. *Enviar mensaje #1:* "¡Hola! 👋 Gracias por escribirle a Cortado en Jarrito. Para sumarte a tu comunidad de vecinos, elegí tu barrio:" con tres botones de respuesta: **Palermo**, **Villa Devoto**, **Boedo**.
5. *Enviar mensajes #2, #3 y #4* (uno por botón): "Perfecto 🙌 Tocá el botón: se abre el chat con un mensaje ya escrito, solo tenés que enviarlo para unirte a la comunidad de …" con un botón de enlace ("Unirme a Palermo", "Unirme a Devoto", "Unirme a Boedo"). El texto del botón no puede pasar de **20 caracteres** (por eso "Devoto"). Las salidas de los botones de enlace quedan sin conectar.

**Los tres links** abren el chat con el número de Cortado y la frase de la comunidad ya escrita. Formato: `https://wa.me/<número>?text=<frase codificada>`:

| Barrio | Link |
|---|---|
| Palermo | `https://wa.me/5491132261920?text=Hola%2C%20quiero%20unirme%20a%20la%20comunidad%20de%20Cortado%20en%20Jarrito%20Palermo%20%E2%98%95` |
| Villa Devoto | `https://wa.me/5491132261920?text=Hola%2C%20quiero%20unirme%20a%20la%20comunidad%20de%20Cortado%20en%20Jarrito%20Villa%20Devoto%20%E2%98%95` |
| Boedo | `https://wa.me/5491132261920?text=Hola%2C%20quiero%20unirme%20a%20la%20comunidad%20de%20Cortado%20en%20Jarrito%20Boedo%20%E2%98%95` |

- **La frase tiene que ser idéntica, carácter por carácter, a la que llega por WhatsApp.** El emoji final es **☕ (U+2615)**; el editor de plantillas de Meta lo muestra distinto (morado y chico), así que **no se copia de ahí**: se saca de los mensajes reales (Data_Cruda → Ver JSON → `contact.last_input_text`).
- Si el **número** cambia, cambia en los tres links. Un número equivocado se nota porque el mensaje sale con **una sola tilde** y nunca llega al flow.
- **Por qué links al chat y no un link de grupo:** un link de grupo no pasa por el flow de comunidades, así que la persona queda "sin clasificar" para siempre y no hay entrada, etiqueta, fila en la planilla, evento a Meta ni clic en "Me sumo". Con el link al chat, ese flow hace todo como con un anuncio.

**Lo que se verificó el 2026-11-11** (contacto con las etiquetas quitadas, tocando Boedo): 21:37:25 aviso *sin clasificar* → 21:37:49 *trigger entregado* de Boedo → 21:37:53 evento **Aceptado** en Boedo (frase completa con ☕) → 21:37:56 *clic en Me sumo* de Boedo. Sin rechazos del webhook. Además: **tocar un botón de respuesta del flow nuevo no dispara el flow de comunidades** (aunque el texto contenga el nombre del barrio).

**Pruebas de aceptación** (con un contacto de prueba; para el camino sin etiquetas, quitarle las de comunidad y devolvérselas al terminar):

1. Contacto **con** etiquetas escribe "hola": recibe solo "Gracias por escribirnos".
2. Contacto **sin** etiquetas escribe "hola" o "información" (o manda un emoji): recibe la pregunta de los barrios y aparece en Data_Cruda → Sin clasificar y en Overview.
3. Manda la **frase completa de una comunidad**: responde **solo** el flow de comunidades.
4. Toca un barrio y envía el mensaje: evento **Aceptado** en ese barrio. **Probar con Palermo o Boedo, no con Villa Devoto**: es la última rama y recibe todo lo que no coincide exacto, así que un emoji equivocado se vería correcto por casualidad.

**Cómo volver atrás:** apagar o reemplazar la respuesta predeterminada (Configuración → canal WhatsApp → Respuesta predeterminada) y, si hace falta, quitar los disparadores 2 y 3 del flow. No se pierde ningún dato: los avisos ya guardados quedan en `ingreso_sin_clasificar`.

### Estado anterior de la respuesta predeterminada (registro)

Hasta el 2026-11-11 la respuesta predeterminada tenía cargada una **plantilla genérica de ManyChat en inglés** ("Service Menu": *Talk with Human*, *Report an Issue*, *Make a Suggestion*, *Stop messaging me*, con un mensaje "Greetings") y su disparador sin configurar ("When…"), por lo que nunca se activaba: quien escribía sin la frase no recibía respuesta ni dejaba rastro. Si se hubiera activado, habría mandado un menú en inglés ajeno al negocio, y *Stop messaging me* marca el **opt-out de WhatsApp** (la persona deja de poder recibir mensajes). Se reemplazó por "Consultas generales - wsp"; la plantilla no se usa ni se borró.

### Planilla de ManyChat: mapeo de la acción "Insert Row" (Acciones #8)

La acción final de los flows de comunidades escribe en la planilla "Cortado _en_Jarrito_ Comunidades" (pestaña "Hoja 1"). Mapeo vigente desde el 2026-11-08:

| Columna | Campo de ManyChat | Nota |
|---|---|---|
| Fecha | **Última interacción del grupo WhatsApp** | Antes estaba el de Instagram: dejó de escribirse el 16/10 a las 15:22, cuando terminaron los ingresos por Instagram |
| Nombre | Nombre | |
| Teléfono | **WhatsApp ID** | El campo de sistema "Teléfono" llega vacío en WhatsApp. Dejar la columna como *Texto sin formato* para que no pase a notación científica |
| Localidad | `Localidad_CABA` | |
| Etiqueta Palermo / Boedo / Villa Devoto | las tres etiquetas | |
| Estado | **Suscrito** | Es la fecha de suscripción del contacto (no un estado) |

Al elegir el campo en el desplegable hay **dos "Última interacción", uno por canal (Instagram y WhatsApp), con el mismo nombre**: elegir el del grupo del canal que corresponda. Los contactos de Instagram no tienen teléfono. Ver el informe del diagnóstico: [`reference/informe-contactos-sin-registro-2026-11.md`](../reference/informe-contactos-sin-registro-2026-11.md).
