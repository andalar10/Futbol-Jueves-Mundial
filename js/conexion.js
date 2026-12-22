/* ---------- Conexión a Supabase ---------- */
const SUPABASE_URL = 'https://fxgjzfpasyxwiegmiwzb.supabase.co';
// Clave "anon"/publishable: está pensada para ir en el cliente, no es secreta.
// El acceso real lo controlan las políticas RLS del proyecto (andalar-projects,
// compartido con el resto de apps: aquí todo lleva el prefijo fjm_).
const SUPABASE_ANON_KEY = 'sb_publishable_xR-MTLBo-EU6l7h54jyPYQ_LqmdN71A';
let supabaseClient = null;
try{
  if(!window.supabase) throw new Error('La librería de Supabase no se cargó (¿sin conexión a internet?)');
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {auth: {flowType: 'pkce'}});
}catch(err){
  console.error('No se pudo inicializar Supabase:', err);
}

function supabaseListo(){
  if(!supabaseClient){
    toast('⚠️ Sin conexión a la base de datos');
    return false;
  }
  return true;
}

/* ---------- Acceso de editores ----------
   Ver es libre; modificar exige haber entrado con Google Y estar en la tabla
   `fjm_editores` (función fjm_es_editor). Quien lo hace cumplir son las políticas RLS (supabase/migrations):
   lo de aquí solo muestra u oculta botones. */
let esEditor = false;

function aplicarModo(editor){
  const cambia = editor !== esEditor;
  esEditor = editor;
  document.body.classList.toggle('es-editor', editor);
  if(!cambia) return;
  if(!editor && document.getElementById('view-nuevo').classList.contains('active')){
    document.querySelector('.tab-btn[data-view="historial"]').click();
  }
  if(document.getElementById('view-jugadores').classList.contains('active')) renderJugadoresBBDD();
}

async function comprobarEditor(sesion){
  const btn = document.getElementById('btn-acceso');
  btn.textContent = sesion ? 'Salir' : 'Editar';
  btn.dataset.sesion = sesion ? '1' : '';
  if(!sesion){ aplicarModo(false); return; }
  const { data, error } = await supabaseClient.rpc('fjm_es_editor');
  if(error) console.error(error);
  const ok = !error && data === true;
  aplicarModo(ok);
  if(!ok) toast(error ? 'No se ha podido comprobar el permiso para editar' : 'Esta sesión no tiene permiso para editar. Sal y entra con la cuenta de Google autorizada');
}

document.getElementById('btn-acceso').addEventListener('click', async (e)=>{
  if(!supabaseListo()) return;
  if(e.currentTarget.dataset.sesion){
    await supabaseClient.auth.signOut({scope: 'local'});
    toast('Sesión cerrada');
    return;
  }
  document.getElementById('acceso-msg').textContent = '';
  document.getElementById('dlg-acceso').showModal();
});
document.getElementById('acceso-cancelar').addEventListener('click', ()=> document.getElementById('dlg-acceso').close());

document.getElementById('acceso-google').addEventListener('click', async ()=>{
  const { error } = await supabaseClient.auth.signInWithOAuth({provider: 'google', options: {redirectTo: location.origin + location.pathname}});
  if(error){ console.error(error); document.getElementById('acceso-msg').textContent = 'No se ha podido abrir Google. Inténtalo más tarde.'; }
});

// El setTimeout evita consultar la BBDD dentro del propio aviso de Supabase (se bloquearía)
if(supabaseClient) supabaseClient.auth.onAuthStateChange((evento, sesion)=>{
  if(evento !== 'TOKEN_REFRESHED') setTimeout(()=> comprobarEditor(sesion), 0);
});
