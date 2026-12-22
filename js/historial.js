/* ---------- Historial ---------- */
function renderHistorial(){
  const wrap = document.getElementById('historial-list');
  // Conserva qué partidos estaban desplegados al repintar (guardar, sustituir, etc.)
  const abiertos = new Set([...wrap.querySelectorAll('.partido-card[data-id] .p-body.open')].map(el => el.closest('.partido-card').dataset.id));
  wrap.innerHTML = '';
  wrap.removeAttribute('aria-busy');
  if(partidos.length === 0 && estadoCarga === 'error'){
    pintarErrorCarga(wrap, async ()=>{ await Promise.all([cargarDesdeSupabase(), cargarJugadoresCatalogo()]); renderHistorial(); });
    return;
  }
  if(partidos.length === 0){
    wrap.innerHTML = `<div class="empty"><strong>Todavía no hay partidos</strong><span class="solo-editor">Añade el primero desde la pestaña "Nuevo".</span></div>`;
    return;
  }
  partidos.forEach(p=>{
    const card = document.createElement('div');
    card.className = 'card partido-card';
    card.dataset.id = p.id;
    const fechaFmt = new Date(p.fecha + 'T00:00:00').toLocaleDateString('es-ES', {weekday:'long', day:'numeric', month:'long', ...(p.fecha.slice(0,4) !== String(new Date().getFullYear()) ? {year:'numeric'} : {})});
    const nVersiones = p.alineaciones.length;

    const tieneTexto = !!(p.convocatoria.texto && p.convocatoria.texto.trim());
    const tieneImagen = p.alineaciones.some(a => a.imagen_url);
    const tieneJugadores = p.alineaciones.some(a => a.jugadores && a.jugadores.length);
    const tieneResultado = p.resultado.golesAzul !== null && p.resultado.golesRojo !== null;
    const tieneIncidencias = !!(p.incidencias && p.incidencias.trim());

    const {golesAzul: gA, golesRojo: gR} = p.resultado;
    const dato = (ok, texto) => `<span class="badge ${ok?'ok':'off'}">${texto}</span>`;
    card.innerHTML = `
      <button type="button" class="p-head" aria-expanded="false" aria-controls="cuerpo-${escapeHtml(p.id)}">
        <span class="fecha">${fechaFmt}</span>
        <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7"/></svg>
        ${tieneResultado
          ? `<span class="p-marcador">${puntoCamiseta(camisetaDe(p,'azul'))}<span class="${gA<gR?'pierde':''}">${gA}</span><span class="sep">–</span><span class="${gR<gA?'pierde':''}">${gR}</span>${puntoCamiseta(camisetaDe(p,'rojo'))}</span>`
          : '<span class="p-marcador sin">Sin resultado</span>'}
        ${tieneIncidencias ? '<span class="p-datos"><span class="badge aviso">Con incidencias</span></span>' : ''}
        <span class="p-datos solo-editor">
          <span class="badges">${dato(tieneTexto,'texto')}${dato(tieneImagen,'foto')}${dato(tieneJugadores,'jugadores')}${dato(tieneResultado,'resultado')}<span>${nVersiones} ${nVersiones===1?'versión':'versiones'}</span></span>
        </span>
      </button>
      <div class="p-body" id="cuerpo-${escapeHtml(p.id)}"></div>`;
    const head = card.querySelector('.p-head');
    const body = card.querySelector('.p-body');
    const abrir = (si)=>{
      body.classList.toggle('open', si);
      card.classList.toggle('abierta', si);
      head.setAttribute('aria-expanded', String(si));
    };
    if(abiertos.has(p.id)) abrir(true);
    head.addEventListener('click', ()=>{
      const antes = head.getBoundingClientRect().top;
      abrir(!body.classList.contains('open'));
      // al ocupar todo el ancho la tarjeta puede bajar de fila: se mantiene bajo el dedo
      window.scrollBy(0, head.getBoundingClientRect().top - antes);
    });

    /* 1) Foto de la alineación: una sola vez por foto distinta. Las versiones
          creadas por sustitución reutilizan la misma imagen, no se repite. */
    const urlsVistas = [];
    [...p.alineaciones].sort((a,b)=>a.version-b.version).forEach(a=>{
      if(a.imagen_url && !urlsVistas.some(u => u.url === a.imagen_url)) urlsVistas.push({url:a.imagen_url, version:a.version});
    });
    if(urlsVistas.length){
      const secImg = document.createElement('div');
      secImg.className = 'sec sec-foto';
      body.classList.add('con-foto');
      urlsVistas.forEach(u=>{
        const img = document.createElement('img');
        img.className = 'version-img';
        img.loading = 'lazy';
        img.src = u.url;
        img.alt = `Alineación (foto de v${u.version})`;
        secImg.appendChild(img);
        if(urlsVistas.length > 1){
          const cap = document.createElement('div');
          cap.className = 'nota';
          cap.textContent = `Foto de la v${u.version}`;
          secImg.appendChild(cap);
        }
      });
      body.appendChild(secImg);
    }

    const col = document.createElement('div'); // junto a la foto en pantallas anchas
    col.className = 'p-col';
    body.appendChild(col);

    /* 2) Convocatoria */
    const secConv = document.createElement('div');
    secConv.className = 'sec';
    secConv.innerHTML = '<h4 class="sec-titulo">Convocatoria</h4>';
    const convWrap = document.createElement('div');
    secConv.appendChild(convWrap);
    col.appendChild(secConv);
    pintarConvocatoria(convWrap, p);

    /* 3) Resultado + goles + tarjetas + minutos, todo junto para que cuadre */
    const secRes = document.createElement('div');
    secRes.className = 'sec';
    secRes.innerHTML = '<h4 class="sec-titulo">Resultado y goles</h4>';
    const resWrap = document.createElement('div');
    secRes.appendChild(resWrap);
    col.appendChild(secRes);
    pintarResultadoYGoles(resWrap, p);

    /* 4) Incidencias */
    const secInc = document.createElement('div');
    secInc.className = 'sec';
    secInc.innerHTML = '<h4 class="sec-titulo">Incidencias</h4>';
    const incWrap = document.createElement('div');
    secInc.appendChild(incWrap);
    col.appendChild(secInc);
    pintarIncidencias(incWrap, p);

    /* 5) Versiones de la alineación y sustituciones (la vigente, desplegada) */
    const secVer = document.createElement('div');
    secVer.className = 'sec';
    secVer.innerHTML = '<h4 class="sec-titulo">Alineaciones y sustituciones</h4>';
    [...p.alineaciones].sort((a,b)=>b.version-a.version).forEach(a=>{
      const det = document.createElement('details');
      det.className = 'ver';
      det.open = !!a.valida;

      const nCambios = (a.cambios_respecto_anterior || []).length;
      const sum = document.createElement('summary');
      sum.innerHTML = `<span class="version-tag ${a.valida?'valid':'invalid'}">v${a.version} ${a.valida?'vigente':'sustituida'}</span>
        <span class="resumen">${a.jugadores.length} jugadores${nCambios ? ` · ${nCambios} ${nCambios===1?'sustitución':'sustituciones'}` : ''}</span>`;
      det.appendChild(sum);

      const vBody = document.createElement('div');
      vBody.className = 'ver-body';
      det.appendChild(vBody);

      const zonaCambios = document.createElement('div');
      vBody.appendChild(zonaCambios);
      pintarCambiosVersion(zonaCambios, a, p);

      const zonaJugadores = document.createElement('div');
      vBody.appendChild(zonaJugadores);
      pintarJugadoresVersion(zonaJugadores, a, p);

      const btnBorrarVersion = document.createElement('button');
      btnBorrarVersion.className = 'ghost peligro solo-editor';
      btnBorrarVersion.textContent = 'Eliminar versión';
      btnBorrarVersion.addEventListener('click', ()=> eliminarVersion(p, a));
      vBody.appendChild(btnBorrarVersion);

      secVer.appendChild(det);
    });
    col.appendChild(secVer);

    const btnBorrarDia = document.createElement('button');
    btnBorrarDia.className = 'secondary peligro solo-editor';
    btnBorrarDia.textContent = 'Eliminar este día completo';
    btnBorrarDia.addEventListener('click', ()=> eliminarDia(p));
    col.appendChild(btnBorrarDia);

    wrap.appendChild(card);
  });
}

