// Estado de la sesión del panel: un único objeto que main.js y los módulos de pantalla leen y modifican. Módulo nativo (PR 3).
// Es un objeto (no una variable que se reasigna) para que todos vean los mismos datos. Los datos de Supabase NO viven acá: van por la capa de datos.
export const state = { tab:'overview', entered:false, clienteId:null, clientes:[], columnasControl:null, columnasAbierto:false, canalControl:'todos' };
