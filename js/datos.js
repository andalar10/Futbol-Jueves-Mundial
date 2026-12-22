/* ---------- Colores de camiseta ----------
   En la BBDD los dos equipos se llaman SIEMPRE 'azul' y 'rojo' (son las claves
   internas de goles_azul/goles_rojo y de las vistas de estadísticas). El color
   con el que jugaron ese día es aparte: partidos.color_azul / color_rojo. */
const CAMISETAS = {
  azul:      {nombre:'azul',      css:'#3568c4', pdf:[[53,104,196]],  emoji:'🔵'},
  rojo:      {nombre:'rojo',      css:'#c23b3b', pdf:[[194,59,59]],   emoji:'🔴'},
  blanco:    {nombre:'blanco',    css:'#ffffff', pdf:[[255,255,255]], emoji:'⚪'},
  blaugrana: {nombre:'blaugrana', css:'linear-gradient(90deg,#1d4fa3 50%,#b3203a 50%)', pdf:[[29,79,163],[179,32,58]], emoji:'🔵🔴'},
  amarillo:  {nombre:'amarillo',  css:'#f2cf1d', pdf:[[242,207,29]],  emoji:'🟡'},
  verde:     {nombre:'verde',     css:'#2fae5b', pdf:[[47,174,91]],   emoji:'🟢'},
  naranja:   {nombre:'naranja',   css:'#ee8a2a', pdf:[[238,138,42]],  emoji:'🟠'},
  morado:    {nombre:'morado',    css:'#8a4fc7', pdf:[[138,79,199]],  emoji:'🟣'},
  negro:     {nombre:'negro',     css:'#111111', pdf:[[17,17,17]],    emoji:'⚫'}
};

// Traduce el color que devuelve la IA ("azul/rojo", "azulgrana", "blanca"...)
// a una clave de CAMISETAS, o null si no se reconoce.
function reconocerCamiseta(texto){
  const t = normalizarTexto(texto);
  if(/blaugrana|azulgrana|barca/.test(t) || (/azul/.test(t) && /roj|grana/.test(t))) return 'blaugrana';
  const reglas = [['blanco',/blanc/],['azul',/azul|celeste/],['rojo',/roj|grana/],['amarillo',/amarill/],
    ['verde',/verde/],['naranja',/naranja/],['morado',/morad|violeta|lila/],['negro',/negr/]];
  const hit = reglas.map(([k,re]) => ({k, i:t.search(re)})).filter(x => x.i >= 0).sort((a,b)=>a.i-b.i)[0];
  return hit ? hit.k : null;
}
function camisetaDe(partido, equipo){
  return (partido && partido.colores && partido.colores[equipo]) || equipo;
}
function puntoCamiseta(clave){
  const c = CAMISETAS[clave];
  if(!c) return '<span class="dot other"></span>';
  return `<span class="dot" style="background:${c.css};${clave === 'negro' ? 'box-shadow:0 0 0 1px #ffffff88;' : ''}"></span>`;
}
function nombreCamiseta(clave){ return CAMISETAS[clave] ? CAMISETAS[clave].nombre : (clave || ''); }
function crearSelectorCamiseta(valor, alCambiar){
  const sel = document.createElement('select');
  sel.className = 'sel-camiseta';
  sel.title = 'Color de camiseta de este equipo';
  sel.innerHTML = Object.entries(CAMISETAS).map(([k,c]) => `<option value="${k}" ${k === valor ? 'selected' : ''}>${c.nombre}</option>`).join('');
  sel.addEventListener('change', ()=> alCambiar(sel.value));
  return sel;
}