/* Resumen de cuadre: goles apuntados a jugadores de cada equipo vs. marcador */
function calcularCuadre(datos, golesAzul, golesRojo){
  const suma = {azul:0, rojo:0};
  datos.forEach(d => { if(d.equipo === 'azul' || d.equipo === 'rojo') suma[d.equipo] += (d.goles||0); });
  const esperado = {azul: golesAzul, rojo: golesRojo};
  return ['azul','rojo'].map(eq => {
    const exp = esperado[eq];
    const ok = exp !== null && exp !== undefined && suma[eq] === exp;
    return {equipo: eq, suma: suma[eq], esperado: exp, ok};
  });
}
function textoCuadre(c, p){
  const punto = (CAMISETAS[camisetaDe(p, c.equipo)] || CAMISETAS[c.equipo]).emoji;
  if(c.esperado === null || c.esperado === undefined) return `${punto} ${c.suma} goles apuntados (sin marcador)`;
  if(c.ok) return `${punto} ${c.suma}/${c.esperado} ✓`;
  const dif = c.esperado - c.suma;
  return `${punto} ${c.suma}/${c.esperado} ⚠ ${dif > 0 ? `faltan ${dif}` : `sobran ${-dif}`}`;
}

function pintarResultadoYGoles(contenedor, p){
  contenedor.innerHTML = '';
  const tieneResultado = p.resultado.golesAzul !== null && p.resultado.golesRojo !== null;
  const datos = estadisticasEfectivasPartido(p);

  const linea = document.createElement('div');
  linea.innerHTML = tieneResultado
    ? `<div class="marcador-chip">${puntoCamiseta(camisetaDe(p,'azul'))}${p.resultado.golesAzul} – ${p.resultado.golesRojo}${puntoCamiseta(camisetaDe(p,'rojo'))}</div>`
    : `<span class="vacio">Sin resultado todavía</span>`;
  contenedor.appendChild(linea);

  if(tieneResultado || datos.some(d => d.goles > 0)){
    const cuadre = document.createElement('div');
    cuadre.className = 'cuadre';
    calcularCuadre(datos, p.resultado.golesAzul, p.resultado.golesRojo).forEach(c=>{
      const sp = document.createElement('span');
      sp.className = 'ck ' + (c.ok ? 'ok' : 'warn');
      sp.textContent = textoCuadre(c, p);
      cuadre.appendChild(sp);
    });
    contenedor.appendChild(cuadre);
  }

  const resumen = document.createElement('div');
  contenedor.appendChild(resumen);
  pintarEstadisticasPartido(resumen, p);

  const btnEditar = document.createElement('button');
  btnEditar.className = 'ghost solo-editor';
  btnEditar.textContent = 'Editar resultado, goles, tarjetas y minutos';
  btnEditar.addEventListener('click', ()=> entrarModoEdicionStats(contenedor, p));
  contenedor.appendChild(btnEditar);
}

