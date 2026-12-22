/* ---------- Vista Jugadores: BBDD con nombre + alias + partidos de cada uno ---------- */
let jugAbiertos = new Set(); // ids de jugadores desplegados (se conserva al repintar)

function claveParecido(j){
  const k = normalizarTexto(j.nombre_display).replace(/[^a-z0-9]/g,'');
  return k || j.nombre_display.trim();
}

// jugador_id -> [{p, d}] con todos los partidos en los que aparece (en cualquier versión)
function aparicionesPorJugador(){
  const mapa = {};
  partidos.forEach(p=>{
    estadisticasEfectivasPartido(p).forEach(d=>{
      if(!d.jugador_id) return;
      (mapa[d.jugador_id] = mapa[d.jugador_id] || []).push({p, d});
    });
  });
  Object.values(mapa).forEach(l => l.sort((a,b)=> a.p.fecha < b.p.fecha ? 1 : -1));
  return mapa;
}

function fechaCorta(f){
  return new Date(f + 'T00:00:00').toLocaleDateString('es-ES', {day:'2-digit', month:'short', year:'2-digit'});
}

function textoResultadoParaEquipo(p, equipo){
  const a = p.resultado.golesAzul, r = p.resultado.golesRojo;
  if(a === null || r === null) return 'sin resultado';
  const propios = equipo === 'azul' ? a : (equipo === 'rojo' ? r : null);
  if(propios === null) return `${a}–${r}`;
  const rival = equipo === 'azul' ? r : a;
  const res = propios > rival ? 'Victoria' : (propios < rival ? 'Derrota' : 'Empate');
  return `${res} ${a}–${r}`;
}

// Cambia, en UN partido, todas las apariciones de `origen` por `destino`
// (alineaciones de todas las versiones, estadísticas y nombres en sustituciones).
async function reasignarJugadorEnPartido(p, origen, destino){
  const alineacionesAfectadas = p.alineaciones.filter(a => a.jugadores.some(j => j.jugador_id === origen.id));
  if(p.alineaciones.some(a => a.jugadores.some(j => j.jugador_id === origen.id) && a.jugadores.some(j => j.jugador_id === destino.id))){
    return `En el partido del ${p.fecha} aparecen a la vez ${etiquetaJugador(origen)} y ${etiquetaJugador(destino)} en una misma alineación: no pueden ser la misma persona.`;
  }
  const estOrigen = (p.estadisticas || []).some(e => e.jugador_id === origen.id);
  const estDestino = (p.estadisticas || []).some(e => e.jugador_id === destino.id);
  if(estOrigen && estDestino){
    return `En el partido del ${p.fecha} los dos tienen estadísticas propias (goles/tarjetas): revísalo en el Historial antes de unirlos.`;
  }
  const ids = alineacionesAfectadas.map(a => a.id);
  if(ids.length){
    const { error } = await supabaseClient.from('fjm_jugadores_alineacion')
      .update({jugador_id: destino.id, nombre: destino.nombre_display})
      .in('alineacion_id', ids).eq('jugador_id', origen.id);
    if(error){ console.error(error); return 'Error actualizando las alineaciones.'; }
    if(origen.nombre_display.trim() !== destino.nombre_display.trim()){
      // las sustituciones guardan el nombre como texto: se mantiene coherente
      await supabaseClient.from('fjm_cambios').update({jugador_baja: destino.nombre_display}).in('alineacion_id', ids).eq('jugador_baja', origen.nombre_display);
      await supabaseClient.from('fjm_cambios').update({jugador_entra: destino.nombre_display}).in('alineacion_id', ids).eq('jugador_entra', origen.nombre_display);
    }
  }
  if(estOrigen){
    const { error } = await supabaseClient.from('fjm_estadisticas_partido_jugador')
      .update({jugador_id: destino.id, jugador: destino.nombre_display})
      .eq('partido_id', p.id).eq('jugador_id', origen.id);
    if(error){ console.error(error); return 'Error actualizando las estadísticas.'; }
  }
  return null;
}

