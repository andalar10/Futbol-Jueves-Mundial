// Descarga TODA la base de datos y las fotos de Fútbol Jueves Mundial.
// Solo usa la clave pública de la web (los datos son de lectura pública): no hay secretos.
// Uso: node copia.mjs   → crea datos/*.json, fotos/... y restaurar.sql
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';

const URL_BASE = process.env.FJM_URL || 'https://fxgjzfpasyxwiegmiwzb.supabase.co';
const CLAVE = process.env.FJM_CLAVE || 'sb_publishable_xR-MTLBo-EU6l7h54jyPYQ_LqmdN71A';
// En orden: primero las tablas de las que dependen las demás
const TABLAS = ['fjm_jugadores', 'fjm_partidos', 'fjm_alineaciones', 'fjm_jugadores_alineacion', 'fjm_cambios', 'fjm_estadisticas_partido_jugador'];
const CON_NUMERO = ['fjm_jugadores_alineacion', 'fjm_cambios', 'fjm_estadisticas_partido_jugador']; // id automático

async function leerTabla(t) {
  const filas = [];
  for (let desde = 0; ; ) {
    const r = await fetch(`${URL_BASE}/rest/v1/${t}?select=*&order=id&limit=500&offset=${desde}`, { headers: { apikey: CLAVE } });
    if (!r.ok) throw new Error(`${t}: respuesta ${r.status}`);
    const trozo = await r.json();
    if (!trozo.length) return filas;
    filas.push(...trozo);
    desde += trozo.length;
  }
}

const datos = {};
for (const t of TABLAS) datos[t] = await leerTabla(t);
// Si la base de datos aparece vacía, mejor fallar que pisar la última copia buena
if (!datos.fjm_partidos.length || !datos.fjm_jugadores_alineacion.length) throw new Error('La base de datos está vacía: no se guarda la copia');

await mkdir('datos', { recursive: true });
for (const t of TABLAS) await writeFile(`datos/${t}.json`, JSON.stringify(datos[t], null, 1) + '\n');

const marca = '/storage/v1/object/public/fjm-alineaciones/';
let nuevas = 0;
for (const u of new Set(datos.fjm_alineaciones.map((a) => a.imagen_url).filter(Boolean))) {
  if (!u.startsWith(URL_BASE + marca)) continue;
  const ruta = decodeURIComponent(u.slice((URL_BASE + marca).length));
  const destino = path.resolve('fotos', ruta);
  if (!destino.startsWith(path.resolve('fotos') + path.sep)) continue;
  if (await access(destino).then(() => true, () => false)) continue;
  const r = await fetch(u);
  if (!r.ok) { console.warn(`Foto no disponible (${r.status}): ${ruta}`); continue; }
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, Buffer.from(await r.arrayBuffer()));
  nuevas++;
}

// Fichero listo para pegar en Supabase > SQL Editor
const literal = (o) => `'${JSON.stringify(o).replaceAll("'", "''")}'`;
let sql = `-- RESTAURAR la copia de Fútbol Jueves Mundial.
-- OJO: sustituye TODOS los partidos y jugadores actuales por los de esta copia.
-- Las fotos se suben aparte (carpeta fotos/ → Storage > fjm-alineaciones).
begin;
delete from public.fjm_partidos;
delete from public.fjm_jugadores;
`;
for (const t of TABLAS) {
  if (!datos[t].length) continue;
  const cols = Object.keys(datos[t][0]).map((c) => `"${c}"`).join(', ');
  const auto = CON_NUMERO.includes(t);
  sql += `insert into public.${t} (${cols})${auto ? ' overriding system value' : ''} select ${cols} from json_populate_recordset(null::public.${t}, ${literal(datos[t])}::json);\n`;
  if (auto) sql += `select setval(pg_get_serial_sequence('public.${t}', 'id'), (select max(id) from public.${t}));\n`;
}
sql += 'commit;\n';
await writeFile('restaurar.sql', sql);
console.log(TABLAS.map((t) => `${t}: ${datos[t].length}`).join(' · '), `· fotos nuevas: ${nuevas}`);