function pintarIncidencias(contenedor, p){
  contenedor.innerHTML = '';
  const texto = (p.incidencias || '').trim();
  if(texto){
    const d = document.createElement('div');
    d.className = 'incid-text';
    d.textContent = texto;
    contenedor.appendChild(d);
  } else {
    const v = document.createElement('div');
    v.className = 'vacio';
    v.textContent = 'Sin incidencias.';
    contenedor.appendChild(v);
  }
  const nota = document.createElement('div');
  nota.className = 'nota solo-editor';
  nota.textContent = texto ? 'Aparece también en la página del libro.' : 'Si rellenas este campo, aparecerá en la página del libro.';
  contenedor.appendChild(nota);

  const btnEditar = document.createElement('button');
  btnEditar.className = 'ghost solo-editor';
  btnEditar.textContent = texto ? 'Editar incidencias' : 'Añadir incidencias';
  btnEditar.addEventListener('click', ()=>{
    contenedor.innerHTML = '';
    const textarea = document.createElement('textarea');
    textarea.placeholder = 'Lesiones, retrasos, discusiones, anécdotas del partido...';
    textarea.value = p.incidencias || '';
    contenedor.appendChild(textarea);
    const acciones = document.createElement('div');
    acciones.className = 'version-actions';
    const btnGuardar = document.createElement('button');
    btnGuardar.className = 'principal';
    btnGuardar.textContent = 'Guardar';
    btnGuardar.addEventListener('click', async ()=>{
      if(!supabaseListo()) return;
      btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando...';
      const nuevo = textarea.value.trim();
      const { error } = await supabaseClient.from('fjm_partidos').update({incidencias: nuevo || null}).eq('id', p.id);
      if(error){ console.error(error); toast('Error guardando las incidencias'); btnGuardar.disabled = false; btnGuardar.textContent = 'Guardar'; return; }
      await cargarDesdeSupabase();
      toast('Incidencias guardadas ✅');
      renderHistorial();
    });
    const btnCancelar = document.createElement('button');
    btnCancelar.textContent = 'Cancelar';
    btnCancelar.addEventListener('click', ()=> pintarIncidencias(contenedor, p));
    acciones.appendChild(btnGuardar);
    acciones.appendChild(btnCancelar);
    contenedor.appendChild(acciones);
    textarea.focus();
  });
  contenedor.appendChild(btnEditar);
}

