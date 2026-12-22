/* ---------- Estadísticas por jugador y partido (minutos/goles/tarjetas) ---------- */

// Etiqueta legible de un jugador de alineación: nombre + alias del catálogo
// ("Manu (defensa)") si lo tiene, para distinguir homónimos.
function etiquetaDeAparicion(j){
  const c = j.jugador_id ? jugadoresCatalogo.find(x => x.id === j.jugador_id) : null;
  return c ? etiquetaJugador(c) : j.nombre;
}

// Une los jugadores de TODAS las versiones de un partido (aunque hayan sido
// dados de baja y no estén en la alineación vigente), con su equipo/posición
// más reciente conocida. La identidad es el jugador_id del catálogo (si lo
// tiene) y solo si no, el nombre: así dos "Manu" distintos no se funden.
function claveJugadorPartido(j){
  return j.jugador_id ? 'id:' + j.jugador_id : 'n:' + j.nombre;
}
function jugadoresUnicosPartido(partido){
  const mapa = new Map();
  [...partido.alineaciones].sort((a,b)=>a.version-b.version).forEach(a=>{
    a.jugadores.forEach(j=>{
      mapa.set(claveJugadorPartido(j), {
        clave: claveJugadorPartido(j),
        jugador_id: j.jugador_id || null,
        nombre: j.nombre,
        etiqueta: etiquetaDeAparicion(j),
        equipo: j.equipo,
        posicion: j.posicion
      });
    });
  });
  return [...mapa.values()];
}

// Las sustituciones de este grupo se deciden ANTES del partido (para
// organizar quién viene a jugar), no son cambios en juego. Por eso el
// jugador que causa baja juega siempre 0 minutos y el que entra los 60
// completos: no se reparte el partido en tramos por versión de alineación.
// Devuelve {clave: minutos}.
function calcularMinutosAutomaticos(partido){
  const unicos = jugadoresUnicosPartido(partido);
  const minutos = {};
  unicos.forEach(j => { minutos[j.clave] = 60; });
  const vigente = partido.alineaciones.find(a => a.valida) || null;
  const clavesVigente = new Set(vigente ? vigente.jugadores.map(claveJugadorPartido) : []);
  partido.alineaciones.forEach(a=>{
    (a.cambios_respecto_anterior || []).forEach(c=>{
      if(!c.jugador_baja) return;
      const mismos = unicos.filter(j => j.nombre === c.jugador_baja);
      // Con homónimos, la baja es el que ya no está en la alineación vigente
      const candidatos = mismos.filter(j => !clavesVigente.has(j.clave));
      (candidatos.length ? candidatos : mismos).forEach(j => { minutos[j.clave] = 0; });
    });
  });
  return minutos;
}

// Estadísticas "efectivas" por jugador para un partido: lo guardado en
// Supabase si existe, o si no, el valor automático (minutos calculados, 0
// goles, sin tarjetas). Se casan por jugador_id (o por nombre en filas antiguas).
function estadisticasEfectivasPartido(partido){
  const porId = {}, porNombre = {};
  (partido.estadisticas || []).forEach(e => {
    if(e.jugador_id) porId[e.jugador_id] = e; else porNombre[e.jugador] = e;
  });
  const minutosAuto = calcularMinutosAutomaticos(partido);
  const vigente = partido.alineaciones.find(a => a.valida) || null;
  const clavesVigente = new Set(vigente ? vigente.jugadores.map(claveJugadorPartido) : []);
  return jugadoresUnicosPartido(partido).map(j => {
    const g = (j.jugador_id && porId[j.jugador_id]) || porNombre[j.nombre] || null;
    return {
      clave: j.clave,
      jugador_id: j.jugador_id,
      nombre: j.nombre,
      etiqueta: j.etiqueta,
      equipo: j.equipo,
      posicion: j.posicion,
      esBaja: !!vigente && !clavesVigente.has(j.clave),
      minutosJugados: g ? g.minutosJugados : (minutosAuto[j.clave] ?? 60),
      goles: g ? g.goles : 0,
      tarjetaAmarilla: g ? g.tarjetaAmarilla : false,
      tarjetaRoja: g ? g.tarjetaRoja : false,
      esAutomatico: !g
    };
  });
}

function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  // los fallos se ven en ámbar y duran más, para que dé tiempo a leerlos
  const esFallo = /error|no se |⚠|falta|no tiene permiso/i.test(msg);
  t.classList.toggle('error', esFallo);
  t.classList.add('show');
  clearTimeout(toast.reloj);
  toast.reloj = setTimeout(()=>t.classList.remove('show'), esFallo ? 6000 : 2500);
}

/* ---------- Navegación de pestañas ---------- */
document.querySelectorAll('.tab-btn').forEach(btn=>{
  btn.addEventListener('click', async ()=>{
    document.querySelectorAll('.tab-btn').forEach(b=>{ b.classList.remove('active'); b.removeAttribute('aria-current'); });
    document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
    btn.classList.add('active');
    btn.setAttribute('aria-current', 'page');
    window.scrollTo(0, 0);
    document.getElementById('view-'+btn.dataset.view).classList.add('active');
    if(btn.dataset.view === 'historial'){ await cargarDesdeSupabase(); renderHistorial(); }
    if(btn.dataset.view === 'stats'){ await cargarDesdeSupabase(); renderStats(); }
    if(btn.dataset.view === 'jugadores'){ await cargarDesdeSupabase(); await cargarJugadoresCatalogo(); renderJugadoresBBDD(); }
  });
});

/* fecha por defecto: hoy */
document.getElementById('f-fecha').valueAsDate = new Date();
