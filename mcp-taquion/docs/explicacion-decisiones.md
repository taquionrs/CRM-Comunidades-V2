# Por qué es así

- **Corre en tu PC y no en internet.** La clave de servicio de Supabase puede leer todo. En una PC propia no hay dirección pública que atacar. Un servidor remoto con login (SSO) es posible más adelante si lo necesita más gente del equipo.
- **Reutiliza lo que ya existe.** Brújula y el CRM comparten Supabase; el servidor llama a las mismas funciones que usan sus paneles, así que no hay lógica nueva ni cambios en las bases.
- **Pulso va por Windsor.** Pulso está detrás del login de Cloudflare y no tiene Supabase; para no abrirle una puerta nueva, se lee Windsor directo con los mismos campos.
- **Solo lectura en la fase 1.** Cada acción que cambia datos (borrar una respuesta, pausar un test, cargar miembros) se suma de a una, con confirmación explícita y registro de auditoría, y siempre con tu OK.
- **Claves.** Solo en el `.env` de tu usuario; nunca en el repo, el chat ni las respuestas (las pruebas automáticas comprueban que no se filtren). Los datos personales salen tapados por defecto.