function pintarConvocatoria(contenedor, p){
  contenedor.innerHTML = '';
  const convDiv = document.createElement('div');
  const largoTexto = (p.convocatoria.texto || '').trim().length;
  convDiv.className = 'conv-text' + (largoTexto === 0 ? ' sin' : (largoTexto > 220 ? ' larga' : ''));
  convDiv.textContent = p.convocatoria.texto || '(sin texto de convocatoria)';
  contenedor.appendChild(convDiv);

  const btnEditar = document.createElement('button');
  btnEditar.className = 'ghost solo-editor';
  btnEditar.textContent = 'Editar convocatoria';
  btnEditar.addEventListener('click', ()=>{
    contenedor.innerHTML = '';
    const textarea = document.createElement('textarea');
    textarea.value = p.convocatoria.texto || '';
    contenedor.appendChild(textarea);
    const acciones = document.createElement('div');
    acciones.className = 'version-actions';
    const btnGuardar = document.createElement('button');
    btnGuardar.className = 'principal';
    btnGuardar.textContent = 'Guardar';
    btnGuardar.addEventListener('click', async ()=>{
      if(!supabaseListo()) return;
      btnGuardar.disabled = true; btnGuardar.textContent = 'Guardando...';
      const { error } = await supabaseClient.from('fjm_partidos').update({convocatoria_texto: textarea.value.trim()}).eq('id', p.id);
      if(error){ console.error(error); toast('Error guardando la convocatoria'); btnGuardar.disabled = false; btnGuardar.textContent = 'Guardar'; return; }
      p.convocatoria.texto = textarea.value.trim();
      await cargarDesdeSupabase();
      toast('Convocatoria actualizada ✅');
      const pFresco = partidos.find(x=>x.id===p.id) || p;
      pintarConvocatoria(contenedor, pFresco);
    });
    const btnCancelar = document.createElement('button');
    btnCancelar.textContent = 'Cancelar';
    btnCancelar.addEventListener('click', ()=> pintarConvocatoria(contenedor, p));
    acciones.appendChild(btnGuardar);
    acciones.appendChild(btnCancelar);
    contenedor.appendChild(acciones);
  });
  contenedor.appendChild(btnEditar);
}

function extraerPathStorage(url){
  if(!url) return null;
  const marcador = '/storage/v1/object/public/fjm-alineaciones/';
  const idx = url.indexOf(marcador);
  return idx === -1 ? null : url.slice(idx + marcador.length);
}

async function eliminarVersion(p, a){
  if(!confirm(`¿Eliminar la versión v${a.version} del ${p.fecha}? Esta acción no se puede deshacer.`)) return;
  if(!supabaseListo()) return;
  // La foto se comparte entre versiones creadas por sustitución: solo se borra
  // del almacenamiento si ninguna otra versión la sigue usando.
  const ruta = extraerPathStorage(a.imagen_url);
  const compartida = p.alineaciones.some(x => x.id !== a.id && x.imagen_url === a.imagen_url);
  if(ruta && !compartida) await supabaseClient.storage.from('fjm-alineaciones').remove([ruta]);
  const { error } = await supabaseClient.from('fjm_alineaciones').delete().eq('id', a.id);
  if(error){ console.error(error); toast('Error eliminando la versión'); return; }
  await cargarDesdeSupabase();
  toast('Versión eliminada');
  renderHistorial();
}

async function eliminarDia(p){
  if(!confirm(`¿Eliminar TODO el partido del ${p.fecha}, incluidas todas sus versiones de alineación? Esta acción no se puede deshacer.`)) return;
  if(!supabaseListo()) return;
  const rutas = [...new Set(p.alineaciones.map(a => extraerPathStorage(a.imagen_url)).filter(Boolean))];
  if(rutas.length) await supabaseClient.storage.from('fjm-alineaciones').remove(rutas);
  const { error } = await supabaseClient.from('fjm_partidos').delete().eq('id', p.id);
  if(error){ console.error(error); toast('Error eliminando el partido'); return; }
  await cargarDesdeSupabase();
  toast('Día eliminado');
  renderHistorial();
}

/* ---------- Estadísticas ---------- */
/* ---------- Edición y reprocesado de una versión del historial ---------- */
function agruparPorEquipo(jugadores){
  const mapa = new Map();
  (jugadores||[]).forEach(j=>{
    const key = j.equipo || 'otro';
    if(!mapa.has(key)) mapa.set(key, []);
    mapa.get(key).push({nombre:j.nombre, posicion:j.posicion, jugador_id:j.jugador_id || null});
  });
  if(mapa.size === 0){ mapa.set('azul', []); mapa.set('rojo', []); }
  return {equipos: [...mapa.entries()].map(([color, jugadores])=>({color, jugadores}))};
}

