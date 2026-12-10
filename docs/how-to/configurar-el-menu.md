# Cómo configurar el menú lateral

Cada persona puede elegir qué pestañas ve en el menú del CRM y en qué orden. Es el mismo criterio que el menú de Norte-KPI.

## Pasos
1. En el menú lateral, abajo de todo, tocá **⚙ Configuración**.
2. Prendé o apagá cada pestaña con su **interruptor**.
3. Usá **↑ ↓** para subir o bajar una pestaña.
4. Tocá **Guardar** para aplicar los cambios, o **Descartar** para deshacerlos. Mientras no guardes, el menú no cambia; si salís de la pantalla sin guardar, los cambios se descartan.
5. **Mostrar todo** vuelve a prender todo y **Volver al orden de siempre** restablece el orden (los dos quedan como borrador hasta que toques Guardar).

## Qué hay que saber
- **Es una preferencia de este navegador** (se guarda en `localStorage`: `crm_v2_menu_orden` y `crm_v2_menu_ocultas`). No cambia el menú de tus compañeros ni viaja a otra computadora.
- **Lo que apagás no se borra.** La pestaña sigue funcionando: las novedades y los botones de otras pantallas que llevan a ella siguen andando.
- **Cada persona ve solo las pestañas de su rol** (ver `docs/reference/roles-y-permisos`): la configuración nunca muestra algo que tu rol no puede ver.
- **«Configuración» siempre está visible**, para que no te puedas quedar sin cómo volver a mostrar lo oculto.
- Si apagás Overview, el CRM abre en la primera pestaña que sí ves.
- Si el navegador no deja guardar preferencias, el cambio vale solo hasta cerrar la pestaña (y la pantalla te lo avisa).
- El menú lateral tiene scroll propio: con muchas pestañas o una pantalla chica, la lista se desplaza y «Configuración» queda fija abajo.
