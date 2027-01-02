# Changelog

Histórico de **funcionalidades** de la app (no de mensajes de commit técnicos).
Cada entrada describe qué puede hacer ahora el usuario que no podía antes.

## [Sin publicar]

### Libro en PDF (2027-01-02): el lema en la portada
- La **portada** lleva la frase del grupo, «Los jueves son sagrados», bajo el título.

**Comprobar para detectar regresiones:** `Los jueves son sagrados` en `paginaPortada`.

### Copia de seguridad (2026-12-30)
- Los datos se copian **cada noche** y las fotos **cada domingo**, cifrados y
  comprobados, en un repositorio privado común a todas las apps. Sustituye a la
  copia semanal que venía en `copia-seguridad/`, que se retira.

### Libro en PDF (2026-12-30): sin avisos de lo que falta
- La **contraportada** cierra solo con «¡Gloria a los jugadores!», sin contar en
  cuántas convocatorias se dice.
- Si no se sabe **quién marcó**, el libro no lo menciona: ni en la página del
  partido ni en la de goleadores. Los autores conocidos salen igual que antes.

**Comprobar para detectar regresiones:** en `index.html` no debe aparecer
`sin autor apuntado` ni `Lo dicen`.

### Seguridad (2026-12-22)
- **Editar solo con Google**: desaparece la entrada con contraseña y la base de
  datos rechaza las sesiones que no vengan de Google.
- **Oculta a buscadores**: quien tiene el enlace lo ve todo, pero se pide a Google
  y al resto que no la muestren.
- **La dirección antigua** de GitHub Pages lleva a la de Vercel.
- **Importar JSON** revisa el fichero entero antes de escribir y dice qué falla.
- La base de datos limita textos, goles, minutos y colores.

**Comprobar para detectar regresiones:** `fjm_es_editor`, `validarImportacion`,
`urlFotoPropia`, `noindex`, `github.io`.

### Libro en PDF (2026-12-22): rediseño completo
- **Portada** con las fechas de inicio y fin, el número de partidos y de goles.
- **Índice** de resultados con la página de cada partido (se puede pulsar).
- **Autores de los goles** en cada partido, un punto por gol, y las tarjetas.
- Cada página toma el **color de la camiseta que ganó** (los dos si hubo empate) y
  se alternan tres composiciones para que no sea monótono.
- **Páginas finales**: goleadores, récords, más partidos, más victorias, una hoja
  de firmas (si hace falta para que las páginas sean pares) y contraportada.
- Salen los cambios de todas las versiones, no solo los de la última.
- La convocatoria respeta los saltos de línea y se ajusta para no salirse.
- Avisa si alguna foto no se pudo cargar.
- Tipografías propias en `vendor/fuentes-libro/` (licencia OFL).

**Comprobar para detectar regresiones:** `datosPartidoLibro`, `resumenLibro`,
`paginaPartidoBanda`, `paginaPartidoColumna`, `paginaPortada`, `paginasIndice`,
`paginasNumeros`.

### Rediseño (2026-12-22): crónica deportiva y todas las pantallas
- **Historial**: cada partido muestra fecha y marcador en grande; la frase de la
  convocatoria se lee al abrirlo. Lo que falta por rellenar (texto, foto...) solo
  lo ven los editores.
- **Apuntar goles**: botones de al menos 44 px, tarjetas más claras y una barra
  siempre visible con el cuadre de goles y Guardar.
- **Estadísticas**: puestos con empates, líder destacado y los 10 primeros a la
  vista, con botón para ver el resto.
- **Tablet, ordenador y TV**: 2 o 3 columnas, menú lateral en pantallas anchas y
  letra más grande con márgenes en TV. La app instalada ya puede girarse.
- **Teclado y mando**: se puede abrir un partido, subir la foto y elegir jugador
  sin ratón. Las flechas mueven el foco, que ahora se ve muy claro.
- Se puede ampliar con los dedos (antes estaba bloqueado).
- Exportar e Importar JSON pasan al final del Historial, en "Copia de los datos".

### Corregido (2026-12-22)
- Si fallaba la conexión, el Historial decía "Todavía no hay partidos guardados".
  Ahora avisa del fallo y ofrece Reintentar. También se ve cuándo está cargando.
- Los avisos de error duran más y se distinguen por el color.
- Erratas "versiónes" y "sustituciónes".

**Comprobar para detectar regresiones:** `pintarEstadisticasPartido`,
`dibujarParrafoConEmoji`, `crearEditorSustituciones`, `entrarModoEdicionStats`,
`pintarErrorCarga`, `pintarRanking`, `generarLibroPDF`.