function pintarJugadoresVersion(contenedor, alineacion, partido){
  contenedor.innerHTML = '';

  const chips = document.createElement('div');
  chips.className = 'roster-mini';
  alineacion.jugadores.forEach(j=>{
    const c = document.createElement('span');
    c.className = 'chip';
    c.textContent = etiquetaDeAparicion(j);
    chips.appendChild(c);
  });
  contenedor.appendChild(chips);

  const acciones = document.createElement('div');
  acciones.className = 'version-actions solo-editor';
  if(alineacion.valida && partido){
    const btnSustitucion = document.createElement('button');
    btnSustitucion.type = 'button';
    btnSustitucion.textContent = 'Sustitución';
    btnSustitucion.addEventListener('click', ()=> iniciarSustitucion(contenedor, alineacion, partido));
    acciones.appendChild(btnSustitucion);
  }
  const btnEditar = document.createElement('button');
  btnEditar.type = 'button';
  btnEditar.textContent = 'Editar jugadores';
  acciones.appendChild(btnEditar);
  if(alineacion.imagen_url){
    const btnReprocesar = document.createElement('button');
    btnReprocesar.type = 'button';
    btnReprocesar.textContent = 'Reprocesar con IA';
    btnReprocesar.addEventListener('click', ()=> reprocesarVersion(contenedor, alineacion, btnReprocesar, partido));
    acciones.appendChild(btnReprocesar);
  }
  contenedor.appendChild(acciones);

  btnEditar.addEventListener('click', ()=> entrarModoEdicion(contenedor, alineacion, agruparPorEquipo(alineacion.jugadores), partido));
}

/* ---------- Editor genérico de sustituciones (pares "sale" -> "entra") ----------
   Se usa tanto para registrar una sustitución nueva como para corregir a
   posteriori la lista de cambios ya guardada de una versión. "Sale" es
   siempre un seleccionable (solo puede ser alguien que estuviera en el campo
   en ese punto de la cadena); "entra" es un autocomplete sobre el catálogo
   de jugadores que también permite dar de alta a alguien nuevo. Soporta
   varias filas encadenadas (p.ej. Guiem -> Dani R. y luego Dani R. -> Iván
   rayo) para que una doble sustitución quede bien reflejada. */
function crearEditorSustituciones({rosterBase, filasIniciales, textoAviso, textoGuardar, onGuardar, onCancelar}){
  const wrap = document.createElement('div');

  if(textoAviso){
    const aviso = document.createElement('p');
    aviso.className = 'nota';
    aviso.textContent = textoAviso;
    wrap.appendChild(aviso);
  }

  const filas = (filasIniciales && filasIniciales.length ? filasIniciales : [{}]).map(f => ({
    saleNombre: f.jugador_baja || '',
    entraNombre: f.jugador_entra || ''
  }));

  const editor = document.createElement('div');
  editor.className = 'sub-editor';
  wrap.appendChild(editor);

  // Roster resultante tras aplicar en orden las filas 0..i-1 (para que cada
  // fila solo ofrezca como "sale" a quien sigue en el campo en ese punto).
  function rosterHastaFila(i){
    const roster = rosterBase.map(j => ({...j}));
    for(let k=0; k<i; k++){
      const f = filas[k];
      if(!f.saleNombre || !f.entraNombre) continue;
      const idx = roster.findIndex(j => j.nombre === f.saleNombre);
      if(idx !== -1) roster[idx] = {...roster[idx], nombre: f.entraNombre, jugador_id: null};
    }
    return roster;
  }

  function render(){
    editor.innerHTML = '';
    filas.forEach((fila, i)=>{
      const row = document.createElement('div');
      row.className = 'sub-editor-row';

      const disponibles = rosterHastaFila(i);
      const selectSale = document.createElement('select');
      const optVacia = document.createElement('option');
      optVacia.value = '';
      optVacia.textContent = 'Elige quién sale...';
      selectSale.appendChild(optVacia);
      disponibles.forEach(j=>{
        const opt = document.createElement('option');
        opt.value = j.nombre;
        opt.textContent = j.nombre;
        if(j.nombre === fila.saleNombre) opt.selected = true;
        selectSale.appendChild(opt);
      });
      if(fila.saleNombre && !disponibles.some(j=>j.nombre===fila.saleNombre)){
        const opt = document.createElement('option');
        opt.value = fila.saleNombre;
        opt.textContent = `${fila.saleNombre} (ya no está en el campo)`;
        opt.selected = true;
        selectSale.appendChild(opt);
      }
      selectSale.addEventListener('change', ()=>{ fila.saleNombre = selectSale.value; render(); });
      row.appendChild(selectSale);

      const arrow = document.createElement('span');
      arrow.className = 'arrow';
      arrow.textContent = '→';
      row.appendChild(arrow);

      const comboEntra = crearComboboxJugador({
        valorInicial: fila.entraNombre,
        placeholder: 'Quién entra',
        onChange: (valor)=>{ fila.entraNombre = valor; }
      });
      row.appendChild(comboEntra);

      if(filas.length > 1){
        const btnQuitar = document.createElement('button');
        btnQuitar.type = 'button';
        btnQuitar.className = 'rm';
        btnQuitar.title = 'Quitar sustitución';
        btnQuitar.textContent = '✕';
        btnQuitar.addEventListener('click', ()=>{ filas.splice(i,1); render(); });
        row.appendChild(btnQuitar);
      }

      editor.appendChild(row);
    });

    const btnAnadir = document.createElement('button');
    btnAnadir.type = 'button';
    btnAnadir.className = 'ghost';
    btnAnadir.textContent = '+ Añadir sustitución';
    btnAnadir.addEventListener('click', ()=>{ filas.push({saleNombre:'', entraNombre:''}); render(); });
    editor.appendChild(btnAnadir);
  }
  render();

  const acciones = document.createElement('div');
  acciones.className = 'version-actions';
  const btnGuardar = document.createElement('button');
  btnGuardar.className = 'principal';
  btnGuardar.type = 'button';
  btnGuardar.textContent = textoGuardar || 'Guardar';
  btnGuardar.addEventListener('click', async ()=>{
    const filasValidas = filas.filter(f => f.saleNombre && f.entraNombre && f.saleNombre.trim() && f.entraNombre.trim());
    if(filasValidas.length === 0){
      toast('Elige al menos una sustitución completa (quién sale y quién entra)');
      return;
    }
    btnGuardar.disabled = true;
    btnGuardar.textContent = 'Guardando...';
    try{
      const rosterFinal = rosterHastaFila(filas.length);
      await onGuardar(filasValidas, rosterFinal);
    } finally {
      btnGuardar.disabled = false;
      btnGuardar.textContent = textoGuardar || 'Guardar';
    }
  });
  const btnCancelar = document.createElement('button');
  btnCancelar.type = 'button';
  btnCancelar.textContent = 'Cancelar';
  btnCancelar.addEventListener('click', onCancelar);
  acciones.appendChild(btnGuardar);
  acciones.appendChild(btnCancelar);
  wrap.appendChild(acciones);

  return wrap;
}

