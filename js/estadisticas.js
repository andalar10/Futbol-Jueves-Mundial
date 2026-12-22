/* ---------- Editor de estadísticas de jugadores (minutos/goles/tarjetas) ---------- */
function pintarEstadisticasPartido(contenedor, partido){
  contenedor.innerHTML = '';
  const datos = estadisticasEfectivasPartido(partido);

  const goleadores = datos.filter(d => d.goles > 0).sort((a,b)=>b.goles-a.goles);
  const conTarjeta = datos.filter(d => d.tarjetaAmarilla || d.tarjetaRoja);

  const resumen = document.createElement('div');
  resumen.className = 'roster-mini';
  if(datos.length === 0){
    resumen.innerHTML = '<span class="vacio">Sin jugadores registrados todavía.</span>';
  } else {
    goleadores.forEach(g=>{
      const c = document.createElement('span');
      c.className = 'chip';
      c.textContent = `⚽ ${g.etiqueta}${g.goles>1?` (${g.goles})`:''}`;
      resumen.appendChild(c);
    });
    conTarjeta.forEach(g=>{
      const c = document.createElement('span');
      c.className = 'chip';
      c.textContent = `${g.tarjetaRoja?'🟥':'🟨'} ${g.etiqueta}`;
      resumen.appendChild(c);
    });
    if(goleadores.length === 0 && conTarjeta.length === 0){
      const c = document.createElement('span');
      c.className = 'chip';
      c.textContent = 'Sin goles ni tarjetas registrados';
      resumen.appendChild(c);
    }
  }
  contenedor.appendChild(resumen);
}

/* Editor unificado: marcador + goles/tarjetas/minutos por jugador, agrupado por
   equipo, con el cuadre goles-de-jugadores vs marcador actualizado en vivo. */
