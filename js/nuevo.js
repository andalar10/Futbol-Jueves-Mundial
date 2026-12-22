/* ---------- Subida de imagen + llamada a la API de Claude (visión) ---------- */
const filebtn = document.getElementById('filebtn');
const fInput = document.getElementById('f-imagen');
filebtn.addEventListener('click', ()=> fInput.click());

fInput.addEventListener('change', async (e)=>{
  const file = e.target.files[0];
  if(!file) return;

  document.getElementById('preview').src = URL.createObjectURL(file);
  document.getElementById('preview').style.display = 'block';
  document.getElementById('filebtn-label').textContent = file.name;

  const statusEl = document.getElementById('status');
  statusEl.style.display = 'flex';
  statusEl.innerHTML = '<div class="spinner"></div> Subiendo imagen...';

  try{
    const blob = await comprimirImagenBlob(file, 900, 0.75);
    const fecha = document.getElementById('f-fecha').value || 'sin-fecha';
    const ruta = `${fecha}/${Date.now()}.jpg`;
    if(!supabaseListo()) throw new Error('Sin conexión a Supabase');
    const { error: errSubida } = await supabaseClient.storage.from('fjm-alineaciones').upload(ruta, blob, {contentType:'image/jpeg', upsert:true});
    if(errSubida) throw errSubida;
    const { data: urlData } = supabaseClient.storage.from('fjm-alineaciones').getPublicUrl(ruta);
    imagenUrlPendiente = urlData.publicUrl;
    await extraerAlineacion({image_url: imagenUrlPendiente});
  }catch(err){
    console.error(err);
    statusEl.innerHTML = '⚠️ No se pudo subir la imagen. Añade los jugadores a mano abajo.';
    imagenUrlPendiente = null;
    extraccionActual = normalizarEquipos(null, (partidoDelFormulario() || {}).colores);
    renderRosterEditor(extraccionActual);
    actualizarBotonGuardar();
  }
});