/* ---------- Registrar una sustitución nueva: crea una nueva versión reutilizando la misma imagen ---------- */
function iniciarSustitucion(contenedor, alineacion, partido){
  contenedor.innerHTML = '';
  const rosterBase = alineacion.jugadores.map(j=>({...j}));
  const editorEl = crearEditorSustituciones({
    rosterBase,
    filasIniciales: [],
    textoAviso: 'Elige quién causa baja y quién entra en su lugar (antes del partido, no es un cambio en juego: quien sale queda a 0 minutos y quien entra a 60). Al guardar se creará una nueva versión con la misma foto, y esta quedará marcada como sustituida.',
    textoGuardar: 'Guardar sustitución',
    onGuardar: (filasValidas, rosterFinal) => guardarSustitucion(alineacion, partido, filasValidas, rosterFinal),
    onCancelar: ()=> pintarJugadoresVersion(contenedor, alineacion, partido)
  });
  contenedor.appendChild(editorEl);
}

async function guardarSustitucion(alineacion, partido, filasValidas, rosterFinal){
  if(!supabaseListo()) return;

  const nuevaVersion = Math.max(...partido.alineaciones.map(a=>a.version), 0) + 1;
  const alineacionId = `${partido.fecha}-v${nuevaVersion}`;

  // Reutiliza la misma imagen_url que la versión de origen. El trigger de la
  // tabla "alineaciones" invalida automáticamente la versión anterior vigente.
  const { error: errAlineacion } = await supabaseClient.from('fjm_alineaciones').insert({
    id: alineacionId,
    partido_id: partido.fecha,
    version: nuevaVersion,
    valida: true,
    fecha_mensaje: new Date().toISOString(),
    imagen_url: alineacion.imagen_url
  });
  if(errAlineacion){ console.error(errAlineacion); toast('Error guardando la sustitución'); return; }

  if(rosterFinal.length){
    await resolverIdsJugadores(rosterFinal);
    const { error: errJug } = await supabaseClient.from('fjm_jugadores_alineacion').insert(
      rosterFinal.map(j => ({alineacion_id: alineacionId, nombre: j.nombre, posicion: j.posicion, equipo: j.equipo, jugador_id: j.jugador_id || null}))
    );
    if(errJug) console.error(errJug);
  }

  const { error: errCambios } = await supabaseClient.from('fjm_cambios').insert(
    filasValidas.map(f => ({alineacion_id: alineacionId, jugador_baja: f.saleNombre, jugador_entra: f.entraNombre}))
  );
  if(errCambios) console.error(errCambios);

  await cargarDesdeSupabase();
  toast('Sustitución registrada ✅');
  renderHistorial();
}