function entrarModoEdicionStats(contenedor, partido){
  contenedor.innerHTML = '';
  const datos = estadisticasEfectivasPartido(partido);
  const filas = datos.map(d => ({...d})); // copia editable
  const marcador = {azul: partido.resultado.golesAzul, rojo: partido.resultado.golesRojo};
  const colores = {azul: camisetaDe(partido,'azul'), rojo: camisetaDe(partido,'rojo')};
  const cabeceras = {}; // equipo -> elementos que muestran su camiseta

  const nota = document.createElement('p');
  nota.className = 'nota';
  nota.textContent = "Los minutos se calculan solos según las sustituciones registradas (partido a 60'); puedes ajustarlos a mano.";
  contenedor.appendChild(nota);

  // Marcador
  const fila = document.createElement('div');
  fila.className = 'marcador-input';
  fila.innerHTML = `
    <span data-eq="azul" style="display:contents">${puntoCamiseta(colores.azul)}</span>
    <input type="number" min="0" inputmode="numeric" aria-label="Goles del equipo ${escapeHtml(nombreCamiseta(colores.azul))}" value="${marcador.azul ?? ''}" placeholder="–">
    <span class="marcador-guion">–</span>
    <input type="number" min="0" inputmode="numeric" aria-label="Goles del equipo ${escapeHtml(nombreCamiseta(colores.rojo))}" value="${marcador.rojo ?? ''}" placeholder="–">
    <span data-eq="rojo" style="display:contents">${puntoCamiseta(colores.rojo)}</span>`;
  contenedor.appendChild(fila);

  // Camisetas de ese día
  const filaCam = document.createElement('div');
  filaCam.className = 'camisetas-row';
  filaCam.append('Camisetas:');
  ['azul','rojo'].forEach((eq, i)=>{
    if(i) filaCam.append('contra');
    filaCam.appendChild(crearSelectorCamiseta(colores[eq], v => {
      colores[eq] = v;
      fila.querySelector(`[data-eq="${eq}"]`).innerHTML = puntoCamiseta(v);
      if(cabeceras[eq]) cabeceras[eq].innerHTML = cabeceraEquipo(eq);
      refrescar();
    }));
  });
  contenedor.appendChild(filaCam);
  const cabeceraEquipo = (eq) => `${puntoCamiseta(colores[eq])}<span class="nombre">Equipo ${escapeHtml(nombreCamiseta(colores[eq]))}</span>`;
  const [inAzul, inRojo] = fila.querySelectorAll('input');

  const checks = {}; // equipo -> elemento de cuadre
  const barraCuadre = document.createElement('div'); // el mismo cuadre, siempre a la vista junto a Guardar
  barraCuadre.className = 'cuadre';
  const refrescar = ()=>{
    barraCuadre.innerHTML = '';
    calcularCuadre(filas, marcador.azul, marcador.rojo).forEach(c=>{
      const enBarra = document.createElement('span');
      enBarra.className = 'ck ' + (c.ok ? 'ok' : 'warn');
      enBarra.textContent = textoCuadre(c, {colores});
      barraCuadre.appendChild(enBarra);
      const el = checks[c.equipo];
      if(!el) return;
      el.className = 'ck ' + (c.ok ? 'ok' : 'warn');
      el.textContent = `Goles ${c.suma}/${c.esperado ?? '–'} ${c.ok ? '✓' : (c.esperado === null || c.esperado === undefined ? '' : '⚠')}`;
    });
  };
  const leer = (el) => el.value !== '' ? Math.max(0, parseInt(el.value, 10) || 0) : null;
  inAzul.addEventListener('input', ()=>{ marcador.azul = leer(inAzul); refrescar(); });
  inRojo.addEventListener('input', ()=>{ marcador.rojo = leer(inRojo); refrescar(); });

  if(filas.length === 0){
    const vacio = document.createElement('p');
    vacio.className = 'vacio';
    vacio.textContent = 'No hay jugadores en ninguna versión de este partido todavía: solo puedes guardar el marcador.';
    contenedor.appendChild(vacio);
  }

  const grupos = [
    {equipo:'azul'},
    {equipo:'rojo'}
  ];
  const otros = filas.filter(f => f.equipo !== 'azul' && f.equipo !== 'rojo');
  if(otros.length) grupos.push({equipo:'otro'});

  grupos.forEach(g=>{
    const delGrupo = filas.filter(f => g.equipo === 'otro' ? (f.equipo !== 'azul' && f.equipo !== 'rojo') : f.equipo === g.equipo);
    if(!delGrupo.length) return;
    const head = document.createElement('div');
    head.className = 'stat-team-head';
    const rotulo = document.createElement('span');
    rotulo.style.display = 'contents';
    rotulo.innerHTML = g.equipo === 'otro' ? '<span class="dot other"></span><span class="nombre">Sin equipo</span>' : cabeceraEquipo(g.equipo);
    head.appendChild(rotulo);
    if(g.equipo !== 'otro'){
      cabeceras[g.equipo] = rotulo;
      const ck = document.createElement('span');
      ck.className = 'ck';
      checks[g.equipo] = ck;
      head.appendChild(ck);
    }
    contenedor.appendChild(head);

    // Orden: los que juegan primero, las bajas al final
    [...delGrupo].sort((a,b)=> (a.esBaja - b.esBaja)).forEach(f=>{
      const row = document.createElement('div');
      row.className = 'sg-row' + (f.esBaja ? ' baja' : '');

      const nombre = document.createElement('div');
      nombre.className = 'sg-name';
      nombre.innerHTML = `${escapeHtml(f.etiqueta)}${f.esBaja ? '<small>baja / sustituido</small>' : (f.posicion ? `<small>${escapeHtml(f.posicion)}</small>` : '')}`;
      row.appendChild(nombre);

      const zona = (clase, ...hijos)=>{ const d = document.createElement('div'); d.className = clase; d.append(...hijos); return d; };

      const inMin = document.createElement('input');
      inMin.type = 'number'; inMin.min = '0'; inMin.max = '60'; inMin.value = f.minutosJugados; inMin.title = 'Minutos jugados'; inMin.inputMode = 'numeric'; inMin.setAttribute('aria-label', 'Minutos de ' + f.etiqueta);
      inMin.addEventListener('input', ()=> f.minutosJugados = Math.min(60, Math.max(0, parseInt(inMin.value||'0',10) || 0)));
      const unit = document.createElement('span'); unit.className = 'unit'; unit.textContent = 'min';

      const menos = document.createElement('button');
      menos.type = 'button'; menos.className = 'step'; menos.textContent = '−'; menos.title = 'Quitar un gol a ' + f.etiqueta; menos.setAttribute('aria-label', menos.title);
      const num = document.createElement('span');
      num.className = 'goles' + (f.goles ? ' con' : ''); num.textContent = f.goles; num.setAttribute('aria-live', 'polite');
      const mas = document.createElement('button');
      mas.type = 'button'; mas.className = 'step'; mas.textContent = '+'; mas.title = 'Añadir un gol a ' + f.etiqueta; mas.setAttribute('aria-label', mas.title);
      const cambiarGoles = (delta)=>{
        f.goles = Math.max(0, (f.goles||0) + delta);
        num.textContent = f.goles;
        num.classList.toggle('con', f.goles > 0);
        refrescar();
      };
      menos.addEventListener('click', ()=> cambiarGoles(-1));
      mas.addEventListener('click', ()=> cambiarGoles(1));

      const tAm = document.createElement('button');
      tAm.type = 'button'; tAm.className = 'tj am' + (f.tarjetaAmarilla ? ' on' : ''); tAm.title = 'Amarilla'; tAm.setAttribute('aria-label', 'Amarilla a ' + f.etiqueta); tAm.setAttribute('aria-pressed', String(!!f.tarjetaAmarilla));
      tAm.addEventListener('click', ()=>{ f.tarjetaAmarilla = !f.tarjetaAmarilla; tAm.classList.toggle('on', f.tarjetaAmarilla); tAm.setAttribute('aria-pressed', String(f.tarjetaAmarilla)); });
      const tRo = document.createElement('button');
      tRo.type = 'button'; tRo.className = 'tj ro' + (f.tarjetaRoja ? ' on' : ''); tRo.title = 'Roja'; tRo.setAttribute('aria-label', 'Roja a ' + f.etiqueta); tRo.setAttribute('aria-pressed', String(!!f.tarjetaRoja));
      tRo.addEventListener('click', ()=>{ f.tarjetaRoja = !f.tarjetaRoja; tRo.classList.toggle('on', f.tarjetaRoja); tRo.setAttribute('aria-pressed', String(f.tarjetaRoja)); });

      row.append(zona('sg-goles', menos, num, mas), zona('sg-min', inMin, unit), zona('sg-tj', tAm, tRo));
      contenedor.appendChild(row);
    });
  });
  refrescar();

  const acciones = document.createElement('div');
  acciones.className = 'version-actions';
  const btnGuardar = document.createElement('button');
  btnGuardar.className = 'principal';
  btnGuardar.textContent = 'Guardar';
  btnGuardar.addEventListener('click', ()=> guardarEstadisticasPartido(contenedor, partido, filas, marcador, colores, btnGuardar));
  const btnCancelar = document.createElement('button');
  btnCancelar.textContent = 'Cancelar';
  btnCancelar.addEventListener('click', ()=> pintarResultadoYGoles(contenedor, partido));
  acciones.appendChild(btnGuardar);
  acciones.appendChild(btnCancelar);
  const barra = document.createElement('div');
  barra.className = 'barra-guardar';
  barra.append(barraCuadre, acciones);
  contenedor.appendChild(barra);
}