function comprimirImagenBlob(file, maxWidth, calidad){
  return new Promise((resolve, reject)=>{
    const reader = new FileReader();
    reader.onload = (ev)=>{
      const img = new Image();
      img.onload = ()=>{
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo comprimir la imagen')), 'image/jpeg', calidad);
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function llamarExtraccion(payload){
  if(!supabaseListo()) throw new Error('Sin conexión a Supabase');
  const { data, error } = await supabaseClient.functions.invoke('fjm-extraer-alineacion', { body: payload });
  if(error) throw error;
  if(data && data.error) throw new Error(data.error);
  const textBlock = (data.content || []).find(b => b.type === 'text');
  if(!textBlock) throw new Error('Sin respuesta de texto');
  const clean = textBlock.text.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

async function extraerAlineacion(payload){
  const statusEl = document.getElementById('status');
  statusEl.style.display = 'flex';
  statusEl.innerHTML = '<div class="spinner"></div> Leyendo la alineación de la imagen...';
  document.getElementById('roster-editor').style.display = 'none';

  try{
    const parsed = normalizarEquipos(await llamarExtraccion(payload), (partidoDelFormulario() || {}).colores);
    extraccionActual = parsed;
    statusEl.innerHTML = '✅ Alineación leída. Revisa y corrige si hace falta.';
    renderRosterEditor(parsed);
  }catch(err){
    console.error(err);
    statusEl.innerHTML = '⚠️ No se pudo leer automáticamente. Añade los jugadores a mano abajo.';
    extraccionActual = normalizarEquipos(null, (partidoDelFormulario() || {}).colores);
    renderRosterEditor(extraccionActual);
  }
  actualizarBotonGuardar();
}

/* ---------- Editor de plantilla extraída ---------- */
function renderRosterEditor(data){
  const el = document.getElementById('roster-editor');
  el.style.display = 'block';
  el.innerHTML = '';
  pintarPuntosFormulario();
  data.equipos.forEach((equipo, ei)=>{
    const block = document.createElement('div');
    block.className = 'team-block';
    block.innerHTML = `<div class="team-head">${puntoCamiseta(equipo.camiseta)}<span>Equipo ${escapeHtml(nombreCamiseta(equipo.camiseta))}</span></div>
      <div class="prows" data-team="${ei}"></div>
      <button class="ghost" data-add="${ei}">+ Añadir jugador</button>`;
    el.appendChild(block);
    block.querySelector('.team-head').appendChild(crearSelectorCamiseta(equipo.camiseta, v => { equipo.camiseta = v; renderRosterEditor(data); }));
    const rowsWrap = block.querySelector('.prows');
    equipo.jugadores.forEach((j, ji)=> rowsWrap.appendChild(crearFilaJugador(ei, ji, j)));
    block.querySelector('[data-add]').addEventListener('click', ()=>{
      equipo.jugadores.push({nombre:'', posicion:'medio'});
      renderRosterEditor(data);
    });
  });
}

/* Controles de un jugador de alineación: texto del nombre (tal como sale en la
   foto, con autocomplete) + selector del jugador de la BBDD asociado. Al abrir
   preselecciona el jugador de la BBDD cuyo nombre coincide con el de la foto
   (si hay varios con el mismo nombre, el más habitual, marcado como ambiguo
   hasta que se confirme a mano). Muta `jugador`: {nombre, posicion, jugador_id}. */
function crearControlesJugadorBBDD(jugador){
  // si el id guardado ya no existe en la BBDD, se descarta
  if(jugador.jugador_id && !jugadoresCatalogo.some(j => j.id === jugador.jugador_id)) jugador.jugador_id = null;
  if(!jugador.jugador_id && (jugador.nombre||'').trim()){
    const sug = sugerirJugadorCatalogo(jugador.nombre);
    if(sug.jugador) jugador.jugador_id = sug.jugador.id;
  }

  const sel = document.createElement('select');
  sel.className = 'sel-bbdd';

  function opcion(valor, texto){
    const o = document.createElement('option');
    o.value = valor; o.textContent = texto;
    return o;
  }

  function pintar(){
    const nombre = (jugador.nombre||'').trim();
    const cands = candidatosCatalogoPorNombre(nombre);
    const idsCands = new Set(cands.map(j => j.id));
    sel.innerHTML = '';
    sel.appendChild(opcion('', nombre && cands.length === 0 ? '🆕 No está en la BBDD (se creará al guardar)' : '— Sin asignar —'));
    if(cands.length){
      const g = document.createElement('optgroup');
      g.label = `Coinciden con «${nombre}»`;
      cands.forEach(j => g.appendChild(opcion(j.id, etiquetaJugador(j))));
      sel.appendChild(g);
    }
    const otros = jugadoresCatalogo.filter(j => !idsCands.has(j.id) && (j.activo !== false || j.id === jugador.jugador_id));
    if(otros.length){
      const g = document.createElement('optgroup');
      g.label = 'Otros jugadores de la BBDD';
      otros.forEach(j => g.appendChild(opcion(j.id, etiquetaJugador(j))));
      sel.appendChild(g);
    }
    sel.value = jugador.jugador_id || '';
    const ambiguo = cands.length > 1 && !jugador._confirmado;
    sel.classList.toggle('sel-ambiguo', ambiguo);
    sel.classList.toggle('sel-sin', !jugador.jugador_id && nombre !== '' && cands.length > 0);
    sel.title = ambiguo ? 'Hay varios jugadores con este nombre: confirma cuál es' : 'Jugador de la BBDD asociado';
  }

  const combo = crearComboboxJugador({
    valorInicial: jugador.nombre,
    placeholder: 'Nombre',
    onChange: (valor, jugCatalogo)=>{
      jugador.nombre = valor;
      if(jugCatalogo){
        jugador.jugador_id = jugCatalogo.id;
        jugador._confirmado = true;
      } else {
        jugador._confirmado = false;
        jugador.jugador_id = sugerirJugadorCatalogo(valor).jugador?.id || null;
      }
      pintar();
    }
  });

  sel.addEventListener('change', ()=>{
    const id = sel.value;
    if(id){
      const j = jugadoresCatalogo.find(x => x.id === id);
      jugador.jugador_id = id;
      jugador._confirmado = true;
      if(j){ jugador.nombre = j.nombre_display; combo.setValue(j.nombre_display); }
    } else {
      jugador.jugador_id = null;
    }
    pintar();
  });

  pintar();
  return {combo, sel};
}

function crearFilaJugador(ei, ji, jugador){
  const row = document.createElement('div');
  row.className = 'prow';

  const {combo, sel: selBBDD} = crearControlesJugadorBBDD(jugador);
  row.appendChild(combo);

  const selectEl = document.createElement('select');
  selectEl.setAttribute('aria-label', 'Posición');
  selectEl.innerHTML = `
      <option value="portero" ${jugador.posicion==='portero'?'selected':''}>Portero</option>
      <option value="defensa" ${jugador.posicion==='defensa'?'selected':''}>Defensa</option>
      <option value="medio" ${jugador.posicion==='medio'?'selected':''}>Medio</option>
      <option value="delantero" ${jugador.posicion==='delantero'?'selected':''}>Delantero</option>`;
  selectEl.addEventListener('change', ()=> jugador.posicion = selectEl.value);
  row.appendChild(selectEl);

  const btnEl = document.createElement('button');
  btnEl.title = 'Quitar'; btnEl.setAttribute('aria-label', 'Quitar jugador');
  btnEl.textContent = '✕';
  btnEl.addEventListener('click', ()=>{
    const equipo = extraccionActual.equipos[ei];
    equipo.jugadores.splice(ji, 1);
    renderRosterEditor(extraccionActual);
  });
  row.appendChild(btnEl);
  row.appendChild(selBBDD);

  return row;
}

function escapeHtml(s){
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/* ---------- Detección de cambios respecto a versión anterior ---------- */
function todosLosJugadores(data){
  return data.equipos.flatMap(e => e.jugadores.map(j => j.nombre.trim())).filter(Boolean);
}

document.getElementById('f-fecha').addEventListener('change', async ()=>{
  await cargarDesdeSupabase();
  pintarPuntosFormulario();
  chequearVersionAnterior();
});

function chequearVersionAnterior(){
  const fecha = document.getElementById('f-fecha').value;
  const partido = partidos.find(p => p.fecha === fecha);
  const diffBox = document.getElementById('diff-editor');
  diffBox.innerHTML = '';
  cambiosPropuestos = [];
  if(!partido || !extraccionActual) return;

  const anterior = partido.alineaciones.find(a => a.valida);
  if(!anterior) return;

  const nombresAntes = new Set(anterior.jugadores.map(j=>j.nombre));
  const nombresAhora = new Set(todosLosJugadores(extraccionActual));
  const bajas = [...nombresAntes].filter(n => !nombresAhora.has(n));
  const altas = [...nombresAhora].filter(n => !nombresAntes.has(n));

  if(bajas.length === 0 && altas.length === 0) return;

  const box = document.createElement('div');
  box.className = 'diff-box';
  box.innerHTML = `<h3>⚠️ Ya existe una alineación para esta fecha — se detectaron cambios</h3>`;
  bajas.forEach((baja, i)=>{
    const alta = altas[i] || null;
    cambiosPropuestos.push({jugador_baja: baja, jugador_entra: alta});
    const row = document.createElement('div');
    row.className = 'sub-row';
    row.innerHTML = `<span class="out">${escapeHtml(baja)}</span><span class="arrow">→</span>
      <span class="in">${alta ? escapeHtml(alta) : '(sin sustituto)'}</span>`;
    box.appendChild(row);
  });
  // altas sobrantes sin baja emparejada (equipo creció)
  altas.slice(bajas.length).forEach(alta=>{
    const row = document.createElement('div');
    row.className = 'sub-row';
    row.innerHTML = `<span class="arrow">Nueva incorporación:</span> <span class="in">${escapeHtml(alta)}</span>`;
    box.appendChild(row);
  });
  const note = document.createElement('p');
  note.className = 'nota';
  note.textContent = 'Al guardar, esta versión anterior quedará marcada como no válida.';
  box.appendChild(note);
  diffBox.appendChild(box);
}

/* re-chequear diffs cuando cambian los nombres tras la extracción */
const observer = new MutationObserver((mutaciones)=>{
  // Ignora las mutaciones que solo tocan el desplegable de autocomplete de
  // jugador (se reconstruye en cada pulsación de tecla y no cambia la lista
  // de nombres real), para no recalcular el diff en cada letra escrita.
  const relevante = mutaciones.some(m => !(m.target.closest && m.target.closest('.combo-dropdown')));
  if(relevante) chequearVersionAnterior();
});
observer.observe(document.getElementById('roster-editor'), {childList:true, subtree:true});

/* ---------- Guardar partido ---------- */
function actualizarBotonGuardar(){
  document.getElementById('btn-guardar').disabled = !extraccionActual;
  document.getElementById('nota-guardar').hidden = !!extraccionActual;
}

document.getElementById('btn-guardar').addEventListener('click', async ()=>{
  if(!supabaseListo()) return;
  const fecha = document.getElementById('f-fecha').value;
  const textoConv = document.getElementById('f-convocatoria').value.trim();
  if(!fecha){ toast('Falta la fecha'); return; }
  if(!extraccionActual){ toast('Falta la alineación'); return; }

  const jugadoresPlano = extraccionActual.equipos.flatMap(e =>
    e.jugadores.filter(j=>j.nombre.trim()).map(j => ({nombre:j.nombre.trim(), posicion:j.posicion, equipo:e.color, jugador_id:j.jugador_id || null}))
  );

  const btnGuardar = document.getElementById('btn-guardar');
  btnGuardar.disabled = true;
  btnGuardar.textContent = 'Guardando...';

  const partidoExistente = partidos.find(p => p.fecha === fecha);

  const valGolesAzul = document.getElementById('f-goles-azul').value;
  const valGolesRojo = document.getElementById('f-goles-rojo').value;
  const golesAzul = valGolesAzul !== '' ? parseInt(valGolesAzul, 10) : (partidoExistente ? partidoExistente.resultado.golesAzul : null);
  const golesRojo = valGolesRojo !== '' ? parseInt(valGolesRojo, 10) : (partidoExistente ? partidoExistente.resultado.golesRojo : null);

  const colores = coloresDeEquipos(extraccionActual);
  const { error: errPartido } = await supabaseClient.from('fjm_partidos').upsert({
    id: fecha,
    fecha: fecha,
    convocatoria_texto: textoConv || (partidoExistente ? partidoExistente.convocatoria.texto : ''),
    convocatoria_fecha_mensaje: new Date().toISOString(),
    es_borrador: true,
    goles_azul: golesAzul,
    goles_rojo: golesRojo,
    color_azul: colores.azul || camisetaDe(partidoExistente, 'azul'),
    color_rojo: colores.rojo || camisetaDe(partidoExistente, 'rojo')
  }, { onConflict: 'id' });

  if(errPartido){ console.error(errPartido); toast('Error guardando el partido'); btnGuardar.disabled = false; btnGuardar.textContent = 'Guardar partido'; return; }

  const nuevaVersion = partidoExistente
    ? Math.max(...partidoExistente.alineaciones.map(a=>a.version), 0) + 1
    : 1;
  const alineacionId = `${fecha}-v${nuevaVersion}`;

  // La tabla "alineaciones" tiene un trigger que invalida automáticamente
  // la versión anterior vigente del mismo partido al insertar esta.
  const { error: errAlineacion } = await supabaseClient.from('fjm_alineaciones').insert({
    id: alineacionId,
    partido_id: fecha,
    version: nuevaVersion,
    valida: true,
    fecha_mensaje: new Date().toISOString(),
    imagen_url: imagenUrlPendiente
  });

  if(errAlineacion){ console.error(errAlineacion); toast('Error guardando la alineación'); btnGuardar.disabled = false; btnGuardar.textContent = 'Guardar partido'; return; }

  if(jugadoresPlano.length){
    await resolverIdsJugadores(jugadoresPlano);
    const { error: errJug } = await supabaseClient.from('fjm_jugadores_alineacion').insert(
      jugadoresPlano.map(j => ({alineacion_id: alineacionId, nombre: j.nombre, posicion: j.posicion, equipo: j.equipo, jugador_id: j.jugador_id || null}))
    );
    if(errJug) console.error(errJug);
  }

  if(cambiosPropuestos.length){
    const { error: errCambios } = await supabaseClient.from('fjm_cambios').insert(
      cambiosPropuestos.map(c => ({alineacion_id: alineacionId, jugador_baja: c.jugador_baja, jugador_entra: c.jugador_entra}))
    );
    if(errCambios) console.error(errCambios);
  }

  await cargarDesdeSupabase();
  toast('Partido guardado ✅');
  btnGuardar.disabled = false;
  btnGuardar.textContent = 'Guardar partido';
  resetFormulario();
});

function resetFormulario(){
  extraccionActual = null;
  imagenUrlPendiente = null;
  cambiosPropuestos = [];
  document.getElementById('f-convocatoria').value = '';
  document.getElementById('f-goles-azul').value = '';
  document.getElementById('f-goles-rojo').value = '';
  document.getElementById('f-imagen').value = '';
  document.getElementById('preview').style.display = 'none';
  document.getElementById('filebtn-label').textContent = 'Elegir la captura de la alineación';
  document.getElementById('roster-editor').style.display = 'none';
  document.getElementById('roster-editor').innerHTML = '';
  document.getElementById('diff-editor').innerHTML = '';
  document.getElementById('status').style.display = 'none';
  actualizarBotonGuardar();
  document.getElementById('f-fecha').valueAsDate = new Date();
  pintarPuntosFormulario();
}

/* Aviso de fallo de carga con botón para reintentar (nunca se confunde con "vacío") */
function pintarErrorCarga(contenedor, reintentar){
  contenedor.innerHTML = '<div class="empty error" role="alert"><strong>No se han podido cargar los datos</strong>Tus partidos siguen guardados. Comprueba la conexión y vuelve a intentarlo.<br></div>';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'secondary'; btn.textContent = 'Reintentar';
  btn.addEventListener('click', async ()=>{ btn.disabled = true; btn.textContent = 'Cargando...'; await reintentar(); });
  contenedor.firstChild.appendChild(btn);
}