### Cambiado (2026-12-22): mismo sistema que el resto de apps
- La app usa la base de datos común `andalar-projects` (tablas `fjm_`) y la misma
  cuenta que Compra, LALIGA o Alevín D. Alojada en Vercel (`vercel.json`):
  https://futbol-jueves-mundial.vercel.app
- **Icono nuevo**: jugadores levantando la copa sobre césped.
- **Entrar con Google**, además de correo y contraseña.
- Al importar un JSON exportado de la web antigua, los enlaces de las fotos se
  pasan solos al almacén nuevo.

### Añadido (2026-12-22)
- **Botón "📲 Instalar la app"** en el Historial, solo en móviles y si no está ya
  instalada. Abre la instalación del navegador o, si no la ofrece, explica cómo.

### Seguridad (2026-12-22)
- **Ver es libre, modificar solo con sesión de editor.** Botón "🔒 Editar" en la
  cabecera. Quien no entra ve historial, jugadores,
  estadísticas y libro, pero no los botones de cambiar o borrar. La prohibición
  real está en la base de datos (`supabase/migrations/`), no en los botones.
- **La lectura de fotos con IA** exige ser editor, solo acepta fotos de nuestro
  almacén y tiene un tope de 30 al día por editor. Los errores ya no enseñan
  detalles internos (`supabase/functions/fjm-extraer-alineacion/`).
- **Librerías actualizadas y servidas desde la propia web** (`vendor/`): jsPDF
  2.5.1 → 4.2.1 (tenía fallos conocidos) y supabase-js fijada en 2.121.0.
- La página solo puede cargar y enviar cosas a una lista cerrada de sitios (CSP).
- **Copia de seguridad semanal** con fotos y fichero de restauración
  (`copia-seguridad/`, para un repositorio privado aparte).

### Cambiado (2026-12-22)
- La app se abre en el Historial en lugar de en "Nuevo".

### Corregido (2026-12-22)
- Importar un JSON ahora recupera también la foto, los goles, las tarjetas y los
  minutos (antes se perdían), y avisa si algo falla en vez de decir que fue bien.
- Si fallaba el guardado de la convocatoria, la app decía que se había guardado.

### Añadido (2026-12-22)
- **Camisetas de otros colores** (p. ej. un Barça–Madrid, blaugrana contra
  blanco): cada partido guarda con qué color jugó cada equipo
  (`partidos.color_azul` / `partidos.color_rojo`). La IA lo detecta al leer la
  foto y se puede cambiar con un desplegable al dar de alta el partido, al
  editar jugadores y al editar el resultado. El color sale en el marcador, el
  cuadre de goles, la vista Jugadores, el libro (PDF) y el JSON
  exportado/importado. Por dentro los equipos siguen siendo `azul` y `rojo`,
  así que victorias, derrotas y goles cuentan igual en todos los partidos.

### Corregido (2026-12-22)
- Si la foto traía camisetas que no eran azules o rojas, los jugadores
  quedaban en "Sin equipo" y el partido no sumaba victorias ni derrotas.
- Un portero con camiseta de otro color ya no puede acabar como tercer equipo.

### Añadido (2026-12-08)
- **La app se puede instalar como aplicación (PWA)**: desde el móvil o el
  ordenador aparece la opción de "Instalar" / "Añadir a pantalla de inicio" y
  queda con su propio icono (campo con porterías azul/roja y balón), se abre a
  pantalla completa sin barra del navegador y con el nombre "Fútbol Jueves".
  La app carga más rápido y, si no hay conexión, abre la última pantalla
  guardada (los datos siguen viniendo siempre de Supabase, así que sin
  conexión no se puede consultar ni guardar nada). Cuando se publica una
  versión nueva, se recibe sola al abrir la app con conexión.
  Ficheros nuevos: `manifest.webmanifest`, `sw.js` e `icons/`.

### Cambiado (2026-10-30)
- **Ficha de partido del Historial reordenada en secciones**: foto, convocatoria,
  resultado y goles, incidencias y alineaciones/sustituciones. La foto de la
  alineación se muestra **una sola vez** (las versiones creadas por sustitución
  comparten foto y ya no la repiten); cada versión es un desplegable, con la
  vigente abierta y las sustituidas cerradas. Al guardar cualquier cosa, el
  partido que estabas editando se queda desplegado.
- **Resultado y goles en una sola pantalla de edición**: marcador, goles,
  tarjetas y minutos se editan juntos, agrupados por equipo (azul/rojo), con un
  cuadre en vivo "goles de los jugadores / marcador" por equipo (✓ si cuadra,
  ⚠ con los que faltan o sobran). Los goles se suben y bajan con botones +/−
  en la propia fila de cada jugador. También se ve el cuadre en la ficha cerrada.