async function guardarEstadisticasPartido(contenedor, partido, filas, marcador, colores, btnGuardar){
  if(!supabaseListo()) return;
  btnGuardar.disabled = true;
  btnGuardar.textContent = 'Guardando...';
  const restaurarBoton = ()=>{ btnGuardar.disabled = false; btnGuardar.textContent = 'Guardar'; };

  const { error: errRes } = await supabaseClient.from('fjm_partidos')
    .update({goles_azul: marcador.azul, goles_rojo: marcador.rojo, color_azul: colores.azul, color_rojo: colores.rojo}).eq('id', partido.id);
  if(errRes){ console.error(errRes); toast('Error guardando el resultado'); restaurarBoton(); return; }

  // Se reemplazan las filas del partido (la identidad es jugador_id, no el
  // nombre). Si la inserción falla se restauran las filas anteriores.
  const previas = (partido.estadisticas || []).map(e => ({
    partido_id: partido.id, jugador: e.jugador, jugador_id: e.jugador_id || null,
    minutos_jugados: e.minutosJugados, goles: e.goles,
    tarjeta_amarilla: e.tarjetaAmarilla, tarjeta_roja: e.tarjetaRoja
  }));
  const nuevas = filas.map(f => ({
    partido_id: partido.id,
    jugador: f.nombre,
    jugador_id: f.jugador_id || null,
    minutos_jugados: f.minutosJugados,
    goles: f.goles || 0,
    tarjeta_amarilla: !!f.tarjetaAmarilla,
    tarjeta_roja: !!f.tarjetaRoja
  }));

  const { error: errDel } = await supabaseClient.from('fjm_estadisticas_partido_jugador').delete().eq('partido_id', partido.id);
  if(errDel){ console.error(errDel); toast('Error guardando las estadísticas'); restaurarBoton(); return; }
  if(nuevas.length){
    const { error: errIns } = await supabaseClient.from('fjm_estadisticas_partido_jugador').insert(nuevas);
    if(errIns){
      console.error(errIns);
      if(previas.length) await supabaseClient.from('fjm_estadisticas_partido_jugador').insert(previas);
      toast('Error guardando las estadísticas (se han conservado las anteriores)');
      restaurarBoton();
      return;
    }
  }

  await cargarDesdeSupabase();
  toast('Resultado y estadísticas guardados ✅');
  renderHistorial();
}