async function refrescarVistaJugadores(){
  await cargarDesdeSupabase();
  await cargarJugadoresCatalogo();
  renderJugadoresBBDD();
}

async function unificarJugadores(origen, destino, apariciones){
  if(!supabaseListo()) return;
  if(!confirm(`¿Unificar "${etiquetaJugador(origen)}" con "${etiquetaJugador(destino)}"?\n\nTodos sus partidos (${apariciones.length}) pasarán a "${etiquetaJugador(destino)}" y "${etiquetaJugador(origen)}" se eliminará de la base de datos.`)) return;
  for(const {p} of apariciones){
    const err = await reasignarJugadorEnPartido(p, origen, destino);
    if(err){ alert(err + '\n\nLa unificación se ha detenido; los partidos ya movidos se quedan con el jugador de destino.'); await refrescarVistaJugadores(); return; }
  }
  const { error } = await supabaseClient.from('fjm_jugadores').delete().eq('id', origen.id);
  if(error){ console.error(error); toast('Partidos movidos, pero no se pudo borrar el jugador sobrante'); }
  else toast('Jugadores unificados ✅');
  jugAbiertos.delete(origen.id);
  jugAbiertos.add(destino.id);
  await refrescarVistaJugadores();
}

function renderJugadoresBBDD(){
  const wrap = document.getElementById('jugadores-list');
  wrap.innerHTML = '';
  const apar = aparicionesPorJugador();
  const filtro = normalizarTexto(document.getElementById('jug-filtro').value);
  const soloDup = document.getElementById('jug-solo-dup').checked;

  const grupos = {};
  jugadoresCatalogo.forEach(j => { const k = claveParecido(j); (grupos[k] = grupos[k] || []).push(j); });
  const parecidosDe = (j) => (grupos[claveParecido(j)] || []).filter(x => x.id !== j.id);

  const lista = jugadoresCatalogo.filter(j => {
    if(soloDup && parecidosDe(j).length === 0) return false;
    if(!filtro) return true;
    return normalizarTexto(j.nombre_display).includes(filtro) || normalizarTexto(j.alias).includes(filtro);
  });
  if(lista.length === 0){
    if(jugadoresCatalogo.length === 0 && estadoCarga === 'error') pintarErrorCarga(wrap, async ()=>{ await cargarDesdeSupabase(); await cargarJugadoresCatalogo(); renderJugadoresBBDD(); });
    else wrap.innerHTML = `<p class="vacio">${jugadoresCatalogo.length ? 'Ningún jugador coincide.' : 'Todavía no hay jugadores.'}</p>`;
    return;
  }

  lista.forEach(j=>{
    const misApar = apar[j.id] || [];
    const parecidos = parecidosDe(j);

    const det = document.createElement('details');
    det.className = 'jug-card' + (parecidos.length ? ' dup' : '');
    det.open = jugAbiertos.has(j.id);
    det.addEventListener('toggle', ()=>{ if(det.open) jugAbiertos.add(j.id); else jugAbiertos.delete(j.id); });

    const sum = document.createElement('summary');
    sum.innerHTML = `<span class="nom">${escapeHtml(j.nombre_display)}${j.alias && j.alias.trim() ? ` <small>(${escapeHtml(j.alias.trim())})</small>` : ''}${j.activo === false ? ' <small>· inactivo</small>' : ''}</span>
      ${parecidos.length ? '<span class="dupchip">¿repetido?</span>' : ''}
      <span class="cnt">${misApar.length} partido${misApar.length!==1?'s':''}</span>`;
    det.appendChild(sum);

    const cuerpo = document.createElement('div');
    cuerpo.className = 'jug-det';
    det.appendChild(cuerpo);

    // --- Datos básicos
    const edit = document.createElement('div');
    edit.className = 'edit-line solo-editor';
    const inNombre = document.createElement('input');
    inNombre.type = 'text'; inNombre.value = j.nombre_display; inNombre.placeholder = 'Nombre';
    const inAlias = document.createElement('input');
    inAlias.type = 'text'; inAlias.value = j.alias || ''; inAlias.placeholder = parecidos.length ? 'Alias (para distinguirlo)' : 'Alias (opcional)';
    const lblActivo = document.createElement('label');
    lblActivo.className = 'opcion';
    const chk = document.createElement('input');
    chk.type = 'checkbox'; chk.checked = j.activo !== false;
    lblActivo.appendChild(chk); lblActivo.appendChild(document.createTextNode('Activo'));
    const btnGuardar = document.createElement('button');
    btnGuardar.type = 'button'; btnGuardar.textContent = 'Guardar';
    btnGuardar.addEventListener('click', async ()=>{
      const nombre = inNombre.value.trim();
      const alias = inAlias.value.trim();
      if(!nombre){ toast('El nombre no puede estar vacío'); return; }
      btnGuardar.disabled = true;
      const { error } = await supabaseClient.from('fjm_jugadores')
        .update({nombre_display: nombre, alias: alias || null, activo: chk.checked}).eq('id', j.id);
      btnGuardar.disabled = false;
      if(error){ console.error(error); toast(error.code === '23505' ? 'Ya existe un jugador con ese nombre y alias' : 'Error guardando el jugador'); return; }
      toast('Jugador guardado ✅');
      await refrescarVistaJugadores();
    });
    const btnBorrar = document.createElement('button');
    btnBorrar.type = 'button'; btnBorrar.className = 'peligro'; btnBorrar.textContent = 'Borrar';
    btnBorrar.title = misApar.length > 0 ? 'Tiene partidos: unifícalo con otro o desactívalo' : 'Borrar jugador';
    btnBorrar.disabled = misApar.length > 0;
    btnBorrar.addEventListener('click', async ()=>{
      if(!confirm(`¿Borrar a ${etiquetaJugador(j)} de la BBDD?`)) return;
      const { error } = await supabaseClient.from('fjm_jugadores').delete().eq('id', j.id);
      if(error){ console.error(error); toast('No se pudo borrar'); return; }
      await refrescarVistaJugadores();
    });
    edit.append(inNombre, inAlias, lblActivo, btnGuardar, btnBorrar);
    cuerpo.appendChild(edit);

    // --- Unificar con otro jugador (son la misma persona)
    const otros = jugadoresCatalogo.filter(x => x.id !== j.id)
      .sort((a,b)=> (parecidos.includes(b) - parecidos.includes(a)) || a.nombre_display.localeCompare(b.nombre_display));
    if(otros.length){
      const uni = document.createElement('div');
      uni.className = 'edit-line solo-editor';
      const lbl = document.createElement('span');
      lbl.className = 'unit';
      lbl.textContent = 'Es la misma persona que:';
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', 'Es la misma persona que');
      sel.innerHTML = '<option value="">— elegir —</option>' + otros.map(x => `<option value="${x.id}">${escapeHtml(etiquetaJugador(x))}${parecidos.includes(x) ? ' ★' : ''} · ${(apar[x.id]||[]).length} part.</option>`).join('');
      const btnUni = document.createElement('button');
      btnUni.type = 'button'; btnUni.textContent = 'Unificar';
      btnUni.addEventListener('click', ()=>{
        const destino = jugadoresCatalogo.find(x => x.id === sel.value);
        if(!destino){ toast('Elige con quién unificarlo'); return; }
        unificarJugadores(j, destino, misApar);
      });
      uni.append(lbl, sel, btnUni);
      cuerpo.appendChild(uni);
    }

    // --- Separar: crear un homónimo con alias
    const sep = document.createElement('div');
    sep.className = 'edit-line solo-editor';
    const inAliasNuevo = document.createElement('input');
    inAliasNuevo.type = 'text'; inAliasNuevo.placeholder = `Alias de otro "${j.nombre_display}" distinto`;
    const btnSep = document.createElement('button');
    btnSep.type = 'button'; btnSep.textContent = 'Crear otro con ese nombre';
    btnSep.addEventListener('click', async ()=>{
      const alias = inAliasNuevo.value.trim();
      if(!alias){ toast('Escribe el alias que lo distingue'); return; }
      const { data, error } = await supabaseClient.from('fjm_jugadores').insert({nombre_display: j.nombre_display, alias}).select().single();
      if(error){ console.error(error); toast(error.code === '23505' ? 'Ya existe un jugador con ese nombre y alias' : 'Error creando el jugador'); return; }
      toast(`Creado ${etiquetaJugador(data)} ✅ Ahora asigna a cada partido el que toca`);
      jugAbiertos.add(j.id);
      await refrescarVistaJugadores();
    });
    sep.append(inAliasNuevo, btnSep);
    cuerpo.appendChild(sep);

    // --- Partidos en los que aparece (reasignables uno a uno)
    const tit = document.createElement('div');
    tit.className = 'sec-titulo';
    tit.textContent = `Partidos (${misApar.length})` + (esEditor ? ' — elige a quién corresponde cada uno' : '');
    cuerpo.appendChild(tit);
    if(misApar.length === 0){
      const v = document.createElement('div');
      v.className = 'vacio';
      v.textContent = 'Todavía no aparece en ningún partido.';
      cuerpo.appendChild(v);
    }
    const opcionesAsignar = [...jugadoresCatalogo].sort((a,b)=>
      (claveParecido(b) === claveParecido(j)) - (claveParecido(a) === claveParecido(j)) || a.nombre_display.localeCompare(b.nombre_display));
    misApar.forEach(({p, d})=>{
      const r = document.createElement('div');
      r.className = 'app-row';
      r.innerHTML = `<span class="fecha">${fechaCorta(p.fecha)}</span>${puntoCamiseta(camisetaDe(p, d.equipo))}
        <span class="res">${escapeHtml(textoResultadoParaEquipo(p, d.equipo))}${d.goles ? ` · ⚽ ${d.goles}` : ''}${d.esBaja ? ' · baja' : ''}</span>`;
      const sel = document.createElement('select');
      sel.className = 'solo-editor';
      sel.title = 'Jugador de la BBDD al que corresponde este partido';
      sel.innerHTML = opcionesAsignar.map(x => `<option value="${x.id}" ${x.id === j.id ? 'selected' : ''}>${escapeHtml(etiquetaJugador(x))}</option>`).join('');
      sel.addEventListener('change', async ()=>{
        const destino = jugadoresCatalogo.find(x => x.id === sel.value);
        if(!destino || destino.id === j.id) return;
        sel.disabled = true;
        const err = await reasignarJugadorEnPartido(p, j, destino);
        if(err){ alert(err); sel.value = j.id; sel.disabled = false; return; }
        toast(`Partido del ${fechaCorta(p.fecha)} asignado a ${etiquetaJugador(destino)} ✅`);
        jugAbiertos.add(j.id);
        await refrescarVistaJugadores();
      });
      r.appendChild(sel);
      cuerpo.appendChild(r);
    });

    wrap.appendChild(det);
  });
}

document.getElementById('jug-filtro').addEventListener('input', renderJugadoresBBDD);
document.getElementById('jug-solo-dup').addEventListener('change', renderJugadoresBBDD);

document.getElementById('jug-nuevo-btn').addEventListener('click', async ()=>{
  if(!supabaseListo()) return;
  const inN = document.getElementById('jug-nuevo-nombre');
  const inA = document.getElementById('jug-nuevo-alias');
  const nombre = inN.value.trim();
  const alias = inA.value.trim();
  if(!nombre){ toast('Escribe el nombre'); return; }
  const { error } = await supabaseClient.from('fjm_jugadores').insert({nombre_display: nombre, alias: alias || null});
  if(error){ console.error(error); toast(error.code === '23505' ? 'Ya existe un jugador con ese nombre y alias' : 'Error creando el jugador'); return; }
  inN.value = ''; inA.value = '';
  toast('Jugador añadido ✅');
  await cargarJugadoresCatalogo();
  renderJugadoresBBDD();
});
