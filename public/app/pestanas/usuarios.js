// Pestaña Usuarios (solo administradores; reglas en db/030): alta, cambio de rol, baja y últimos cambios. Módulo nativo (PR 9, parte 1).
// wireUsuarios recibe `recargar` (volver a dibujar): nunca importa main.js.
// Cuando los accesos se administran desde Taquion Gluon (db/077: usuarios_crm() devuelve central.manda), la pestaña es de solo lectura:
// la base rechaza cualquier alta, cambio o baja hecho acá, así que no se ofrece ninguno.
import { esc, fmtFecha } from '../util/formato.js';
import { supabase } from '../datos/cliente.js';
import { state } from '../nucleo/estado.js';
import { ROL_LABEL } from '../nucleo/roles.js';

export const VERBO_AUDITORIA = { alta:'dio de alta a', cambio:'cambió el acceso de', baja:'quitó a' };
export const AVISO_GLUON = 'Los accesos al CRM se administran desde Taquion Gluon';
const QUE_VE_CADA_ROL = '<b>Marketing</b> ve y edita todo; <b>General</b> ve Overview y Control_Comunidades con conteos, sin plata ni datos personales, y solo lee.';
// La última consulta a Gluon falló y después no hubo ninguna que anduviera.
const gluonSinResponder = (c) => !!c.ultimo_error_en && !(Date.parse(c.ultima_respuesta_en) >= Date.parse(c.ultimo_error_en));
function renderUsuariosSoloLectura(usuarios, cambios, central, yo){
  const filas = usuarios.map(u => `<tr data-email="${esc(u.email)}">
      <td>${esc(u.email)}${u.fijo ? ' <span class="pill" title="Acceso de emergencia de Tecnología: no depende de Gluon y se cambia solo por SQL (db/030)">Fijo</span>' : ''}${u.email === yo ? ' <span class="pill">Vos</span>' : ''}</td>
      <td>${esc(ROL_LABEL[u.rol] || u.rol)}</td>
      <td>${u.admin ? 'Sí' : '—'}</td>
      <td class="mono">${fmtFecha(u.actualizado_en)} · ${esc(u.actualizado_por)}</td>
    </tr>`).join('');
  return `<div class="card"><h3>${AVISO_GLUON}</h3>
      <div class="sub">Quien lidera el área da, cambia y quita los accesos en Gluon; acá solo se ven. Esta lista se pone al día sola: cuando cada persona entra y en una revisión cada 15 minutos${central.ultima_reconciliacion_en ? ` (la última: ${fmtFecha(central.ultima_reconciliacion_en)})` : ''}. Quien recibió el acceso en Gluon aparece acá recién la primera vez que entra. ${QUE_VE_CADA_ROL} <b>Administrador</b> además ve esta pestaña.</div>
      ${gluonSinResponder(central) ? `<div class="sub" role="status" style="color:var(--danger); margin-top:8px">La última consulta a Gluon falló (${fmtFecha(central.ultimo_error_en)}). Mientras no responda no puede entrar nadie nuevo; quien ya está adentro sigue con el acceso que tenía.</div>` : ''}
    </div>
    <div class="card"><h3>Usuarios (${usuarios.length})</h3>
      <div class="sub">Los administradores fijos son el acceso de emergencia de Tecnología: no dependen de Gluon y solo se cambian por SQL.</div>
      <div class="tbl-wrap"><table><thead><tr><th>Email</th><th>Rol</th><th>Admin</th><th>Última modificación</th></tr></thead><tbody>${filas || '<tr class="empty-row"><td colspan="4">Sin usuarios</td></tr>'}</tbody></table></div>
    </div>
    <div class="card"><h3>Últimos cambios</h3><div class="sub">Altas, cambios y bajas, con quién los hizo. Nada se borra.</div>
      <ul style="margin:8px 0 0; padding-left:18px; display:grid; gap:4px; font-size:12px">${cambios}</ul>
    </div>`;
}
export function renderUsuarios(d){
  const usuarios = (d && d.usuarios) || [], auditoria = (d && d.auditoria) || [];
  const central = (d && d.central) || {};
  const yo = state.acceso.email;
  const cambios = auditoria.length
    ? auditoria.slice(0, 50).map(a => `<li>${fmtFecha(a.en)} · <b>${esc(a.por)}</b> ${VERBO_AUDITORIA[a.accion] || esc(a.accion)} <b>${esc(a.email)}</b>${a.accion === 'baja' ? '' : ` — ${esc(ROL_LABEL[a.rol] || a.rol)}${a.admin ? ' + administrador' : ''}`}</li>`).join('')
    : '<li>Sin cambios todavía.</li>';
  if (central.manda === true) return renderUsuariosSoloLectura(usuarios, cambios, central, yo);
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
  return `<div class="card"><h3>Dar de alta</h3>
      <div class="sub">Cuenta @taquion.com.ar. ${QUE_VE_CADA_ROL} <b>Administrador</b> además gestiona usuarios. Los cambios rigen en el siguiente pedido, sin volver a entrar.</div>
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