/* ---------- Corregir a posteriori la lista de sustituciones de una versión ---------- */
function pintarCambiosVersion(contenedor, alineacion, partido){
  contenedor.innerHTML = '';
  const anterior = partido.alineaciones.find(x => x.version === alineacion.version - 1);

  if(alineacion.cambios_respecto_anterior && alineacion.cambios_respecto_anterior.length){
    const diffBox = document.createElement('div');
    diffBox.className = 'diff-box';
    alineacion.cambios_respecto_anterior.forEach(c=>{
      diffBox.innerHTML += `<div class="sub-row"><span class="out">${escapeHtml(c.jugador_baja)}</span><span class="arrow">→</span><span class="in">${c.jugador_entra ? escapeHtml(c.jugador_entra) : '(sin sustituto)'}</span></div>`;
    });
    contenedor.appendChild(diffBox);
  }

  if(anterior){
    const btnEditar = document.createElement('button');
    btnEditar.className = 'ghost solo-editor';
    btnEditar.type = 'button';
    btnEditar.textContent = 'Editar sustituciones';
    btnEditar.addEventListener('click', ()=> editarCambiosVersion(contenedor, alineacion, anterior, partido));
    contenedor.appendChild(btnEditar);
  }
}

function editarCambiosVersion(contenedor, alineacion, anterior, partido){
  contenedor.innerHTML = '';
  const rosterBase = anterior.jugadores.map(j=>({...j}));
  const editorEl = crearEditorSustituciones({
    rosterBase,
    filasIniciales: alineacion.cambios_respecto_anterior || [],
    textoAviso: `Corrige las sustituciones registradas entre la v${anterior.version} y la v${alineacion.version}. Al guardar se recalcula la plantilla de esta versión a partir de la v${anterior.version} aplicando estas sustituciones en orden (útil para dobles sustituciones encadenadas).`,
    textoGuardar: 'Guardar sustituciones',
    onGuardar: (filasValidas, rosterFinal) => guardarEdicionCambios(contenedor, alineacion, partido, filasValidas, rosterFinal),
    onCancelar: ()=> pintarCambiosVersion(contenedor, alineacion, partido)
  });
  contenedor.appendChild(editorEl);
}

async function guardarEdicionCambios(contenedor, alineacion, partido, filasValidas, rosterFinal){
  if(!supabaseListo()) return;

  await supabaseClient.from('fjm_jugadores_alineacion').delete().eq('alineacion_id', alineacion.id);
  if(rosterFinal.length){
    await resolverIdsJugadores(rosterFinal);
    const { error: errJug } = await supabaseClient.from('fjm_jugadores_alineacion').insert(
      rosterFinal.map(j => ({alineacion_id: alineacion.id, nombre: j.nombre, posicion: j.posicion, equipo: j.equipo, jugador_id: j.jugador_id || null}))
    );
    if(errJug){ console.error(errJug); toast('Error guardando la plantilla corregida'); return; }
  }

  await supabaseClient.from('fjm_cambios').delete().eq('alineacion_id', alineacion.id);
  if(filasValidas.length){
    const { error: errCambios } = await supabaseClient.from('fjm_cambios').insert(
      filasValidas.map(f => ({alineacion_id: alineacion.id, jugador_baja: f.saleNombre, jugador_entra: f.entraNombre}))
    );
    if(errCambios){ console.error(errCambios); toast('Error guardando las sustituciones'); return; }
  }

  await cargarDesdeSupabase();
  toast('Sustituciones corregidas ✅');
  renderHistorial();
}

function entrarModoEdicion(contenedor, alineacion, data, partido){
  contenedor.innerHTML = '';
  data.equipos.forEach(e => { if(!e.camiseta) e.camiseta = camisetaDe(partido, e.color); });
  const editor = document.createElement('div');
  editor.className = 'roster';
  contenedor.appendChild(editor);
  crearEditorEquiposHistorial(data, editor);

  const acciones = document.createElement('div');
  acciones.className = 'version-actions';
  const btnGuardar = document.createElement('button');
  btnGuardar.className = 'principal';
  btnGuardar.type = 'button';
  btnGuardar.textContent = 'Guardar cambios';
  btnGuardar.addEventListener('click', ()=> guardarJugadoresVersion(contenedor, alineacion, data, btnGuardar, partido));
  const btnCancelar = document.createElement('button');
  btnCancelar.type = 'button';
  btnCancelar.textContent = 'Cancelar';
  btnCancelar.addEventListener('click', ()=> pintarJugadoresVersion(contenedor, alineacion, partido));
  acciones.appendChild(btnGuardar);
  acciones.appendChild(btnCancelar);
  contenedor.appendChild(acciones);
}