- **Los goles/tarjetas/minutos van al jugador correcto**: las estadísticas de
  un partido ahora se asocian al jugador de la BBDD (`jugador_id`), no a su
  nombre suelto. Antes, dos jugadores con el mismo nombre (dos "Manu") se
  fundían en una sola fila y los goles acababan en el que no tocaba. Ahora
  salen separados, con su alias. Las estadísticas generales (goleadores,
  tarjetas, partidos jugados, victorias) también agrupan por jugador real.
- **Vista Jugadores**: cada jugador es desplegable y muestra en qué partidos
  ha estado (fecha, equipo, resultado, goles). Permite **unificar** dos
  entradas que son la misma persona, **crear otro con el mismo nombre y un
  alias** cuando son dos personas, y **reasignar cada partido** al jugador que
  toca con un desplegable. Marca con "¿repetido?" los nombres iguales o
  parecidos y tiene buscador y filtro "solo posibles duplicados".

### Añadido (2026-10-30)
- **Campo "Incidencias" del partido** (texto libre, columna
  `partidos.incidencias`): se edita desde la ficha del partido y, si está
  rellenado, aparece también en la página del libro (PDF) y en el JSON
  exportado/importado. Un partido con incidencias muestra un badge ⚠️.

### Corregido (2026-10-30)
- Al eliminar una versión de alineación ya no se borra del almacenamiento la
  foto si otra versión (p. ej. la creada por una sustitución) la sigue usando.

### Añadido
- **BBDD de jugadores con nombre + alias** (nueva pestaña "👥 Jugadores"):
  permite tener varios jugadores con el mismo nombre (p. ej. dos "Manu") y
  distinguirlos con un alias ("defensa", "delantero"...). Se pueden crear,
  editar, desactivar y borrar (solo si no están en uso en ninguna alineación).
- **Jugador de la BBDD asociado a cada jugador de la alineación**: al leer la
  foto (o al editar jugadores en el historial) cada nombre queda
  preseleccionado con el jugador de la BBDD que coincide; si hay varios con
  ese nombre se propone el más habitual, marcado en ámbar hasta confirmarlo.
  Se puede cambiar en un desplegable bajo cada fila; el asociado se guarda
  (`jugador_id`) junto con la alineación y se conserva en sustituciones y en
  el export/import JSON. Las estadísticas y el PDF siguen usando el nombre.
- **Catálogo de jugadores** (tabla `jugadores`, puramente aditiva): guarda los
  nicks/apodos reales del grupo para poder reutilizarlos de forma consistente
  en toda la app, en vez de escribir el nombre suelto cada vez. Se sembró con
  todos los nombres distintos que ya existían en el histórico, sin tocar ni
  fusionar nada de lo guardado.
- **Selector de jugador con autocomplete**: al escribir un nombre en el editor
  de alineación (nuevo partido, edición en el historial, o al elegir quién
  entra en una sustitución) aparece un desplegable con las coincidencias del
  catálogo, para poder distinguir jugadores con nombres parecidos (p. ej. dos
  personas apodadas "Iván", una de ellas con icono ⚡). Si no hay ninguna
  coincidencia, permite dar de alta un jugador nuevo en el momento sin salir
  del formulario.
- **Sustituciones con selectores en vez de editar toda la plantilla**: el
  botón "🔁 Sustitución" ahora muestra un desplegable para elegir a quién se
  saca (limitado a quien está en el campo en ese momento) y un autocomplete
  para quién entra, en vez de obligar a borrar una fila y crear otra a mano.
  Admite varias sustituciones encadenadas en una misma tanda (p. ej. A sale y
  entra B, y a continuación B sale y entra C).
- **Corrección retroactiva de sustituciones** ("✏️ Editar sustituciones" en
  cada versión del historial): permite reabrir y corregir la lista de
  sustituciones ya guardada de una alineación (añadir, quitar o cambiar
  filas), recalculando la plantilla de esa versión a partir de la anterior.
  Pensado para arreglar sustituciones que quedaron mal registradas o
  incompletas.
- Los minutos automáticos de un jugador ya no se reparten por tramos según el
  número de versiones de la alineación: ahora una sustitución de este grupo se
  entiende como una baja **antes** del partido (para organizar quién viene a
  jugar), así que el jugador que sale cuenta siempre 0 minutos y el que entra
  60, salvo que se editen a mano desde "⚽ Editar minutos, goles y tarjetas".

### Corregido (datos)
- Partido del 2026-09-03: la sustitución de Guiem por Dani R. no había quedado
  registrada (solo se guardó la baja de Guiem sin el sustituto). Se corrigió
  el registro para reflejar "Guiem → Dani R." Los minutos de ese partido ya
  estaban bien ajustados a mano y no se han tocado.