/* Clasificación: líder destacado, empates con el mismo puesto y los 10 primeros a la vista */
function pintarRanking(el, filas, textoVacio){
  if(!filas.length){ el.innerHTML = `<p class="vacio">${textoVacio}</p>`; return; }
  const primero = filas[0].orden;
  let puesto = 0;
  const html = filas.map((f, i)=>{
    if(i === 0 || f.orden !== filas[i-1].orden) puesto = i + 1;
    return `<div class="stat-row${i === 0 && !(filas[1] && filas[1].orden === primero) ? ' lider' : ''}"><span class="pos">${puesto}</span><span class="nombre">${escapeHtml(f.nombre)}</span><span class="n">${f.texto ?? f.orden}</span></div>`;
  });
  const TOPE = 10;
  el.innerHTML = html.slice(0, TOPE).join('');
  if(html.length > TOPE){
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ghost'; btn.textContent = `Ver los ${html.length}`;
    btn.addEventListener('click', ()=>{ el.innerHTML = html.join(''); });
    el.appendChild(btn);
  }
}

function renderStats(){
  const fallo = estadoCarga === 'error' && partidos.length === 0;
  document.getElementById('stats-rejilla').hidden = fallo;
  document.getElementById('stats-error').innerHTML = '';
  if(fallo){
    pintarErrorCarga(document.getElementById('stats-error'), async ()=>{ await cargarDesdeSupabase(); renderStats(); });
    return;
  }
  const bajasCount = {};
  const altasCount = {};
  partidos.forEach(p=>{
    p.alineaciones.forEach(a=>{
      (a.cambios_respecto_anterior||[]).forEach(c=>{
        bajasCount[c.jugador_baja] = (bajasCount[c.jugador_baja]||0) + 1;
        if(c.jugador_entra) altasCount[c.jugador_entra] = (altasCount[c.jugador_entra]||0) + 1;
      });
    });
  });

  const bajasEl = document.getElementById('stats-bajas');
  const altasEl = document.getElementById('stats-altas');
  const ordenar = (cuenta) => Object.entries(cuenta).sort((a,b)=>b[1]-a[1]).map(([nombre, n]) => ({nombre, orden:n}));
  pintarRanking(bajasEl, ordenar(bajasCount), 'Aún no se han registrado bajas.');
  pintarRanking(altasEl, ordenar(altasCount), 'Aún no hay sustituciones registradas.');

  renderStatsJugadores();
}

