// Va en el <head>, antes que nada: redirección e instalación.
// Dirección antigua (GitHub Pages): lleva siempre a la definitiva
if(location.hostname.endsWith('.github.io')) location.replace('https://futbol-jueves-mundial.vercel.app/');

// El navegador avisa muy pronto de que se puede instalar: se guarda el aviso
// para el botón "Instalar la app" (ver prepararInstalacion)
var avisoInstalar = null;
window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); avisoInstalar = e; });
// PWA: registra el service worker (solo en https o localhost)
if('serviceWorker' in navigator){
  window.addEventListener('load', function(){
    navigator.serviceWorker.register('sw.js').catch(function(err){ console.warn('SW no registrado:', err); });
  });
}
