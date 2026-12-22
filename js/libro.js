/* ---------- Generar libro en PDF (un partido por página) ---------- */
function urlAImagenBase64(url){
  return fetch(url)
    .then(res => { if(!res.ok) throw new Error('No se pudo descargar la imagen'); return res.blob(); })
    .then(blob => new Promise((resolve, reject)=>{
      const reader = new FileReader();
      reader.onload = ()=> resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    }));
}

function medirImagen(dataUrl){
  return new Promise((resolve, reject)=>{
    const img = new Image();
    img.onload = ()=> resolve({width:img.width, height:img.height});
    img.onerror = reject;
    img.src = dataUrl;
  });
}

/* ---------- Generar libro en PDF (un partido por página) ---------- */
/* La fuente estándar (Helvetica) de jsPDF no tiene glyphs para emoji: si se
   le pasan tal cual como texto, se pintan como caracteres sueltos de otra
   codificación (ej. "🍻" -> "Ø<ß") y además splitTextToSize calcula mal el
   ancho de línea con esos caracteres, dejando el texto mal ajustado.
   Solución: detectar los emoji, dibujarlos como pequeñas imágenes PNG usando
   el emoji a color del propio navegador (vía canvas) e insertarlos en el PDF
   en el punto exacto del texto; el resto sigue siendo texto vectorial normal. */

const EMOJI_REGEX = /(\p{Extended_Pictographic}(?:\uFE0F)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F)?)*|[\u{1F1E6}-\u{1F1FF}]{2})/gu;

// Divide un texto en segmentos alternos {tipo:'texto'|'emoji', valor}
function segmentarTextoConEmoji(texto){
  const segmentos = [];
  let ultimo = 0, m;
  EMOJI_REGEX.lastIndex = 0;
  while((m = EMOJI_REGEX.exec(texto))){
    if(m.index > ultimo) segmentos.push({tipo:'texto', valor: texto.slice(ultimo, m.index)});
    segmentos.push({tipo:'emoji', valor: m[0]});
    ultimo = m.index + m[0].length;
  }
  if(ultimo < texto.length) segmentos.push({tipo:'texto', valor: texto.slice(ultimo)});
  return segmentos;
}

