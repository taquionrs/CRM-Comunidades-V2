# Configurar Activación (Email)

Pantalla del CRM: **Crecimiento › Activación (Email)**. Muestra el recorrido para mandar una campaña por Mailchimp y cuál es el próximo paso ideal. La función puede leer el estado, crear el campo `BARRIO` y subir a la audiencia a quienes aceptaron recibir emails; nunca envía campañas.

## Qué carga una persona
Secreto de la función `activacion-email` (Supabase → Edge Functions → Secrets): `MAILCHIMP_API_KEY` (formato `xxxxxxxx-us21`; se crea en Mailchimp: perfil → Extras → API keys). Nunca por chat ni en el código.

## Borrador de prueba (etapa 3)
Acción `borrador` de la función (con la clave de servicio o una sesión Marketing): `{ accion, audiencia, emails:[1 a 5], asunto, titulo, texto }`. Crea un segmento solo con esos emails, una campaña **en borrador** con el remitente por defecto de la audiencia, le pone el contenido y devuelve el chequeo de "listo para enviar". **Nunca envía ni programa**: el envío lo hace una persona en Mailchimp.

## Armar el email con el diseño del cliente (etapa 1 del armador)
En **Crecimiento › Activación (Email)**, la tarjeta «Armar el email» deja armar el correo con bloques simples (logo, título, texto, imagen, botón, separador y nota al pie), con vista previa en vivo. El armado queda guardado en el navegador, por cliente.
- **Diseño del cliente** (colores, tipografía, logo y ancho del logo): tabla `email_tema` (db/086, solo Marketing). Se edita en «Diseño del cliente» y se guarda con el botón. Cortado en Jarrito viene cargado con los colores de su landing; para sumar otro cliente alcanza con guardar su diseño ahí (si no hay, se usa uno básico).
- **Logo**: tiene que ser PNG o JPG público en https (Gmail y Outlook no muestran SVG). El de Cortado está en `public/assets/email/cortado-en-jarrito/logo.png`; para otro cliente se agrega en `public/assets/email/<slug>/`.
- **Mandar a Mailchimp**: «Crear borrador con este email» (acción `borrador` con `html`: crea el borrador solo para los emails de «Contactos de prueba») y «Enviarme una prueba» (acción `enviar_prueba`: un email de prueba del borrador a esos emails). **Nada llega a la audiencia**: el envío real queda para la etapa 2, con interruptor por cliente, pantalla de confirmación y registro.
- El HTML se arma con tablas y estilos en línea y lleva `*|UNSUB|*` y `*|LIST:ADDRESS|*`, que Mailchimp exige; la función rechaza HTML sin eso, con scripts o de más de 200 KB.
- En el plan Free de Mailchimp aparece una insignia de Mailchimp y un pie obligatorio que no se pueden quitar.

## Envío real desde el CRM (etapa 2)
Todo en **Crecimiento › Activación (Email)**, debajo del armador («Envío real a la audiencia del cliente»). Aplicar `db/087` y redesplegar la función.
- **Interruptor por cliente** (`activacion_config.envio_habilitado`): arranca **apagado**. Lo enciende y apaga un usuario Marketing desde el botón (queda registrado quién y cuándo). Encenderlo es una decisión de negocio: solo después de que **Legal valide la regla de consentimiento** (db/074 es provisoria). Con el interruptor apagado, la función rechaza subir contactos reales, preparar y enviar.
- **Pasos**: 1) subir a Mailchimp a quienes aceptaron (acción `subir`) · 2) preparar la campaña con el email armado, dirigida a todo el segmento `cliente:<slug>` (acción `preparar_envio`; muestra a cuántas personas llega, no envía) · 3) mandar una prueba de ESA campaña a los «Contactos de prueba» (acción `enviar_prueba` con `cliente`; queda registrada) · 4) escribir la cantidad de destinatarios para confirmar y enviar (acción `enviar_campana`).
- **Condiciones que verifica el servidor** (no el navegador) antes de enviar: sesión de usuario Marketing (la clave de servicio no puede enviar), interruptor encendido, campaña todavía en borrador y dirigida al segmento de ese cliente, prueba previa registrada para esa campaña y cantidad confirmada igual a la de Mailchimp. Si cambiás el email después de preparar, hay que preparar de nuevo.
- **Registro** (`activacion_envio_registro`, solo lo escribe la función): habilitar, deshabilitar, subida, prueba, envío y error, con usuario, campaña, asunto y cantidad. Se ve en «Historial».
- **Código**: la única llamada para enviar (`actions/send`) está en `proveedor-mailchimp-envio.mjs`; no existe ninguna para programar. Un test lo vigila.
- **Límites del plan Free de Mailchimp**: 250 envíos por día y 500 por mes; Mailchimp rechaza lo que se pase. Se ve la insignia de Mailchimp y el pie obligatorio.
- La etiqueta `cliente:<slug>` incluye también a los contactos de prueba que se hayan subido con ese cliente.

## Cambiar de proveedor de email
La parte de Mailchimp está aislada en `supabase/functions/activacion-email/proveedor-mailchimp.mjs`; `logica.mjs` define el contrato y elige el proveedor. Para sumar otro (MailerLite, Brevo, MailerSend...): crear `proveedor-<nombre>.mjs` con el mismo contrato, agregarlo a `PROVEEDORES` y cargar el secreto `EMAIL_PROVEEDOR=<nombre>` (sin él se usa Mailchimp). El panel no cambia.

## Desplegar
```
supabase functions deploy activacion-email --use-api --no-verify-jwt
```

## Los pasos
1. Conectar Mailchimp · 2. Tener una audiencia · 3. Campo `BARRIO` en la audiencia · 4. Personas con email en el CRM · 5. Consentimiento (a definir con Legal, etapa 2) · 6. Destacadas aprobadas de esta semana · 7. Borrador de la campaña en Mailchimp (etapa 3, nunca la envía) · 8. Probar y enviar (lo hace una persona desde Mailchimp).

## Consentimiento (db/074)
Solo viaja a Mailchimp quien aceptó: completó un formulario de newsletter, suscripción o boletín de las páginas del cliente (tabla `activacion_config`), o marcó una pregunta de ese tema con respuesta afirmativa. **Regla provisoria: validarla con Legal antes de usarla con listas reales.** Las páginas de Cortado en Jarrito son `cortado-en-jarrito` y `cortado-home`; para cambiarlas:
```sql
update crm_comunidades_v2.activacion_config set landings = array['pagina-1','pagina-2'] where cliente_id = (select id from crm_comunidades_v2.cliente where slug = 'cortado-en-jarrito');
```
Al subir, quien ya está en la audiencia (incluso si se dio de baja) conserva su estado: nunca se re-suscribe a nadie. Etiquetas: `cliente:<slug>` y `barrio:<barrio>`.