// Convierte la lectura de la IA (con el color que sea) en los dos equipos
// internos azul/rojo + su camiseta. Respeta el reparto que ya tuviera el
// partido, para que al releer la foto no se crucen los equipos con el marcador.
function normalizarEquipos(data, colores){
  let eqs = ((data && data.equipos) || []).map(e => ({camiseta: reconocerCamiseta(e.color), jugadores: e.jugadores || []}));
  // Un portero con camiseta de otro color puede venir como "tercer equipo":
  // se quedan los dos equipos grandes y el resto va al que tenga menos gente.
  const grandes = [...eqs].sort((a,b)=> b.jugadores.length - a.jugadores.length).slice(0, 2);
  const sueltos = eqs.filter(e => !grandes.includes(e));
  eqs = eqs.filter(e => grandes.includes(e));
  sueltos.forEach(s => {
    const menor = [...eqs].sort((a,b)=> a.jugadores.length - b.jugadores.length)[0];
    menor.jugadores = menor.jugadores.concat(s.jugadores);
  });
  while(eqs.length < 2) eqs.push({camiseta:null, jugadores:[]});
  const prev = colores || {azul:'azul', rojo:'rojo'};
  const cruza = (c) => (eqs[0].camiseta === c.rojo && eqs[1].camiseta !== c.rojo) || (eqs[1].camiseta === c.azul && eqs[0].camiseta !== c.azul);
  const encaja = (c) => eqs[0].camiseta === c.azul || eqs[1].camiseta === c.rojo;
  const base = {azul:'azul', rojo:'rojo'};
  const girar = cruza(prev) || (!encaja(prev) && cruza(base));
  const [eAzul, eRojo] = girar ? [eqs[1], eqs[0]] : eqs;
  const equipos = [
    {color:'azul', camiseta: eAzul.camiseta || prev.azul, jugadores: eAzul.jugadores},
    {color:'rojo', camiseta: eRojo.camiseta || prev.rojo, jugadores: eRojo.jugadores}
  ];
  return {equipos: girar ? equipos.reverse() : equipos}; // se muestran en el orden de la foto
}
function coloresDeEquipos(data){
  const c = {};
  data.equipos.forEach(e => { if((e.color === 'azul' || e.color === 'rojo') && e.camiseta) c[e.color] = e.camiseta; });
  return c;
}
function partidoDelFormulario(){
  const fecha = document.getElementById('f-fecha').value;
  return partidos.find(p => p.fecha === fecha) || null;
}
function pintarPuntosFormulario(){
  const c = extraccionActual ? coloresDeEquipos(extraccionActual) : {};
  ['azul','rojo'].forEach(eq => {
    const clave = c[eq] || camisetaDe(partidoDelFormulario(), eq);
    const el = document.getElementById('f-dot-' + eq);
    el.outerHTML = puntoCamiseta(clave).replace('<span ', `<span id="f-dot-${eq}" `);
  });
}

/* ---------- Estado (caché local hidratada desde Supabase) ---------- */
let estadoCarga = 'cargando'; // 'cargando' | 'ok' | 'error': distingue "no hay partidos" de "no se han podido leer"
let partidos = []; // se rellena al cargar la página, ver cargarDesdeSupabase()
let extraccionActual = null; // {equipos:[{nombre,color,jugadores:[{nombre,posicion}]}]}
let imagenUrlPendiente = null;
let cambiosPropuestos = []; // para el diff antes de guardar

async function cargarDesdeSupabase(){
  if(!supabaseListo()){ estadoCarga = 'error'; return; }
  const { data, error } = await supabaseClient
    .from('fjm_partidos')
    .select('*, alineaciones:fjm_alineaciones(*, jugadores_alineacion:fjm_jugadores_alineacion(*), cambios:fjm_cambios(*)), estadisticas_partido_jugador:fjm_estadisticas_partido_jugador(*)')
    .order('fecha', { ascending: false });
  if(error){
    console.error(error);
    estadoCarga = 'error';
    toast('Error al cargar los partidos');
    return;
  }
  estadoCarga = 'ok';
  partidos = (data || []).map(p => ({
    id: p.id,
    fecha: p.fecha,
    convocatoria: {
      texto: p.convocatoria_texto || '',
      fecha_mensaje: p.convocatoria_fecha_mensaje,
      es_borrador: p.es_borrador
    },
    resultado: {
      golesAzul: p.goles_azul !== undefined ? p.goles_azul : null,
      golesRojo: p.goles_rojo !== undefined ? p.goles_rojo : null
    },
    colores: {azul: p.color_azul || 'azul', rojo: p.color_rojo || 'rojo'}, // camiseta con la que jugó cada equipo
    incidencias: p.incidencias || '',
    alineaciones: (p.alineaciones || [])
      .sort((a,b)=>a.version-b.version)
      .map(a => ({
        id: a.id,
        version: a.version,
        valida: a.valida,
        fecha_mensaje: a.fecha_mensaje,
        imagen_path: a.imagen_path,
        imagen_url: a.imagen_url,
        jugadores: (a.jugadores_alineacion || []).map(j => ({nombre:j.nombre, posicion:j.posicion, equipo:j.equipo, jugador_id:j.jugador_id || null})),
        cambios_respecto_anterior: (a.cambios || []).map(c => ({jugador_baja:c.jugador_baja, jugador_entra:c.jugador_entra}))
      })),
    estadisticas: (p.estadisticas_partido_jugador || []).map(e => ({
      jugador: e.jugador,
      jugador_id: e.jugador_id || null,
      minutosJugados: e.minutos_jugados,
      goles: e.goles,
      tarjetaAmarilla: e.tarjeta_amarilla,
      tarjetaRoja: e.tarjeta_roja
    }))
  }));
}

