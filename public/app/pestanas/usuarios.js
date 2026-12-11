// Pestaña Usuarios (solo administradores; reglas en db/030): alta, cambio de rol, baja y últimos cambios. Módulo nativo (PR 9, parte 1).
// wireUsuarios recibe `recargar` (volver a dibujar): nunca importa main.js.
import { esc, fmtFecha } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { ROL_LABEL } from '../nucleo/roles.js';

export const VERBO_AUDITORIA = { alta:'dio de alta a', cambio:'cambió el acceso de', baja:'quitó a' };
export function renderUsuarios(d){
  const usuarios = (d && d.usuarios) || [], auditoria = (d && d.auditoria) || [];
  const yo = state.acceso.email;
  const opcionesRol = (rol) => Object.entries(ROL_LABEL).map(([v, l]) => `<option value="${v}" ${rol === v ? 'selected' : ''}>${l}</option>`).join('');
  const filas = usuarios.map(u => {
    const bloqueado = u.fijo || u.email === yo;
    return `<tr data-email="${esc(u.email)}">
      <td>${esc(u.email)}${u.fijo ? ' <span class="pill" title="Se cambia solo por SQL (db/030)">Fijo</span>' : ''}${u.email === yo ? ' <span class="pill">Vos</span>' : ''}</td>
      <td><select class="usr-rol" aria-label="Rol de ${esc(u.email)}" ${bloqueado ? 'disabled' : ''}>${opcionesRol(u.rol)}</select></td>
      <td><input type="checkbox" class="usr-admin" aria-label="Administrador: ${esc(u.email)}" ${u.admin ? 'checked' : ''} ${bloqueado ? 'disabled' : ''}></td>
      <td class="mono">${fmtFecha(u.actualizado_en)} · ${esc(u.actualizado_por)}</td>
      <td style="white-space:nowrap">${bloqueado ? '' : '<button class="btn btn-mini usr-guardar" type="button">Guardar</button> <button class="btn btn-mini usr-quitar" type="button">Quitar</button>'}</td>
    </tr>`;
  }).join('');
  const cambios = auditoria.length
    ? auditoria.slice(0, 50).map(a => `<li>${fmtFecha(a.en)} · <b>${esc(a.por)}</b> ${VERBO_AUDITORIA[a.accion] || esc(a.accion)} <b>${esc(a.email)}</b>${a.accion === 'baja' ? '' : ` — ${esc(ROL_LABEL[a.rol] || a.rol)}${a.admin ? ' + administrador' : ''}`}</li>`).join('')
    : '<li>Sin cambios todavía.</li>';
  return `<div class="card"><h3>Dar de alta</h3>
      <div class="sub">Cuenta @taquion.com.ar. <b>Marketing</b> ve y edita todo; <b>General</b> ve Overview y Control_Comunidades con conteos, sin plata ni datos personales, y solo lee. <b>Administrador</b> además gestiona usuarios. Los cambios rigen en el siguiente pedido, sin volver a entrar.</div>
      <form id="formUsuario" class="form-row" style="margin-top:10px">
        <label>Email<input type="email" name="email" required placeholder="nombre@taquion.com.ar" style="width:260px"></label>
        <label>Rol<select name="rol">${opcionesRol('general')}</select></label>
        <label class="check"><input type="checkbox" name="admin"> Administrador</label>
        <button type="submit" class="btn" style="background:var(--accent); border-color:var(--accent); color:#fff">Dar de alta</button>
      </form>
      <div id="usuarioResultado" role="status" style="margin-top:10px; font-size:12px"></div>
    </div>
    <div class="card"><h3>Usuarios (${usuarios.length})</h3>
      <div class="sub">Nadie puede cambiar ni quitar su propio acceso. Los administradores fijos solo se cambian por SQL.</div>
      <div class="tbl-wrap"><table><thead><tr><th>Email</th><th>Rol</th><th>Admin</th><th>Última modificación</th><th></th></tr></thead><tbody>${filas || '<tr class="empty-row"><td colspan="5">Sin usuarios</td></tr>'}</tbody></table></div>
    </div>
    <div class="card"><h3>Últimos cambios</h3><div class="sub">Altas, cambios y bajas, con quién los hizo. Nada se borra.</div>
      <ul style="margin:8px 0 0; padding-left:18px; display:grid; gap:4px; font-size:12px">${cambios}</ul>
    </div>`;
}
export function wireUsuarios(recargar){
  // Se busca el elemento cada vez: después de guardar, la pestaña se vuelve a dibujar.
  const avisar = (texto, error) => {
    const r = document.getElementById('usuarioResultado');
    if (r) { r.textContent = texto; r.style.color = error ? 'var(--danger)' : 'var(--ok)'; }
  };
  const guardar = async (email, rol, admin) => {
    const { error } = await supabase.rpc('guardar_usuario_crm', { p_email: email, p_rol: rol, p_admin: admin });
    if (error) throw error;
  };
  const form = document.getElementById('formUsuario');
  if (form) form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const email = String(fd.get('email') || '').trim().toLowerCase();
    try {
      await guardar(email, fd.get('rol'), fd.get('admin') === 'on');
      await recargar();
      avisar(`${email} quedó dado de alta.`);
    } catch (err) { avisar(err.message, true); }
  };
  document.querySelectorAll('#content tr[data-email]').forEach(tr => {
    const email = tr.dataset.email;
    const g = tr.querySelector('.usr-guardar');
    if (g) g.onclick = async () => {
      g.disabled = true;
      try { await guardar(email, tr.querySelector('.usr-rol').value, tr.querySelector('.usr-admin').checked); await recargar(); avisar(`Se guardó el acceso de ${email}.`); }
      catch (err) { g.disabled = false; avisar(err.message, true); }
    };
    const q = tr.querySelector('.usr-quitar');
    if (q) q.onclick = async () => {
      if (!confirm(`¿Quitar el acceso de ${email} al CRM?`)) return;
      q.disabled = true;
      try {
        const { error } = await supabase.rpc('quitar_usuario_crm', { p_email: email });
        if (error) throw error;
        await recargar(); avisar(`${email} ya no tiene acceso.`);
      } catch (err) { q.disabled = false; avisar(err.message, true); }
    };
  });
}