## 2026-08-20 — Estadísticas de goles y tarjetas
- Botón para registrar goles, tarjetas amarillas/rojas y minutos jugados por
  jugador y partido (tabla `estadisticas_partido_jugador`), con valores
  automáticos por defecto si no se editan a mano.
- Estadísticas de "Máximos goleadores" y "Tarjetas" en la pestaña de
  Estadísticas.
- Botón para registrar una sustitución reutilizando la misma foto (primera
  versión, sustituida ahora por el editor de pares con selectores).
- Ajustes de maquetación en escritorio y arreglo de cómo se pintan los emojis
  (tanto en la app como en el PDF generado).

## 2026-08-19 — Sustituciones y estadísticas de jugadores
- Registrar una sustitución sin volver a subir foto (crea una nueva versión
  reutilizando la imagen de la anterior).
- Estadísticas por jugador (partidos jugados, victorias/empates/derrotas) vía
  vista `estadisticas_jugadores`.

## 2026-08-18 — Primera versión
- Alta de partido: fecha, texto de convocatoria, foto con lectura automática
  por IA (visión), resultado opcional.
- Detección automática de bajas/altas al guardar una nueva versión de un
  partido ya existente.
- Historial de partidos con badges de qué datos tiene cada uno, edición de
  convocatoria/resultado a posteriori, edición manual de jugadores por
  versión, reprocesado con IA, borrado de una versión o del día completo.
- Exportar/Importar JSON de todo el histórico.
- Generar libro en PDF (una página por partido: fecha, resultado,
  convocatoria, foto, bloque de bajas/sustituciones).
- Migración de todo el modelo de datos a Supabase (Postgres), con trigger que
  invalida automáticamente la versión anterior de una alineación al guardar
  una nueva.

---

## Funciones/rutinas clave a vigilar en cada cambio

Antes de dar por cerrado un cambio en `index.html`, comprobar con `grep` que
estas funciones siguen existiendo y no se han eliminado sin querer (todas
deben aparecer, cada una definida una sola vez):

`cargarDesdeSupabase`, `cargarJugadoresCatalogo`, `crearComboboxJugador`,
`asegurarJugadorExiste`, `crearEditorSustituciones`, `iniciarSustitucion`,
`guardarSustitucion`, `pintarCambiosVersion`, `editarCambiosVersion`,
`guardarEdicionCambios`, `entrarModoEdicion`, `crearEditorEquiposHistorial`,
`guardarJugadoresVersion`, `reprocesarVersion`, `extraerAlineacion`,
`llamarExtraccion`, `chequearVersionAnterior`, `calcularMinutosAutomaticos`,
`jugadoresUnicosPartido`, `estadisticasEfectivasPartido`,
`pintarEstadisticasPartido`, `renderHistorial`, `renderStats`,
`renderStatsJugadores`, `renderStatsGolesTarjetas`, `eliminarVersion`,
`eliminarDia`, `generarLibroPDF`, `pintarResultadoYGoles`, `pintarIncidencias`,
`entrarModoEdicionStats`, `guardarEstadisticasPartido`, `calcularCuadre`,
`renderJugadoresBBDD`, `aparicionesPorJugador`, `reasignarJugadorEnPartido`,
`unificarJugadores`, `etiquetaDeAparicion`, `aplicarModo`, `comprobarEditor`, `prepararInstalacion`.

Ejemplo rápido:

```bash
for fn in cargarDesdeSupabase generarLibroPDF renderHistorial calcularMinutosAutomaticos; do
  echo "$fn: $(grep -c "function $fn(" index.html)"
done
```

Cada una debe salir con recuento `1`. Un `0` significa que se perdió esa
función; un número mayor que `1` significa que quedó duplicada.

### Comprobación PWA

Además de las funciones, deben seguir existiendo en la raíz del repositorio
`manifest.webmanifest`, `sw.js` y `icons/` (3 iconos PNG + `apple-touch-icon.png`
+ `favicon-32.png`), y `index.html` debe seguir enlazando el manifest y
registrando `sw.js`. Al cambiar los ficheros que cachea el service worker,
subir el número de `CACHE` en `sw.js` (`fjm-shell-vN`).

### Comprobación de seguridad

- Todo botón nuevo que modifique datos lleva la clase `solo-editor`.
- Toda tabla nueva: lectura para todos y escritura con `public.fjm_es_editor()`,
  siempre con prefijo `fjm_`.
  No volver a usar políticas abiertas (`for all using (true)`).
- Si se usa un servicio externo nuevo, añadirlo a la CSP de `index.html`.
- Al actualizar una librería de `vendor/`, cambiar el nombre en `index.html` y en
  `sw.js`, y subir el número de `CACHE`.