async function renderStatsJugadores(){
  const jugadosEl = document.getElementById('stats-jugados');
  const victoriasEl = document.getElementById('stats-victorias');

  if(!supabaseListo()){
    jugadosEl.innerHTML = '<p class="vacio">Sin conexión a la base de datos.</p>';
    victoriasEl.innerHTML = '';
    return;
  }

  jugadosEl.innerHTML = '<p class="vacio">Cargando...</p>';
  victoriasEl.innerHTML = '';

  const { data, error } = await supabaseClient.from('fjm_estadisticas_jugadores').select('*');
  if(error){
    console.error(error);
    jugadosEl.innerHTML = '<p class="vacio">Error al cargar las estadísticas.</p>';
    await renderStatsGolesTarjetas();
    return;
  }

  if(!data || data.length === 0){
    jugadosEl.innerHTML = '<p class="vacio">Aún no hay partidos con alineación vigente guardados.</p>';
    victoriasEl.innerHTML = '<p class="vacio">Aún no hay resultados registrados.</p>';
    await renderStatsGolesTarjetas();
    return;
  }

  const por = (campo) => data.filter(j => j[campo] > 0).sort((a,b)=> b[campo] - a[campo]).map(j => ({nombre:j.nombre, orden:j[campo]}));
  pintarRanking(jugadosEl, por('partidos_jugados'), 'Aún no hay partidos con alineación vigente guardados.');
  pintarRanking(victoriasEl, por('victorias'), 'Aún no hay resultados registrados.');

  await renderStatsGolesTarjetas();
}

async function renderStatsGolesTarjetas(){
  const goleadoresEl = document.getElementById('stats-goleadores');
  const tarjetasEl = document.getElementById('stats-tarjetas');
  goleadoresEl.innerHTML = '<p class="vacio">Cargando...</p>';
  tarjetasEl.innerHTML = '';

  const { data, error } = await supabaseClient.from('fjm_estadisticas_goles_tarjetas').select('*');
  if(error){
    console.error(error);
    goleadoresEl.innerHTML = '<p class="vacio">Error al cargar las estadísticas.</p>';
    return;
  }
  if(!data || data.length === 0){
    goleadoresEl.innerHTML = '<p class="vacio">Aún no hay goles registrados. Edítalos desde el Historial.</p>';
    tarjetasEl.innerHTML = '<p class="vacio">Aún no hay tarjetas registradas.</p>';
    return;
  }

  const conGoles = data.filter(j => j.goles_totales > 0).sort((a,b)=> b.goles_totales - a.goles_totales);
  pintarRanking(goleadoresEl, conGoles.map(j => ({nombre:j.jugador, orden:j.goles_totales})), 'Aún no hay goles registrados. Edítalos desde el Historial.');

  const conTarjetas = data.filter(j => j.amarillas > 0 || j.rojas > 0).sort((a,b)=> (b.amarillas+b.rojas) - (a.amarillas+a.rojas));
  pintarRanking(tarjetasEl, conTarjetas.map(j => ({nombre:j.jugador, orden:j.amarillas+j.rojas,
    texto:`${j.amarillas ? `🟨${j.amarillas} `:''}${j.rojas ? `🟥${j.rojas}`:''}`})), 'Aún no hay tarjetas registradas.');
}