function crearEditorEquiposHistorial(data, contenedor){
  contenedor.innerHTML = '';
  data.equipos.forEach(equipo=>{
    const block = document.createElement('div');
    block.className = 'team-block';
    block.innerHTML = `<div class="team-head">${puntoCamiseta(equipo.camiseta)}<span>Equipo ${escapeHtml(nombreCamiseta(equipo.camiseta))}</span></div>
      <div class="prows"></div>
      <button class="ghost" type="button">+ Añadir jugador</button>`;
    contenedor.appendChild(block);
    if(equipo.color === 'azul' || equipo.color === 'rojo'){
      block.querySelector('.team-head').appendChild(crearSelectorCamiseta(equipo.camiseta, v => { equipo.camiseta = v; crearEditorEquiposHistorial(data, contenedor); }));
    }
    const rowsWrap = block.querySelector('.prows');
    equipo.jugadores.forEach((j, ji)=>{
      const row = document.createElement('div');
      row.className = 'prow';

      const {combo, sel: selBBDD} = crearControlesJugadorBBDD(j);
      row.appendChild(combo);

      const selectEl = document.createElement('select');
  selectEl.setAttribute('aria-label', 'Posición');
      selectEl.innerHTML = `
          <option value="portero" ${j.posicion==='portero'?'selected':''}>Portero</option>
          <option value="defensa" ${j.posicion==='defensa'?'selected':''}>Defensa</option>
          <option value="medio" ${j.posicion==='medio'?'selected':''}>Medio</option>
          <option value="delantero" ${j.posicion==='delantero'?'selected':''}>Delantero</option>`;
      selectEl.addEventListener('change', ()=> j.posicion = selectEl.value);
      row.appendChild(selectEl);

      const btnEl = document.createElement('button');
      btnEl.type = 'button';
      btnEl.title = 'Quitar'; btnEl.setAttribute('aria-label', 'Quitar jugador');
      btnEl.textContent = '✕';
      btnEl.addEventListener('click', ()=>{
        equipo.jugadores.splice(ji, 1);
        crearEditorEquiposHistorial(data, contenedor);
      });
      row.appendChild(btnEl);
      row.appendChild(selBBDD);

      rowsWrap.appendChild(row);
    });
    block.querySelector('button.ghost').addEventListener('click', ()=>{
      equipo.jugadores.push({nombre:'', posicion:'medio'});
      crearEditorEquiposHistorial(data, contenedor);
    });
  });
}

async function guardarJugadoresVersion(contenedor, alineacion, data, btnGuardar, partido){
  if(!supabaseListo()) return;
  btnGuardar.disabled = true;
  btnGuardar.textContent = 'Guardando...';

  const jugadoresPlano = data.equipos.flatMap(e =>
    e.jugadores.filter(j=>j.nombre.trim()).map(j => ({nombre:j.nombre.trim(), posicion:j.posicion, equipo:e.color, jugador_id:j.jugador_id || null}))
  );
  await resolverIdsJugadores(jugadoresPlano);

  await supabaseClient.from('fjm_jugadores_alineacion').delete().eq('alineacion_id', alineacion.id);
  if(jugadoresPlano.length){
    const { error } = await supabaseClient.from('fjm_jugadores_alineacion').insert(
      jugadoresPlano.map(j => ({alineacion_id: alineacion.id, nombre: j.nombre, posicion: j.posicion, equipo: j.equipo, jugador_id: j.jugador_id || null}))
    );
    if(error){ console.error(error); toast('Error guardando los cambios'); btnGuardar.disabled = false; btnGuardar.textContent = 'Guardar cambios'; return; }
  }

  const colores = coloresDeEquipos(data);
  const cambiaColor = !!partido && ['azul','rojo'].some(eq => colores[eq] && colores[eq] !== camisetaDe(partido, eq));
  if(cambiaColor){
    const { error } = await supabaseClient.from('fjm_partidos')
      .update({color_azul: colores.azul || camisetaDe(partido,'azul'), color_rojo: colores.rojo || camisetaDe(partido,'rojo')}).eq('id', partido.id);
    if(error){ console.error(error); toast('Error guardando el color de las camisetas'); btnGuardar.disabled = false; btnGuardar.textContent = 'Guardar cambios'; return; }
  }

  alineacion.jugadores = jugadoresPlano;
  await cargarDesdeSupabase();
  toast('Jugadores actualizados ✅');
  if(cambiaColor) renderHistorial(); // el color sale también en el marcador y los goles
  else pintarJugadoresVersion(contenedor, alineacion, partido);
}

async function reprocesarVersion(contenedor, alineacion, btnReprocesar, partido){
  btnReprocesar.disabled = true;
  btnReprocesar.textContent = 'Leyendo imagen...';
  const status = document.createElement('div');
  status.className = 'version-status';
  status.innerHTML = '<div class="spinner"></div> Consultando a la IA...';
  contenedor.appendChild(status);

  try{
    const parsed = normalizarEquipos(await llamarExtraccion({image_url: alineacion.imagen_url}), partido && partido.colores);
    toast('Nueva lectura lista, revisa antes de guardar');
    entrarModoEdicion(contenedor, alineacion, parsed, partido);
  }catch(err){
    console.error(err);
    toast('No se pudo reprocesar la imagen');
    pintarJugadoresVersion(contenedor, alineacion, partido);
  }
}