// Cachea el PNG de cada emoji (por emoji + tamaño) para no redibujarlo en canvas cada vez
const cacheImagenesEmoji = new Map();
function emojiAPngDataUrl(emoji, tamanoPt){
  const clave = emoji + '|' + tamanoPt;
  if(cacheImagenesEmoji.has(clave)) return cacheImagenesEmoji.get(clave);
  const escala = 6; // supermuestreo para que se vea nítido al escalarlo dentro del PDF
  const pxCanvas = Math.round(tamanoPt * escala);
  const canvas = document.createElement('canvas');
  canvas.width = pxCanvas;
  canvas.height = pxCanvas;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, pxCanvas, pxCanvas);
  ctx.font = `${Math.round(pxCanvas*0.82)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, pxCanvas/2, pxCanvas/2 + pxCanvas*0.04);
  const dataUrl = canvas.toDataURL('image/png');
  cacheImagenesEmoji.set(clave, dataUrl);
  return dataUrl;
}

// Dibuja texto+emoji en una sola línea (sin salto de línea), usando la fuente/tamaño/color
// ya configurados en doc. Devuelve el ancho total en mm ocupado.
function dibujarLineaConEmoji(doc, texto, x, y, tamanoPt){
  const anchoEmojiMm = tamanoPt * 0.3528; // aprox. cuadrado, mismo tamaño que la altura de fuente
  let xCursor = x;
  segmentarTextoConEmoji(texto).forEach(seg=>{
    if(seg.tipo === 'emoji'){
      const dataUrl = emojiAPngDataUrl(seg.valor, tamanoPt);
      doc.addImage(dataUrl, 'PNG', xCursor, y - anchoEmojiMm*0.78, anchoEmojiMm, anchoEmojiMm);
      xCursor += anchoEmojiMm;
    } else if(seg.valor){
      doc.text(seg.valor, xCursor, y);
      xCursor += doc.getTextWidth(seg.valor);
    }
  });
  return xCursor - x;
}

// Reparte un texto (con emoji) en líneas que quepan en anchoMax, con la fuente
// ya puesta en doc. Respeta los saltos de línea que traiga el mensaje.
function repartirLineasConEmoji(doc, texto, anchoMax, tamanoPt){
  const anchoEmojiMm = tamanoPt * 0.3528;
  const lineas = [];
  texto.split(/\n+/).filter(t => t.trim()).forEach(parrafo=>{
    const tokens = [];
    segmentarTextoConEmoji(parrafo.trim()).forEach(seg=>{
      if(seg.tipo === 'emoji'){
        tokens.push({tipo:'emoji', valor: seg.valor, ancho: anchoEmojiMm});
      } else {
        seg.valor.split(/(\s+)/).filter(Boolean).forEach(parte=>{
          const esEspacio = /^\s+$/.test(parte);
          tokens.push({tipo: esEspacio ? 'espacio' : 'texto', valor: parte, ancho: doc.getTextWidth(esEspacio ? ' ' : parte)});
        });
      }
    });
    let linea = [], anchoLinea = 0;
    tokens.forEach(tok=>{
      if(anchoLinea + tok.ancho > anchoMax && linea.length > 0 && tok.tipo !== 'espacio'){
        lineas.push(linea); linea = []; anchoLinea = 0;
      }
      // evita empezar una línea nueva con un espacio suelto
      if(tok.tipo === 'espacio' && linea.length === 0) return;
      linea.push(tok);
      anchoLinea += tok.ancho;
    });
    if(linea.length) lineas.push(linea);
  });
  return lineas;
}

// Dibuja un párrafo con salto de línea automático (como splitTextToSize + text, pero
// con emoji insertados como imágenes en el lugar correcto). Devuelve la nueva y tras el
// párrafo. Con soloMedir no pinta nada: sirve para saber cuánto va a ocupar.
function dibujarParrafoConEmoji(doc, texto, x, yInicial, anchoMax, tamanoPt, alturaLineaMm, soloMedir){
  const anchoEmojiMm = tamanoPt * 0.3528;
  let y = yInicial;
  repartirLineasConEmoji(doc, texto, anchoMax, tamanoPt).forEach(linea=>{
    let xCursor = x;
    if(!soloMedir) linea.forEach(tok=>{
      if(tok.tipo === 'emoji'){
        const dataUrl = emojiAPngDataUrl(tok.valor, tamanoPt);
        doc.addImage(dataUrl, 'PNG', xCursor, y - anchoEmojiMm*0.78, anchoEmojiMm, anchoEmojiMm);
      } else if(tok.tipo === 'texto'){
        doc.text(tok.valor, xCursor, y);
      }
      xCursor += tok.ancho;
    });
    y += alturaLineaMm;
  });
  return y;
}

// Círculo con el color de camiseta: mitad y mitad si tiene dos colores, y con
// borde gris si es blanco (si no, no se vería sobre el papel).
function dibujarPuntoCamisetaPDF(doc, clave, x, y, r){
  const [c1, c2] = (CAMISETAS[clave] || CAMISETAS.azul).pdf;
  doc.setFillColor(...c1);
  doc.circle(x, y, r, 'F');
  if(c2){
    const k = r * 0.5523;
    doc.setFillColor(...c2);
    doc.lines([[k,0, r,r-k, r,r], [0,k, k-r,r, -r,r]], x, y-r, [1,1], 'F', true);
  }
  if(clave === 'blanco'){
    doc.setDrawColor(120); doc.setLineWidth(0.25);
    doc.circle(x, y, r, 'S');
    doc.setLineWidth(0.2);
  }
}

/* ---------- El libro ----------
   Portada, índice de resultados, una página por partido, cierre con los números
   del grupo y contraportada. El color de cada página lo pone la camiseta del
   equipo que ganó (los dos, si hubo empate) y se alternan tres composiciones. */
const LIBRO = {
  ancho:210, alto:297, margen:16,
  verde:[22,74,44], verdeClaro:[30,88,54], negro:[27,30,28], gris:[104,112,107], linea:[205,210,206], blanco:[255,255,255], ambar:[232,176,74]
};

// Tipografías propias del libro. Si no se pueden descargar, se usan las que trae el PDF.
async function cargarFuentesLibro(doc){
  const fuentes = [['oswald-400','Titular','normal'], ['oswald-600','Titular','bold'], ['source-serif-400','Texto','normal'], ['source-serif-400i','Texto','italic']];
  try{
    const datos = await Promise.all(fuentes.map(([f]) => urlAImagenBase64(`vendor/fuentes-libro/${f}.ttf`)));
    fuentes.forEach(([f, familia, estilo], i)=>{
      doc.addFileToVFS(f + '.ttf', datos[i].split(',')[1]);
      doc.addFont(f + '.ttf', familia, estilo);
    });
    return {titular:'Titular', texto:'Texto'};
  }catch(err){
    console.warn('Libro con las tipografías básicas:', err);
    return {titular:'helvetica', texto:'times'};
  }
}

const mezclarColor = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
// Tinta legible (blanca o negra) sobre un color de fondo
function tintaSobre(c){
  return (0.299*c[0] + 0.587*c[1] + 0.114*c[2]) > 150 ? LIBRO.negro : LIBRO.blanco;
}
function colorFondoLibro(clave){
  if(clave === 'blanco') return [236,234,227]; // blanco "de papel": si no, la banda no se vería
  return (CAMISETAS[clave] || CAMISETAS.azul).pdf[0];
}
function rotuloPartido(fecha, opciones){
  return new Date(fecha + 'T00:00:00').toLocaleDateString('es-ES', opciones);
}

// Pinta dentro de un rectángulo sin salirse de él
function dentroDe(doc, x, y, w, h, pintar){
  doc.saveGraphicsState();
  doc.rect(x, y, w, h, null);
  doc.clip();
  doc.discardPath();
  pintar();
  doc.restoreGraphicsState();
}

// Fondo de color de un equipo con líneas de campo apenas visibles
function fondoEquipoPDF(doc, clave, x, y, w, h){
  const c = colorFondoLibro(clave);
  const c2 = (CAMISETAS[clave] || CAMISETAS.azul).pdf[1];
  dentroDe(doc, x, y, w, h, ()=>{
    doc.setFillColor(...c); doc.rect(x, y, w, h, 'F');
    if(c2){ // camiseta de dos colores: franjas verticales
      const paso = 15;
      doc.setFillColor(...c2);
      for(let i = 1; i * paso < w; i += 2) doc.rect(x + i*paso, y, paso, h, 'F');
    }
  });
  return c;
}
function lineasCampoPDF(doc, x, y, w, h, color, cx, cy, r){
  dentroDe(doc, x, y, w, h, ()=>{
    doc.setDrawColor(...color); doc.setLineWidth(0.7);
    doc.circle(cx, cy, r, 'S');
    if(w > h) doc.line(cx, y, cx, y + h); else doc.line(x, cy, x + w, cy);
    doc.setLineWidth(0.2);
  });
}

// Escribe en una línea y encoge la letra si no cabe. Devuelve el ancho ocupado.
function textoAjustado(doc, texto, x, y, pt, anchoMax, alinear='left'){
  const medir = (t) => segmentarTextoConEmoji(texto).reduce((s, g) => s + (g.tipo === 'emoji' ? t*0.3528 : doc.getTextWidth(g.valor)), 0);
  doc.setFontSize(pt);
  let ancho = medir(pt);
  if(ancho > anchoMax){ pt = pt * anchoMax / ancho; doc.setFontSize(pt); ancho = medir(pt); }
  dibujarLineaConEmoji(doc, texto, alinear === 'right' ? x - ancho : (alinear === 'center' ? x - ancho/2 : x), y, pt);
  return ancho;
}

// Todo lo que cuenta la página de un partido, ya ordenado
function datosPartidoLibro(p, vigente){
  const {golesAzul, golesRojo} = p.resultado;
  const hay = golesAzul !== null && golesRojo !== null;
  const stats = estadisticasEfectivasPartido(p);
  const equipo = (eq, goles) => {
    const suyos = stats.filter(s => s.equipo === eq);
    const goleadores = suyos.filter(s => s.goles > 0 || s.tarjetaAmarilla || s.tarjetaRoja)
      .sort((a,b)=> b.goles - a.goles || a.etiqueta.localeCompare(b.etiqueta));
    const apuntados = suyos.reduce((s, g) => s + (g.goles || 0), 0);
    return {eq, camiseta: camisetaDe(p, eq), goles, goleadores, sinAutor: hay ? Math.max(0, goles - apuntados) : 0};
  };
  // bajas de todas las versiones, sin repetir (antes solo salían las de la última)
  const vistos = new Set();
  const cambios = [...p.alineaciones].sort((a,b)=> a.version - b.version)
    .filter(a => !vigente || a.version <= vigente.version)
    .flatMap(a => a.cambios_respecto_anterior || [])
    .filter(c => { const k = `${c.jugador_baja}|${c.jugador_entra}`; if(!c.jugador_baja || vistos.has(k)) return false; vistos.add(k); return true; });
  return {
    hay, cambios,
    azul: equipo('azul', golesAzul), rojo: equipo('rojo', golesRojo),
    ganador: !hay ? null : (golesAzul > golesRojo ? 'azul' : (golesRojo > golesAzul ? 'rojo' : 'empate')),
    frase: (p.convocatoria.texto || '').trim(),
    incidencias: (p.incidencias || '').trim()
  };
}

// Goleadores de un equipo: un punto por gol. Devuelve la y siguiente.
function pintarGoleadoresPDF(doc, F, equipo, x, y, w, e, tinta, tenue, soloMedir){
  const alto = 5.6 * e;
  equipo.goleadores.forEach(g=>{
    if(!soloMedir){
      doc.setFont(F.titular, g.goles >= 3 ? 'bold' : 'normal'); doc.setTextColor(...tinta);
      const anchoPuntos = g.goles * 3 * e + (g.tarjetaAmarilla ? 3.5 : 0) + (g.tarjetaRoja ? 3.5 : 0);
      textoAjustado(doc, g.etiqueta, x, y, 11.5 * e, w - anchoPuntos - 3);
      let xp = x + w - 1.1 * e;
      doc.setFillColor(...tinta);
      for(let i = 0; i < g.goles; i++){ doc.circle(xp, y - 1.4 * e, 1.05 * e, 'F'); xp -= 3 * e; }
      [[g.tarjetaAmarilla, [242,207,29]], [g.tarjetaRoja, [225,60,60]]].forEach(([tiene, color])=>{
        if(!tiene) return;
        doc.setFillColor(...color); doc.setDrawColor(...tinta); doc.setLineWidth(0.15);
        doc.rect(xp - 1, y - 3 * e, 2.1 * e, 3 * e, 'FD'); xp -= 3.5;
      });
    }
    y += alto;
  });
  if(equipo.sinAutor){
    if(!soloMedir){
      doc.setFont(F.texto, 'italic'); doc.setTextColor(...tenue);
      const solo = !equipo.goleadores.length;
      textoAjustado(doc, solo ? 'Goles sin autor apuntado' : `y ${equipo.sinAutor} sin autor apuntado`, x, y, 9.5 * e, w);
    }
    y += alto;
  } else if(!equipo.goleadores.length){
    if(!soloMedir){ doc.setFont(F.texto, 'italic'); doc.setTextColor(...tenue); textoAjustado(doc, 'Sin goles', x, y, 9.5 * e, w); }
    y += alto;
  }
  return y;
}

function pintarCambiosPDF(doc, F, cambios, x, y, w, e, tinta, tenue, soloMedir){
  cambios.forEach(c=>{
    if(!soloMedir){
      doc.setFont(F.titular, 'normal'); doc.setTextColor(...tenue);
      const a = textoAjustado(doc, c.jugador_baja, x, y, 10.5 * e, w * 0.44);
      const xf = x + a + 2;
      doc.setDrawColor(...tenue); doc.setLineWidth(0.3);
      doc.line(xf, y - 1.3 * e, xf + 4, y - 1.3 * e);
      doc.line(xf + 2.8, y - 2.3 * e, xf + 4, y - 1.3 * e); doc.line(xf + 2.8, y - 0.3 * e, xf + 4, y - 1.3 * e);
      doc.setTextColor(...tinta);
      textoAjustado(doc, c.jugador_entra || 'sin sustituto', xf + 6, y, 10.5 * e, w - a - 8);
    }
    y += 5.4 * e;
  });
  return y;
}

function rotuloPDF(doc, F, texto, x, y, e, color){
  doc.setFont(F.titular, 'bold'); doc.setFontSize(10 * e); doc.setTextColor(...color);
  doc.text(texto, x, y);
}

// Cuerpo de letra de la frase según lo larga que sea: las cortas mandan más
function cuerpoFrase(frase, grande){
  const n = frase.length;
  return (n < 150 ? 17 : (n < 260 ? 14.5 : 12.5)) * (grande ? 1.08 : 1);
}
function pintarFrasePDF(doc, F, frase, x, y, w, pt, soloMedir){
  doc.setFont(F.texto, 'normal'); doc.setFontSize(pt); doc.setTextColor(...LIBRO.negro);
  return dibujarParrafoConEmoji(doc, frase, x, y, w, pt, pt * 0.3528 * 1.36, soloMedir);
}

// Bloques de la columna de texto. Se prueba a tamaño completo y se va
// reduciendo hasta que cabe, así nunca se pisa nada ni se sale de la página.
function pintarColumnaPDF(doc, F, d, x, y0, w, yMax, conGoles){
  const maquetar = (e, soloMedir)=>{
    let y = y0;
    if(d.frase){
      const pt = cuerpoFrase(d.frase) * e;
      y = pintarFrasePDF(doc, F, d.frase, x, y + pt * 0.3, w, pt, soloMedir) + 5 * e;
    }
    const seccion = (titulo, camiseta)=>{
      if(!soloMedir){
        doc.setDrawColor(...LIBRO.linea); doc.setLineWidth(0.3); doc.line(x, y, x + w, y);
        if(camiseta) dibujarPuntoCamisetaPDF(doc, camiseta, x + 1.8, y + 5.3 * e, 1.8);
        rotuloPDF(doc, F, titulo, x + (camiseta ? 5.5 : 0), y + 6.6 * e, e, LIBRO.negro);
      }
      y += 12.8 * e;
    };
    const nadie = !d.azul.goleadores.length && !d.rojo.goleadores.length;
    if(conGoles && d.hay && nadie && d.azul.sinAutor + d.rojo.sinAutor > 0){
      seccion('GOLES');
      y = pintarGoleadoresPDF(doc, F, {goleadores:[], sinAutor:1}, x, y, w, e, LIBRO.negro, LIBRO.gris, soloMedir) + 1.5 * e;
    } else if(conGoles && (d.hay || d.azul.goleadores.length || d.rojo.goleadores.length)){
      [d.azul, d.rojo].forEach(eq=>{
        seccion(`GOLES DEL ${nombreCamiseta(eq.camiseta).toUpperCase()}`, eq.camiseta);
        y = pintarGoleadoresPDF(doc, F, eq, x, y, w, e, LIBRO.negro, LIBRO.gris, soloMedir) + 1.5 * e;
      });
    }
    if(d.cambios.length){
      seccion('CAMBIOS DE ÚLTIMA HORA');
      y = pintarCambiosPDF(doc, F, d.cambios, x, y, w, e, LIBRO.negro, LIBRO.gris, soloMedir) + 1.5 * e;
    }
    if(d.incidencias){
      seccion('INCIDENCIAS');
      doc.setFont(F.texto, 'italic'); doc.setFontSize(10.5 * e); doc.setTextColor(...LIBRO.negro);
      y = dibujarParrafoConEmoji(doc, d.incidencias, x, y, w, 10.5 * e, 4.9 * e, soloMedir);
    }
    return y;
  };
  let e = conGoles ? 1.2 : 1;
  while(e > 0.45 && maquetar(e, true) > yMax) e -= 0.03;
  return maquetar(e, false);
}

// Foto de la alineación encajada en una caja, pegada al borde que se diga
function pintarFotoPDF(doc, F, foto, x, y, w, h, alinear){
  if(!foto){
    doc.setFillColor(...LIBRO.verde); doc.rect(x, y, w, h, 'F');
    lineasCampoPDF(doc, x, y, w, h, mezclarColor(LIBRO.verde, LIBRO.blanco, 0.35), x + w/2, y + h/2, w * 0.17);
    doc.setFont(F.texto, 'italic'); doc.setFontSize(11); doc.setTextColor(...LIBRO.blanco);
    doc.text('Sin foto de la alineación', x + w/2, y + h * 0.3, {align:'center'});
    return {x, y, w, h};
  }
  const prop = foto.dims.width / foto.dims.height;
  let fw = w, fh = w / prop;
  if(fh > h){ fh = h; fw = h * prop; }
  const fx = alinear === 'right' ? x + w - fw + 0.3 : x; // +0,3: sangra por el borde
  doc.addImage(foto.dataUrl, 'JPEG', fx, y, fw, fh);
  return {x: fx, y, w: fw, h: fh};
}

function numeroPaginaPDF(doc, F, n, x, alinear, color){
  doc.setFont(F.titular, 'normal'); doc.setFontSize(9); doc.setTextColor(...(color || LIBRO.gris));
  doc.text(String(n), x, LIBRO.alto - 9, {align: alinear});
}

// Composiciones A y B: banda con el marcador arriba y la foto a un lado
function paginaPartidoBanda(doc, F, d, p, n, foto, pagina, fotoDerecha){
  const {ancho, alto, margen} = LIBRO, hb = 82;
  const claves = d.ganador === 'azul' ? [d.azul.camiseta, d.azul.camiseta] : (d.ganador === 'rojo' ? [d.rojo.camiseta, d.rojo.camiseta] : [d.azul.camiseta, d.rojo.camiseta]);
  let fondos;
  if(!d.hay){
    doc.setFillColor(...LIBRO.verde); doc.rect(0, 0, ancho + 1, hb, 'F'); fondos = [LIBRO.verde, LIBRO.verde];
  } else if(claves[0] === claves[1]){
    const c = fondoEquipoPDF(doc, claves[0], 0, 0, ancho + 1, hb); fondos = [c, c];
  } else {
    fondos = [fondoEquipoPDF(doc, claves[0], 0, 0, ancho/2, hb), fondoEquipoPDF(doc, claves[1], ancho/2, 0, ancho/2 + 1, hb)];
  }
  const tintas = fondos.map(tintaSobre);
  if(claves[0] === claves[1] && !(CAMISETAS[claves[0]] || {pdf:[]}).pdf[1])
    lineasCampoPDF(doc, 0, 0, ancho, hb, mezclarColor(fondos[0], tintas[0], 0.16), ancho/2, 52, 27);

  doc.setFont(F.titular, 'normal'); doc.setFontSize(12); doc.setTextColor(...tintas[0]);
  const fecha = rotuloPartido(p.fecha, {weekday:'long', day:'numeric', month:'long', year:'numeric'});
  doc.text(fecha.charAt(0).toUpperCase() + fecha.slice(1), margen, 17);
  doc.setTextColor(...tintas[1]);
  doc.text(`Partido ${n}`, ancho - margen, 17, {align:'right'});

  if(d.hay){
    [[d.azul, 0], [d.rojo, 1]].forEach(([eq, i])=>{
      const pierde = d.ganador !== 'empate' && d.ganador !== eq.eq;
      doc.setTextColor(...(pierde ? mezclarColor(fondos[i], tintas[i], 0.62) : tintas[i]));
      doc.setFont(F.titular, 'bold'); doc.setFontSize(118);
      const xn = ancho/2 + (i ? 13 : -13);
      doc.text(String(eq.goles), xn, 68, {align: i ? 'left' : 'right'});
      const wn = doc.getTextWidth(String(eq.goles));
      doc.setTextColor(...tintas[i]);
      doc.setFont(F.titular, pierde ? 'normal' : 'bold');
      const xt = i ? xn + wn + 7 : xn - wn - 7;
      dibujarPuntoCamisetaPDF(doc, eq.camiseta, i ? xt + 2.6 : xt - 2.6, 55.6, 2.6);
      doc.setDrawColor(...tintas[i]); doc.setLineWidth(0.35); doc.circle(i ? xt + 2.6 : xt - 2.6, 55.6, 2.6, 'S');
      textoAjustado(doc, nombreCamiseta(eq.camiseta).toUpperCase(), xt, 67.5, 17, i ? ancho - margen - xt : xt - margen, i ? 'left' : 'right');
    });
  } else {
    doc.setFont(F.titular, 'bold'); doc.setFontSize(40); doc.setTextColor(...LIBRO.blanco);
    doc.text('SIN RESULTADO', ancho/2, 60, {align:'center'});
  }

  const wf = 118, y0 = hb;
  const f = pintarFotoPDF(doc, F, foto, fotoDerecha ? ancho - wf : 0, y0, wf, alto - y0 - 14, fotoDerecha ? 'right' : 'left');
  const xc = fotoDerecha ? margen : f.w + 10;
  const wc = fotoDerecha ? f.x - 10 - margen : ancho - margen - xc;
  pintarColumnaPDF(doc, F, d, xc, y0 + 13, wc, alto - 18, true);
  numeroPaginaPDF(doc, F, pagina, fotoDerecha ? margen : ancho - margen, fotoDerecha ? 'left' : 'right');
}

// Composición C: columna de color a toda altura con el marcador en vertical
function paginaPartidoColumna(doc, F, d, p, n, foto, pagina){
  const {ancho, alto, margen} = LIBRO, wb = 68, mitad = alto/2;
  const empate = d.ganador === 'empate';
  let fondos;
  if(!d.hay){ doc.setFillColor(...LIBRO.verde); doc.rect(0, 0, wb, alto, 'F'); fondos = [LIBRO.verde, LIBRO.verde]; }
  else if(empate) fondos = [fondoEquipoPDF(doc, d.azul.camiseta, 0, 0, wb, mitad), fondoEquipoPDF(doc, d.rojo.camiseta, 0, mitad, wb, mitad)];
  else { const c = fondoEquipoPDF(doc, d[d.ganador].camiseta, 0, 0, wb, alto); fondos = [c, c]; }
  const tintas = fondos.map(tintaSobre);
  const xb = margen - 2, wi = wb - xb - 9;
  if(!empate && (!d.ganador || !CAMISETAS[d[d.ganador].camiseta].pdf[1]))
    lineasCampoPDF(doc, 0, 0, wb, alto, mezclarColor(fondos[0], tintas[0], 0.16), wb/2, mitad, 24);

  if(d.hay){
    [[d.azul, 0], [d.rojo, 1]].forEach(([eq, i])=>{
      const y = i ? mitad + 7 : 24, pierde = !empate && d.ganador !== eq.eq;
      const flojo = mezclarColor(fondos[i], tintas[i], 0.72);
      doc.setFont(F.titular, 'bold'); doc.setFontSize(112); doc.setTextColor(...(pierde ? mezclarColor(fondos[i], tintas[i], 0.62) : tintas[i]));
      doc.text(String(eq.goles), xb - 1, y + 35);
      doc.setFont(F.titular, pierde ? 'normal' : 'bold'); doc.setTextColor(...tintas[i]);
      dibujarPuntoCamisetaPDF(doc, eq.camiseta, xb + 2.4, y + 46, 2.4);
      doc.setDrawColor(...tintas[i]); doc.setLineWidth(0.35); doc.circle(xb + 2.4, y + 46, 2.4, 'S');
      textoAjustado(doc, nombreCamiseta(eq.camiseta).toUpperCase(), xb + 7.5, y + 48, 14, wi - 8);
      const y0 = y + 58, tope = (i ? alto - 16 : mitad) - 4;
      let e = 1;
      while(e > 0.5 && pintarGoleadoresPDF(doc, F, eq, xb, y0, wi, e, tintas[i], flojo, true) - 5 > tope) e -= 0.04;
      pintarGoleadoresPDF(doc, F, eq, xb, y0, wi, e, tintas[i], flojo, false);
    });
  } else {
    doc.setFont(F.titular, 'bold'); doc.setTextColor(...LIBRO.blanco);
    textoAjustado(doc, 'SIN RESULTADO', xb, mitad - 12, 30, wi);
  }
  doc.setFont(F.titular, 'normal'); doc.setFontSize(12); doc.setTextColor(...tintas[0]);
  doc.text(`Partido ${n}`, xb, 17);

  const xc = wb + 11, wc = ancho - margen - xc;
  doc.setFont(F.titular, 'bold'); doc.setTextColor(...LIBRO.negro);
  textoAjustado(doc, rotuloPartido(p.fecha, {day:'numeric', month:'long', year:'numeric'}).toUpperCase(), xc, 22, 27, wc);
  doc.setFont(F.titular, 'normal'); doc.setFontSize(12); doc.setTextColor(...LIBRO.gris);
  const dia = rotuloPartido(p.fecha, {weekday:'long'});
  doc.text(dia.charAt(0).toUpperCase() + dia.slice(1), xc, 29.5);

  // la foto se queda con lo que deje libre el texto, con un mínimo digno
  const conExtras = d.cambios.length || d.incidencias;
  const fotoMin = 150;
  const yFin = pintarColumnaPDF(doc, F, d, xc, 41, wc, alto - fotoMin - 6, false);
  const yf = yFin + (conExtras ? 3 : 2), hf = alto - yf;
  const f = pintarFotoPDF(doc, F, foto, wb, yf, ancho - wb, hf, 'right');
  if(f.x - wb > 9) numeroPaginaPDF(doc, F, pagina, wb + 6, 'left');
  else numeroPaginaPDF(doc, F, pagina, xb, 'left', tintas[1]);
}

// Resumen del grupo a partir de los partidos del libro
function resumenLibro(paginas){
  const jug = new Map();
  const de = (j) => { if(!jug.has(j.clave)) jug.set(j.clave, {nombre:j.etiqueta, partidos:0, victorias:0, goles:0, mejor:0}); return jug.get(j.clave); };
  const r = {goles:0, sinAutor:0, porColor:{}, empates:0, conResultado:0, goleada:null, festival:null, racha:null};
  // guarda el récord y todos los partidos que lo comparten
  const marca = (rec, valor, i) => !valor || (rec && valor < rec.valor) ? rec : (rec && valor === rec.valor ? {valor, en:[...rec.en, i]} : {valor, en:[i]});
  paginas.forEach(({p, d, vigente}, i)=>{
    if(d.hay){
      const {azul, rojo} = {azul:d.azul.goles, rojo:d.rojo.goles};
      const dif = Math.abs(azul - rojo), total = azul + rojo;
      r.conResultado++; r.goles += total; r.sinAutor += d.azul.sinAutor + d.rojo.sinAutor;
      if(d.ganador === 'empate') r.empates++; else { const c = d[d.ganador].camiseta; r.porColor[c] = (r.porColor[c] || 0) + 1; }
      r.goleada = marca(r.goleada, dif, i);
      r.festival = marca(r.festival, total, i);
    }
    estadisticasEfectivasPartido(p).forEach(s=>{
      const j = de(s);
      j.goles += s.goles || 0;
      if((s.goles || 0) > j.mejor) j.mejor = s.goles;
      if((s.goles || 0) > (r.racha ? r.racha.valor : 0)) r.racha = {valor:s.goles, i, nombres:[s.etiqueta]};
      else if(s.goles && r.racha && s.goles === r.racha.valor && !r.racha.nombres.includes(s.etiqueta)) r.racha.nombres.push(s.etiqueta);
      if(vigente && !s.esBaja){ j.partidos++; if(d.ganador === s.equipo) j.victorias++; }
    });
  });
  r.jugadores = [...jug.values()];
  return r;
}

function paginaPortada(doc, F, paginas, r){
  const {ancho, alto, margen} = LIBRO;
  // césped segado a franjas y el círculo central, visto desde arriba
  const franja = alto / 9;
  for(let i = 0; i < 9; i++){ doc.setFillColor(...(i % 2 ? LIBRO.verdeClaro : LIBRO.verde)); doc.rect(0, i*franja, ancho + 1, franja + 0.3, 'F'); }
  const cal = mezclarColor(LIBRO.verde, LIBRO.blanco, 0.82);
  dentroDe(doc, 0, 0, ancho, alto, ()=>{
    doc.setDrawColor(...cal); doc.setLineWidth(1.5);
    doc.line(0, 218, ancho + 1, 218); doc.circle(ancho - 38, 218, 58, 'S');
    doc.setFillColor(...cal); doc.circle(ancho - 38, 218, 1.9, 'F');
  });
  doc.setFont(F.titular, 'bold'); doc.setTextColor(...LIBRO.blanco);
  [['FÚTBOL', 57], ['JUEVES', 100], ['MUNDIAL', 143]].forEach(([t, y])=> textoAjustado(doc, t, margen - 1, y, 128, ancho - margen*2));
  const corta = (f) => rotuloPartido(f, {day:'numeric', month:'long', year:'numeric'});
  const [ini, fin] = [paginas[0].p.fecha, paginas[paginas.length-1].p.fecha];
  doc.setFont(F.titular, 'normal'); doc.setFontSize(19); doc.setTextColor(...LIBRO.blanco);
  if(ini === fin) doc.text(corta(ini), margen, 262);
  else { doc.text(`Del ${corta(ini)}`, margen, 262); doc.text(`al ${corta(fin)}`, margen, 271.5); }
  doc.setFontSize(12);
  doc.text(`${paginas.length} ${paginas.length === 1 ? 'partido' : 'partidos'}${r.goles ? `, ${r.goles} goles` : ''}`, margen, 281);
}

const FILAS_INDICE = 30; // por columna; dos columnas por página
function paginasIndice(doc, F, paginas, primera){
  const {ancho, margen} = LIBRO, wc = (ancho - margen*2 - 12) / 2, alto = 7.6;
  const nPag = Math.ceil(paginas.length / (FILAS_INDICE * 2));
  // con pocos partidos, una sola columna ancha respira mejor
  const una = paginas.length <= FILAS_INDICE;
  for(let k = 0; k < nPag; k++){
    doc.addPage();
    doc.setFont(F.titular, 'bold'); doc.setFontSize(40); doc.setTextColor(...LIBRO.negro);
    doc.text('LOS PARTIDOS', margen, 34);
    paginas.slice(k * FILAS_INDICE * 2, (k+1) * FILAS_INDICE * 2).forEach(({p, d}, j)=>{
      const i = k * FILAS_INDICE * 2 + j, w = una ? ancho - margen*2 : wc;
      const x = margen + (una ? 0 : Math.floor(j / FILAS_INDICE) * (wc + 12));
      const y = 50 + (j % FILAS_INDICE) * alto;
      doc.setDrawColor(...LIBRO.linea); doc.setLineWidth(0.25); doc.line(x, y + 2.6, x + w, y + 2.6);
      doc.setFont(F.titular, 'normal'); doc.setFontSize(10); doc.setTextColor(...LIBRO.gris);
      doc.text(String(i + 1), x, y);
      doc.setTextColor(...LIBRO.negro); doc.setFontSize(11.5);
      const anual = paginas[0].p.fecha.slice(0,4) !== paginas[paginas.length-1].p.fecha.slice(0,4);
      textoAjustado(doc, rotuloPartido(p.fecha, una ? {weekday:'long', day:'numeric', month:'long', ...(anual ? {year:'numeric'} : {})} : {day:'numeric', month:'short', ...(anual ? {year:'2-digit'} : {})}), x + 9, y, 11.5, una ? 80 : 30);
      const xm = x + (una ? 118 : 56);
      if(d.hay){
        const marca = (eq, dx, al)=>{ const gana = d.ganador === eq.eq; doc.setFont(F.titular, gana ? 'bold' : 'normal'); doc.setFontSize(13); doc.setTextColor(...(gana || d.ganador === 'empate' ? LIBRO.negro : LIBRO.gris)); doc.text(String(eq.goles), xm + dx, y, {align: al}); };
        dibujarPuntoCamisetaPDF(doc, d.azul.camiseta, xm - 11, y - 1.7, 1.7); marca(d.azul, -2.5, 'right');
        doc.setFont(F.titular, 'normal'); doc.text('–', xm, y, {align:'center'});
        marca(d.rojo, 2.5, 'left'); dibujarPuntoCamisetaPDF(doc, d.rojo.camiseta, xm + 11, y - 1.7, 1.7);
      }
      doc.setFont(F.titular, 'normal'); doc.setFontSize(10); doc.setTextColor(...LIBRO.gris);
      doc.text(`pág. ${primera + i}`, x + w, y, {align:'right'});
      doc.link(x, y - 5, w, alto, {pageNumber: primera + i});
    });
  }
}

// Clasificación con barras
function rankingPDF(doc, F, titulo, lista, x, y, w, color, filas, alto=7.4){
  if(!lista.length) return y;
  rotuloPDF(doc, F, titulo, x, y, 1.5, LIBRO.negro);
  y += 9;
  const max = lista[0].valor;
  lista.slice(0, filas).forEach((f, i)=>{
    const primero = f.valor === max;
    const wb = Math.max(1.5, (w - 58) * f.valor / max);
    doc.setFont(F.titular, primero ? 'bold' : 'normal'); doc.setTextColor(...LIBRO.negro);
    textoAjustado(doc, f.nombre, x, y, 11.5, 42);
    doc.setFillColor(...(primero ? color : mezclarColor(color, LIBRO.blanco, 0.55)));
    doc.rect(x + 45, y - 3.9, wb, 4.8, 'F');
    doc.setFontSize(12); doc.text(String(f.valor), x + 48 + wb, y);
    y += alto;
  });
  return y;
}

function paginasNumeros(doc, F, paginas, r, primera){
  const {ancho, margen} = LIBRO, w = ancho - margen*2;
  const orden = (campo) => r.jugadores.filter(j => j[campo] > 0).map(j => ({nombre:j.nombre, valor:j[campo]})).sort((a,b)=> b.valor - a.valor || a.nombre.localeCompare(b.nombre));
  const titulo = (t)=>{ doc.addPage(); doc.setFont(F.titular, 'bold'); doc.setFontSize(40); doc.setTextColor(...LIBRO.negro); doc.text(t, margen, 34); };

  const gol = orden('goles');
  if(gol.length){
    titulo('LOS GOLEADORES');
    const top = gol.filter(g => g.valor === gol[0].valor);
    doc.setFillColor(...LIBRO.verde); doc.rect(0, 46, ancho + 1, 58, 'F');
    lineasCampoPDF(doc, 0, 46, ancho, 58, mezclarColor(LIBRO.verde, LIBRO.blanco, 0.22), ancho - 45, 75, 40);
    doc.setFont(F.titular, 'bold'); doc.setTextColor(...LIBRO.blanco); doc.setFontSize(112);
    doc.text(String(gol[0].valor), margen - 1, 91);
    const xn = margen + doc.getTextWidth(String(gol[0].valor)) + 8;
    textoAjustado(doc, top.map(t => t.nombre).join(' y '), xn, 79, 34, ancho - margen - xn);
    doc.setFont(F.titular, 'normal'); doc.setFontSize(13);
    doc.text(top.length > 1 ? 'goles cada uno, máximos goleadores' : 'goles, máximo goleador', xn, 90);
    rankingPDF(doc, F, 'CLASIFICACIÓN', gol, margen, 121, w, LIBRO.verde, 20, 7.5);
  }
  if(gol.length && r.sinAutor){
    doc.setFont(F.texto, 'italic'); doc.setFontSize(10); doc.setTextColor(...LIBRO.gris);
    doc.text(`${r.sinAutor} de los ${r.goles} goles no tienen autor apuntado.`, margen, 284);
  }

  if(!r.jugadores.length && !r.conResultado) return;
  titulo('LOS NÚMEROS');
  let y = 50;
  if(r.conResultado){
    const tramos = Object.entries(r.porColor).sort((a,b)=> b[1] - a[1]).map(([c, n]) => [n, colorFondoLibro(c), `Gana el ${nombreCamiseta(c)}`]);
    if(r.empates) tramos.splice(1, 0, [r.empates, [176,182,178], 'Empate']);
    let x = margen;
    tramos.forEach(([n, c, rotulo])=>{
      const wt = w * n / r.conResultado;
      doc.setFillColor(...c); doc.rect(x, y, wt, 20, 'F');
      doc.setFont(F.titular, 'bold'); doc.setFontSize(26); doc.setTextColor(...tintaSobre(c)); doc.text(String(n), x + Math.min(4, wt * 0.25), y + 13.5);
      doc.setFont(F.titular, 'normal'); doc.setTextColor(...LIBRO.negro);
      textoAjustado(doc, rotulo, x, y + 26.5, 11.5, Math.max(wt - 2, ancho - 4 - x < 26 ? ancho - 4 - x : 12));
      x += wt;
    });
    y += 41;
    const dato = (rec) => rec.en.slice(0, 3).map(i => `${rotuloPartido(paginas[i].p.fecha, {day:'numeric', month:'long'})}, pág. ${primera + i}`).join('\n');
    const marcador = (i) => `${paginas[i].d.azul.goles}–${paginas[i].d.rojo.goles}`;
    const records = [];
    if(r.goleada) records.push(['Mayor goleada', r.goleada.en.length === 1 ? marcador(r.goleada.en[0]) : `Por ${r.goleada.valor}`, dato(r.goleada)]);
    if(r.festival) records.push(['Más goles en un partido', r.festival.en.length === 1 ? marcador(r.festival.en[0]) : String(r.festival.valor), dato(r.festival)]);
    records.push(['Goles por partido', (r.goles / r.conResultado).toLocaleString('es-ES', {maximumFractionDigits:1}), `${r.goles} goles en ${r.conResultado} partidos`]);
    if(r.racha && r.racha.valor > 1) records.push(['Más goles de un jugador', String(r.racha.valor), r.racha.nombres.slice(0, 4).join(', ')]);
    const wr = w / records.length;
    records.forEach(([t, v, det], i)=>{
      const xr = margen + i * wr;
      doc.setFont(F.titular, 'bold'); doc.setTextColor(...LIBRO.negro); textoAjustado(doc, v, xr, y + 9, 32, wr - 5);
      doc.setFont(F.titular, 'normal'); textoAjustado(doc, t, xr, y + 17, 11.5, wr - 5);
      doc.setFont(F.texto, 'italic'); doc.setFontSize(9.5); doc.setTextColor(...LIBRO.gris);
      dibujarParrafoConEmoji(doc, det, xr, y + 22, wr - 5, 9.5, 4.2);
    });
    y += 46;
  }
  const mitad = (w - 12) / 2;
  rankingPDF(doc, F, 'MÁS PARTIDOS', orden('partidos'), margen, y, mitad, LIBRO.verde, 15, 8);
  rankingPDF(doc, F, 'MÁS VICTORIAS', orden('victorias'), margen + mitad + 12, y, mitad, [190,132,30], 15, 8);
}

function paginaFirmas(doc, F){
  const {ancho, margen} = LIBRO;
  doc.addPage();
  doc.setFont(F.titular, 'bold'); doc.setFontSize(40); doc.setTextColor(...LIBRO.negro); doc.text('LAS FIRMAS', margen, 34);
  doc.setFont(F.texto, 'italic'); doc.setFontSize(12); doc.setTextColor(...LIBRO.gris);
  doc.text('Para que la firme todo el grupo en el tercer tiempo.', margen, 43);
  doc.setDrawColor(...LIBRO.linea); doc.setLineWidth(0.3);
  const w = (ancho - margen*2 - 14) / 2;
  for(let i = 0; i < 20; i++){ const x = margen + (i % 2) * (w + 14), y = 72 + Math.floor(i / 2) * 22.5; doc.line(x, y, x + w, y); }
}

function paginaContraportada(doc, F, paginas){
  const {ancho, alto, margen} = LIBRO;
  doc.addPage();
  const franja = alto / 9;
  for(let i = 0; i < 9; i++){ doc.setFillColor(...(i % 2 ? LIBRO.verdeClaro : LIBRO.verde)); doc.rect(0, i*franja, ancho + 1, franja + 0.3, 'F'); }
  dentroDe(doc, 0, 0, ancho, alto, ()=>{ // la otra mitad del círculo de la portada
    doc.setDrawColor(...mezclarColor(LIBRO.verde, LIBRO.blanco, 0.82)); doc.setLineWidth(1.5);
    doc.line(0, 218, ancho + 1, 218); doc.circle(38, 218, 58, 'S'); doc.setFillColor(...mezclarColor(LIBRO.verde, LIBRO.blanco, 0.82)); doc.circle(38, 218, 1.9, 'F');
  });
  // el lema del grupo, si de verdad se repite en las convocatorias
  const veces = paginas.filter(({d}) => /gloria a (todos )?(los jueves y a )?los jugadores/i.test(d.frase)).length;
  doc.setFont(F.titular, 'bold'); doc.setTextColor(...LIBRO.blanco);
  if(veces >= 3){
    textoAjustado(doc, '¡GLORIA A LOS', margen, 48, 62, ancho - margen*2);
    textoAjustado(doc, 'JUGADORES!', margen, 73, 62, ancho - margen*2);
    doc.setFont(F.texto, 'italic'); doc.setFontSize(13);
    doc.text(`Lo dicen ${veces} de las ${paginas.length} convocatorias de este libro.`, margen, 86);
  } else {
    textoAjustado(doc, 'NOS VEMOS EL JUEVES', margen, 48, 48, ancho - margen*2);
  }
}

async function generarLibroPDF(){
  const btn = document.getElementById('btn-generar-libro');
  const statusLibro = document.getElementById('status-libro');
  if(!window.jspdf){ toast('No se pudo cargar la librería de PDF'); return; }

  btn.disabled = true;
  statusLibro.style.display = 'flex';
  statusLibro.innerHTML = '<div class="spinner"></div> Generando el libro...';

  try{
    await Promise.all([cargarDesdeSupabase(), cargarJugadoresCatalogo()]);
    if(estadoCarga === 'error'){ toast('No se pudo generar el libro: error al cargar los partidos'); return; }

    const ordenados = [...partidos].sort((a,b)=> a.fecha < b.fecha ? -1 : 1); // más antiguo primero
    // Incluye cualquier partido con convocatoria o alguna alineación, no solo los que tengan
    // una versión marcada como "vigente" (los importados del histórico pueden no tenerla).
    const paginas = ordenados
      .filter(p => (p.convocatoria.texto && p.convocatoria.texto.trim()) || p.alineaciones.length)
      .map(p => {
        const vigente = p.alineaciones.find(a => a.valida)
          || [...p.alineaciones].sort((a,b) => b.version - a.version)[0]
          || null;
        return { p, vigente, d: datosPartidoLibro(p, vigente) };
      });

    if(paginas.length === 0){
      toast('No hay partidos con datos para incluir en el libro');
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const F = await cargarFuentesLibro(doc);
    doc.setProperties({title: 'Fútbol Jueves Mundial', subject: `Del ${paginas[0].p.fecha} al ${paginas[paginas.length-1].p.fecha}`});
    const resumen = resumenLibro(paginas);
    const primera = 2 + Math.ceil(paginas.length / (FILAS_INDICE * 2)); // página del primer partido

    paginaPortada(doc, F, paginas, resumen);
    paginasIndice(doc, F, paginas, primera);

    let fotosFallidas = 0;
    for(let i=0; i<paginas.length; i++){
      const { p, vigente, d } = paginas[i];
      statusLibro.innerHTML = `<div class="spinner"></div> Preparando partido ${i+1} de ${paginas.length}...`;
      let foto = null;
      if(vigente && vigente.imagen_url){
        try{
          const dataUrl = await urlAImagenBase64(vigente.imagen_url);
          foto = {dataUrl, dims: await medirImagen(dataUrl)};
        }catch(err){
          console.error('No se pudo insertar la imagen en el PDF', err);
          fotosFallidas++;
        }
      }
      doc.addPage();
      if(i % 3 === 2) paginaPartidoColumna(doc, F, d, p, i + 1, foto, primera + i);
      else paginaPartidoBanda(doc, F, d, p, i + 1, foto, primera + i, i % 3 === 0);
      if(doc.outline) doc.outline.add(null, rotuloPartido(p.fecha, {day:'numeric', month:'long', year:'numeric'}), {pageNumber: primera + i});
    }

    paginasNumeros(doc, F, paginas, resumen, primera);
    // página de firmas para que el total sea par y la contraportada quede fuera al imprimir
    if(doc.getNumberOfPages() % 2 === 0) paginaFirmas(doc, F);
    paginaContraportada(doc, F, paginas);

    doc.save('futbol-jueves-mundial.pdf');
    toast(fotosFallidas ? `Libro generado, pero no se pudieron cargar ${fotosFallidas} fotos` : 'Libro generado ✅');
  }catch(err){
    console.error(err);
    toast('Error generando el libro');
  }finally{
    btn.disabled = false;
    statusLibro.style.display = 'none';
  }
}

document.getElementById('btn-generar-libro').addEventListener('click', generarLibroPDF);
