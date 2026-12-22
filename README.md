# Fútbol Jueves Mundial

App para gestionar convocatorias y alineaciones del grupo: lee la foto de la alineación con IA (visión de Claude), detecta automáticamente bajas y sustituciones entre versiones, y guarda todo en Supabase (Postgres).

## Archivos

- `index.html` — la estructura de la página. Sin build ni frameworks: se sirve tal cual.
- `css/app.css` — los estilos.
- `js/` — el código, en scripts clásicos que comparten variables y se cargan **en este orden**: `arranque` (redirección e instalación, en el `<head>`), `conexion` (Supabase y acceso de editores), `datos` (camisetas, carga y catálogo), `jugadores`, `comun` (cálculos por partido, avisos y pestañas), `nuevo` (alta de partido y lectura con IA), `historial`, `estadisticas` (goles, tarjetas y clasificaciones), `libro` (PDF) y `app` (importar/exportar, instalar, teclado y carga inicial).
- `procesar_export_whatsapp.py` — script de un solo uso para cargar el histórico de partidos a partir de una exportación completa de WhatsApp (chat + multimedia). Genera un JSON importable desde la app (pestaña Historial → Importar JSON).
- `manifest.webmanifest`, `sw.js` e `icons/` — convierten la app en instalable (PWA): icono en la pantalla de inicio, pantalla completa y arranque rápido.
- `CHANGELOG.md` — histórico de funcionalidades (no de commits técnicos), con una lista de funciones clave a comprobar con `grep` antes de cerrar un cambio para detectar regresiones.

## Base de datos

Proyecto de Supabase `andalar-projects`, compartido con otras apps. Todo lo de esta lleva el prefijo `fjm_`: `fjm_partidos`, `fjm_alineaciones`, `fjm_jugadores_alineacion`, `fjm_cambios`, `fjm_estadisticas_partido_jugador`, `fjm_jugadores`, `fjm_editores` y `fjm_uso_ia`. Las fotos están en el almacén `fjm-alineaciones`. La estructura completa está en `supabase/migrations/`.

Cada fila de `fjm_alineaciones` contiene los dos equipos; una sustitución crea una versión nueva y la anterior deja de estar vigente (lo hace un trigger).

## Quién puede qué

Ver, cualquiera con el enlace (oculta a buscadores). Modificar, solo las cuentas de `fjm_editores` y **solo si han entrado con Google**. Para añadir un editor, que entre una vez en la app con su cuenta y después, en el SQL Editor:

`insert into public.fjm_editores select id from auth.users where email = 'su@correo';`

La lectura de fotos con IA es la función `supabase/functions/fjm-extraer-alineacion` (verificación de JWT activada), con 30 lecturas al día por editor.

## Despliegue

Vercel publica `main` como página estática. `.vercelignore` evita servir lo que no es la web.

## Copia de seguridad

`copia-seguridad/` va en un repositorio **privado** aparte (con su carpeta `.github`). Cada viernes guarda datos y fotos. Para recuperar, pega `restaurar.sql` en el SQL Editor (sustituye los datos actuales) y sube las fotos que falten a Storage.