/* ---------- Catálogo de jugadores (nicks canónicos) ---------- */
let jugadoresCatalogo = []; // [{id, nombre_display}], cache en memoria

async function cargarJugadoresCatalogo(){
  if(!supabaseClient) return;
  const { data, error } = await supabaseClient.from('fjm_jugadores').select('*').order('nombre_display');
  if(error){ console.error(error); return; }
  jugadoresCatalogo = data || [];
}

function normalizarTexto(s){
  return (s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
}

// Busca en el catálogo un jugador cuyo nick coincida EXACTO (ignorando
// mayúsculas/acentos no se hace aquí a propósito: "Iván" e "Ivan rayo" deben
// seguir siendo jugadores distintos aunque el resto del nombre coincida).
function buscarJugadorExacto(nombre){
  const limpio = (nombre||'').trim();
  return jugadoresCatalogo.find(j => j.nombre_display.trim() === limpio) || null;
}

// Etiqueta legible de un jugador de la BBDD: "Manu (delantero)" si tiene alias.
function etiquetaJugador(j){
  if(!j) return '';
  return j.alias && j.alias.trim() ? `${j.nombre_display} (${j.alias.trim()})` : j.nombre_display;
}

// Nº de veces que cada jugador de la BBDD aparece en alineaciones ya guardadas
// (sirve para preseleccionar el más habitual cuando hay varios con el mismo nombre).
function usoJugadoresCatalogo(){
  const uso = {};
  (partidos || []).forEach(p => (p.alineaciones || []).forEach(a => (a.jugadores || []).forEach(j => {
    if(j.jugador_id) uso[j.jugador_id] = (uso[j.jugador_id] || 0) + 1;
  })));
  return uso;
}

// Jugadores de la BBDD cuyo nombre coincide exactamente con el texto leído de
// la foto (puede haber varios: dos "Manu" con alias distinto).
function candidatosCatalogoPorNombre(nombre){
  const limpio = (nombre||'').trim();
  if(!limpio) return [];
  return jugadoresCatalogo.filter(j => j.nombre_display.trim() === limpio);
}

// Preselección: si hay un único candidato, ese; si hay varios, el más usado
// en alineaciones anteriores. Devuelve {jugador, ambiguo}.
function sugerirJugadorCatalogo(nombre){
  const cands = candidatosCatalogoPorNombre(nombre);
  if(cands.length === 0) return {jugador:null, ambiguo:false};
  if(cands.length === 1) return {jugador:cands[0], ambiguo:false};
  const uso = usoJugadoresCatalogo();
  const activos = cands.filter(j => j.activo !== false);
  const pool = activos.length ? activos : cands;
  pool.sort((a,b)=> (uso[b.id]||0) - (uso[a.id]||0));
  return {jugador:pool[0], ambiguo:true};
}

// Asegura que cada jugador de la lista tenga jugador_id: usa la preselección
// y, si no existe en la BBDD, lo da de alta. Modifica los objetos en sitio.
async function resolverIdsJugadores(lista, campoNombre='nombre'){
  for(const j of lista){
    if(j.jugador_id) continue;
    const nombre = (j[campoNombre]||'').trim();
    if(!nombre) continue;
    const sug = sugerirJugadorCatalogo(nombre).jugador;
    if(sug){ j.jugador_id = sug.id; continue; }
    const creado = await asegurarJugadorExiste(nombre);
    j.jugador_id = creado && creado.id ? creado.id : null;
  }
}

// Da de alta un jugador nuevo en el catálogo si no existe ya exactamente ese
// nick, y devuelve el registro (nuevo o existente). Nunca lanza si algo falla
// en el catálogo: como mucho, el jugador se guarda igual en la alineación con
// su texto tal cual, solo que no quedará listado para el autocomplete.
async function asegurarJugadorExiste(nombreCrudo){
  const nombre = (nombreCrudo||'').trim();
  if(!nombre) return null;
  const existente = buscarJugadorExacto(nombre);
  if(existente) return existente;
  if(!supabaseClient) return {id:null, nombre_display:nombre};
  const { data, error } = await supabaseClient.from('fjm_jugadores')
    .insert({nombre_display: nombre})
    .select()
    .single();
  if(error){
    console.error('No se pudo dar de alta el jugador en el catálogo:', error);
    return {id:null, nombre_display:nombre};
  }
  jugadoresCatalogo.push(data);
  jugadoresCatalogo.sort((a,b)=> a.nombre_display.localeCompare(b.nombre_display));
  return data;
}

/* Selector de jugador con autocomplete + alta rápida ("crear nuevo jugador").
   options:
     - valorInicial: texto de partida
     - placeholder
     - fuente(): función que devuelve la lista de {nombre_display} candidatos
       (por defecto, todo el catálogo). Se usa para restringir opciones, p.ej.
       a los jugadores presentes en una alineación concreta.
     - permitirNuevo: si es false, no ofrece la opción de crear un jugador
       nuevo (para selectores restringidos a una lista cerrada de personas).
     - onChange(valorTexto): se llama con el texto actual cada vez que cambia.
*/
function crearComboboxJugador({valorInicial='', placeholder='Nombre', fuente=null, permitirNuevo=true, onChange=null}={}){
  const wrap = document.createElement('div');
  wrap.className = 'combo-jugador';
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = placeholder;
  input.setAttribute('aria-label', placeholder);
  input.value = valorInicial;
  input.autocomplete = 'off';
  input.spellcheck = false;
  const lista = document.createElement('div');
  lista.className = 'combo-dropdown';
  wrap.appendChild(input);
  wrap.appendChild(lista);

  let marcado = -1; // opción señalada con las flechas
  const obtenerFuente = () => (fuente ? fuente() : jugadoresCatalogo.filter(j => j.activo !== false));

  function render(filtro){
    const norm = normalizarTexto(filtro);
    const candidatos = obtenerFuente()
      .filter(j => !norm || normalizarTexto(j.nombre_display).includes(norm) || normalizarTexto(j.alias).includes(norm))
      .slice(0, 8);
    lista.innerHTML = '';
    marcado = -1;
    candidatos.forEach(j=>{
      const item = document.createElement('div');
      item.className = 'combo-item';
      item.textContent = etiquetaJugador(j);
      item.addEventListener('mousedown', (e)=>{ e.preventDefault(); seleccionar(j.nombre_display, j); });
      lista.appendChild(item);
    });
    const existeExacto = obtenerFuente().some(j => j.nombre_display.trim().toLowerCase() === filtro.trim().toLowerCase());
    if(permitirNuevo && filtro.trim() && !existeExacto){
      const item = document.createElement('div');
      item.className = 'combo-item combo-item-nuevo';
      item.textContent = `+ Crear nuevo jugador "${filtro.trim()}"`;
      item.addEventListener('mousedown', (e)=>{ e.preventDefault(); seleccionar(filtro.trim()); });
      lista.appendChild(item);
    }
    if(candidatos.length === 0 && (!permitirNuevo || existeExacto || !filtro.trim())){
      const item = document.createElement('div');
      item.className = 'combo-item combo-item-vacio';
      item.textContent = filtro.trim() ? 'Sin coincidencias' : 'Empieza a escribir para buscar...';
      lista.appendChild(item);
    }
    lista.style.display = 'block';
  }

  function seleccionar(valor, jugadorCatalogo=null){
    input.value = valor;
    lista.style.display = 'none';
    if(onChange) onChange(valor, jugadorCatalogo);
  }

  input.addEventListener('input', ()=>{
    render(input.value);
    if(onChange) onChange(input.value, null);
  });
  input.addEventListener('keydown', (e)=>{
    const items = [...lista.querySelectorAll('.combo-item:not(.combo-item-vacio)')];
    if(e.key === 'Escape'){ lista.style.display = 'none'; return; }
    if(e.key === 'Enter' && marcado >= 0 && items[marcado] && lista.style.display === 'block'){
      e.preventDefault();
      items[marcado].dispatchEvent(new MouseEvent('mousedown', {cancelable:true}));
      return;
    }
    if((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || !items.length) return;
    e.preventDefault();
    lista.style.display = 'block';
    marcado = (marcado + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items.forEach((it, i)=> it.classList.toggle('marcado', i === marcado));
    items[marcado].scrollIntoView({block:'nearest'});
  });
  input.addEventListener('focus', ()=> render(input.value));
  input.addEventListener('blur', ()=> setTimeout(()=> lista.style.display = 'none', 150));

  wrap.getValue = () => input.value.trim();
  wrap.setValue = (v) => { input.value = v; };
  return wrap;
}
