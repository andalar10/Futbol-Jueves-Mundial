/* ---------- Importar / exportar JSON (para la carga histórica) ---------- */
document.getElementById('btn-export').addEventListener('click', ()=>{
  const blob = new Blob([JSON.stringify(partidos, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'alineaciones-backup.json';
  a.click();
  URL.revokeObjectURL(url);
});

const CARPETA_FOTOS = SUPABASE_URL + '/storage/v1/object/public/fjm-alineaciones/';
// Las copias antiguas apuntan al almacén anterior: se traducen al actual
function urlFotoPropia(url){
  return String(url).replace(/^https:\/\/[^/]+\/storage\/v1\/object\/public\/(fjm-)?alineaciones\//, CARPETA_FOTOS);
}
// Mismos límites que la base de datos (supabase/migrations/002_fjm_seguridad.sql)
function validarImportacion(lista){
  const exigir = (ok, que) => { if(!ok) throw new Error('Importación no válida: ' + que); };
  const vacio = (v) => v === null || v === undefined;
  const texto = (v, max) => vacio(v) || (typeof v === 'string' && v.length <= max);
  const nombre = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= 80;
  const entero = (v, max) => vacio(v) || (Number.isInteger(v) && v >= 0 && v <= max);
  const listaDe = (v) => vacio(v) || Array.isArray(v);
  exigir(Array.isArray(lista) && lista.length <= 1000, 'formato');
  lista.forEach(p => {
    exigir(p && /^\d{4}-\d{2}-\d{2}$/.test(p.fecha) && !isNaN(Date.parse(p.fecha)), 'fecha');
    const en = ' en ' + p.fecha;
    exigir(texto(p.convocatoria?.texto, 5000) && texto(p.incidencias, 5000), 'texto' + en);
    exigir(entero(p.resultado?.golesAzul, 99) && entero(p.resultado?.golesRojo, 99), 'resultado' + en);
    ['azul','rojo'].forEach(eq => exigir(!p.colores?.[eq] || Object.hasOwn(CAMISETAS, p.colores[eq]), 'color' + en));
    exigir(listaDe(p.alineaciones) && listaDe(p.estadisticas), 'formato' + en);
    (p.alineaciones || []).forEach(a => {
      exigir(a && Number.isInteger(a.version) && a.version >= 1 && a.version <= 999, 'versión' + en);
      exigir(!a.id || a.id === `${p.fecha}-v${a.version}`, 'identificador' + en);
      exigir(!a.imagen_url || urlFotoPropia(a.imagen_url).startsWith(CARPETA_FOTOS), 'foto' + en);
      exigir(listaDe(a.jugadores) && listaDe(a.cambios_respecto_anterior), 'formato' + en);
      (a.jugadores || []).forEach(j => exigir(j && nombre(j.nombre) && texto(j.posicion, 20) && texto(j.equipo, 20), 'jugador' + en));
      (a.cambios_respecto_anterior || []).forEach(c => exigir(c && nombre(c.jugador_baja) && texto(c.jugador_entra, 80), 'sustitución' + en));
    });
    (p.estadisticas || []).forEach(e => exigir(e && nombre(e.jugador) && entero(e.minutosJugados, 200) && entero(e.goles, 99), 'estadísticas' + en));
  });
}
document.getElementById('btn-import').addEventListener('click', ()=> document.getElementById('f-import').click());
document.getElementById('f-import').addEventListener('change', async (e)=>{
  const file = e.target.files[0];
  if(!file) return;
  if(!supabaseListo()){ e.target.value = ''; return; }
  const btnImport = document.getElementById('btn-import');
  try{
    const texto = await file.text();
    const importados = JSON.parse(texto);
    validarImportacion(importados); // todo o nada: no se escribe si algo no cuadra

    btnImport.disabled = true;
    btnImport.textContent = `Importando 0/${importados.length}...`;

    for(let i=0; i<importados.length; i++){
      const p = importados[i];
      btnImport.textContent = `Importando ${i+1}/${importados.length}...`;

      const comprobar = ({ error }) => { if(error) throw error; };
      comprobar(await supabaseClient.from('fjm_partidos').upsert({
        id: p.fecha,
        fecha: p.fecha,
        convocatoria_texto: p.convocatoria?.texto || '',
        convocatoria_fecha_mensaje: p.convocatoria?.fecha_mensaje || new Date().toISOString(),
        es_borrador: true,
        goles_azul: p.resultado?.golesAzul ?? null,
        goles_rojo: p.resultado?.golesRojo ?? null,
        color_azul: p.colores?.azul || 'azul',
        color_rojo: p.colores?.rojo || 'rojo',
        incidencias: p.incidencias || null
      }, { onConflict: 'id' }));

      for(const a of (p.alineaciones || [])){
        const alineacionId = a.id || `${p.fecha}-v${a.version}`;
        comprobar(await supabaseClient.from('fjm_alineaciones').upsert({
          id: alineacionId,
          partido_id: p.fecha,
          version: a.version,
          valida: !!a.valida,
          fecha_mensaje: a.fecha_mensaje || new Date().toISOString(),
          imagen_path: a.imagen_path || null,
          ...(a.imagen_url ? {imagen_url: urlFotoPropia(a.imagen_url)} : {})
        }, { onConflict: 'id' }));

        // idempotente: si se reimporta el mismo fichero, no se duplican jugadores/cambios
        comprobar(await supabaseClient.from('fjm_jugadores_alineacion').delete().eq('alineacion_id', alineacionId));
        if((a.jugadores || []).length){
          comprobar(await supabaseClient.from('fjm_jugadores_alineacion').insert(
            a.jugadores.map(j => ({alineacion_id: alineacionId, nombre: j.nombre, posicion: j.posicion || '', equipo: j.equipo || '', jugador_id: (j.jugador_id && jugadoresCatalogo.some(c => c.id === j.jugador_id)) ? j.jugador_id : null}))
          ));
        }

        comprobar(await supabaseClient.from('fjm_cambios').delete().eq('alineacion_id', alineacionId));
        if((a.cambios_respecto_anterior || []).length){
          comprobar(await supabaseClient.from('fjm_cambios').insert(
            a.cambios_respecto_anterior.map(c => ({alineacion_id: alineacionId, jugador_baja: c.jugador_baja, jugador_entra: c.jugador_entra}))
          ));
        }
      }

      // Goles, tarjetas y minutos (solo si el fichero los trae)
      if((p.estadisticas || []).length){
        comprobar(await supabaseClient.from('fjm_estadisticas_partido_jugador').delete().eq('partido_id', p.fecha));
        comprobar(await supabaseClient.from('fjm_estadisticas_partido_jugador').insert(p.estadisticas.map(e => ({
          partido_id: p.fecha, jugador: e.jugador,
          jugador_id: (e.jugador_id && jugadoresCatalogo.some(c => c.id === e.jugador_id)) ? e.jugador_id : null,
          minutos_jugados: e.minutosJugados ?? 60, goles: e.goles || 0,
          tarjeta_amarilla: !!e.tarjetaAmarilla, tarjeta_roja: !!e.tarjetaRoja
        }))));
      }
    }

    await cargarDesdeSupabase();
    toast(`Importados ${importados.length} partidos`);
    renderHistorial();
  }catch(err){
    toast(/^Importación no válida/.test(err.message) ? 'Error: ' + err.message : 'Error al importar el JSON');
    console.error(err);
  } finally {
    btnImport.disabled = false;
    btnImport.textContent = 'Importar JSON';
    e.target.value = '';
  }
});

/* ---------- Instalar como app ----------
   Los navegadores no siempre ofrecen instalar por su cuenta (iPhone nunca lo
   hace, y tampoco al abrir el enlace desde WhatsApp): por eso hay un botón. */
function prepararInstalacion(){
  const btn = document.getElementById('btn-instalar');
  const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const esMovil = esIOS || /Android/.test(navigator.userAgent);
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if(instalada || !esMovil) return;
  btn.hidden = false;
  btn.addEventListener('click', async ()=>{
    if(avisoInstalar){
      const aviso = avisoInstalar;
      avisoInstalar = null; // cada aviso solo sirve una vez
      aviso.prompt();
      await aviso.userChoice;
      return;
    }
    alert(esIOS
      ? 'En iPhone: abre esta página en Safari, pulsa el botón Compartir (cuadrado con flecha) y elige "Añadir a pantalla de inicio".'
      : 'Abre esta página en Chrome (no desde WhatsApp ni otra app), pulsa el menú ⋮ de arriba a la derecha y elige "Instalar aplicación" o "Añadir a pantalla de inicio".\n\nSi ya la tienes instalada, búscala entre tus aplicaciones como "Fútbol Jueves".');
  });
  window.addEventListener('appinstalled', ()=>{ btn.hidden = true; toast('App instalada ✅'); });
}
prepararInstalacion();

/* ---------- Flechas del teclado o del mando ----------
   Mueven el foco al control más cercano en esa dirección, solo si ya hay un
   botón enfocado: si no, las flechas siguen desplazando la página. En pantallas
   muy grandes (TV), izquierda/derecha sirven además para empezar a navegar. */
document.addEventListener('keydown', (e)=>{
  const dir = {ArrowUp:[0,-1], ArrowDown:[0,1], ArrowLeft:[-1,0], ArrowRight:[1,0]}[e.key];
  if(!dir || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
  const actual = document.activeElement;
  if(!actual || actual === document.body){
    if(dir[0] && innerWidth >= 1800){ e.preventDefault(); document.querySelector('.tab-btn.active').focus(); }
    return;
  }
  if(!actual.matches('button, summary, input[type=checkbox]') || !actual.matches(':focus-visible')) return;
  const ambito = document.querySelector('dialog[open]') || document;
  const r0 = actual.getBoundingClientRect();
  const enNav = !!actual.closest('.marco');
  let mejor = null, menor = Infinity;
  ambito.querySelectorAll('button:not(:disabled), summary, input:not([type=file]):not(:disabled), select, textarea').forEach(el=>{
    const r = el.getBoundingClientRect();
    if(el === actual || !r.width || (el.checkVisibility && !el.checkVisibility())) return;
    // la navegación es fija: solo se entra o se sale de ella en horizontal si es lateral
    if(dir[1] && !!el.closest('.marco') !== enNav && innerWidth >= 960) return;
    const avance = dir[0] ? (dir[0] > 0 ? r.left - r0.right : r0.left - r.right) : (dir[1] > 0 ? r.top - r0.bottom : r0.top - r.bottom);
    if(avance < -4) return;
    const desvio = dir[0] ? Math.max(0, r.top - r0.bottom, r0.top - r.bottom) : Math.max(0, r.left - r0.right, r0.left - r.right);
    const centro = dir[0] ? Math.abs(r.top - r0.top) : Math.abs(r.left - r0.left);
    const coste = Math.max(0, avance) + desvio * 3 + centro * .2;
    if(coste < menor){ menor = coste; mejor = el; }
  });
  if(mejor){ e.preventDefault(); mejor.focus(); mejor.scrollIntoView({block:'nearest'}); }
});

/* ---------- Carga inicial ---------- */
Promise.all([cargarDesdeSupabase(), cargarJugadoresCatalogo()]).then(renderHistorial);
