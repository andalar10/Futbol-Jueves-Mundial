// Lee una alineación con la IA. Solo para editores con sesión iniciada, con
// límite diario y solo sobre fotos guardadas en nuestro propio almacén.
// Desplegar con la verificación de JWT ACTIVADA (verify_jwt = true).

const MAX_BASE64 = 7_000_000; // unos 5 MB de foto

const PROMPT = `Esta imagen es una alineación de fútbol generada con un "squad builder": dos equipos enfrentados en un campo vertical, cada jugador representado por una camiseta de color con su nombre encima. Un equipo ataca hacia arriba (portero arriba) y el otro hacia abajo (portero abajo).

Devuelve EXCLUSIVAMENTE un JSON válido (sin texto adicional, sin markdown, sin backticks) con esta forma exacta:
{
  "equipos": [
    {
      "color": "azul" | "rojo" | otro color de camiseta que veas,
      "jugadores": [
        {"nombre": "nombre exacto tal cual aparece, incluye apodos o símbolos como ⚡ si están junto al nombre", "posicion": "portero" | "defensa" | "medio" | "delantero"}
      ]
    }
  ]
}

Incluye TODOS los jugadores visibles de ambos equipos, en el orden en que aparecen de arriba a abajo. Infiere la posición por su fila en el campo (portero en la portería, defensas en la línea siguiente, medios en el centro, delantero cerca del centro del campo).`;

function clavePublica(): string {
  try {
    const nuevas = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (nuevas.default) return nuevas.default;
  } catch { /* se usa la antigua */ }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? "";
}

Deno.serve(async (req) => {
  const cabeceras: Record<string, string> = {
    // "*" es seguro aquí: el permiso va en la sesión del editor, no en cookies
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
  const responder = (status: number, cuerpo: unknown) =>
    new Response(JSON.stringify(cuerpo), { status, headers: cabeceras });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabeceras });
  if (req.method !== "POST") return responder(405, { error: "Método no permitido" });

  try {
    const base = Deno.env.get("SUPABASE_URL")!;
    const autorizacion = req.headers.get("authorization") ?? "";
    if (!autorizacion) return responder(401, { error: "Inicia sesión para usar la lectura automática" });

    // 1) Qué foto es: se comprueba antes de gastar una lectura
    const cuerpo = await req.json().catch(() => null);
    let origenImagen;
    if (typeof cuerpo?.image_url === "string") {
      const url = URL.canParse(cuerpo.image_url) ? new URL(cuerpo.image_url) : null;
      const carpeta = "/storage/v1/object/public/fjm-alineaciones/";
      if (!url || url.origin !== new URL(base).origin || !url.pathname.startsWith(carpeta)) {
        return responder(400, { error: "Foto no válida" });
      }
      origenImagen = { type: "url", url: url.origin + url.pathname };
    } else if (typeof cuerpo?.image_base64 === "string" && cuerpo.image_base64.length <= MAX_BASE64) {
      origenImagen = { type: "base64", media_type: "image/jpeg", data: cuerpo.image_base64 };
    } else {
      return responder(400, { error: "Foto no válida" });
    }

    // 2) Quién es y si le quedan lecturas hoy (lo decide la base de datos)
    const permiso = await fetch(`${base}/rest/v1/rpc/fjm_registrar_lectura_ia`, {
      method: "POST",
      headers: { "content-type": "application/json", "apikey": clavePublica(), "authorization": autorizacion },
      body: "{}",
    });
    if (!permiso.ok) {
      console.error("Permiso denegado", permiso.status, await permiso.text());
      return responder(401, { error: "Inicia sesión para usar la lectura automática" });
    }
    const resultado = await permiso.json();
    if (resultado === "limite") return responder(429, { error: "Límite diario de lecturas alcanzado" });
    if (resultado !== "ok") return responder(403, { error: "Tu cuenta no puede usar la lectura automática" });

    // 3) Lectura
    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      console.error("Falta el secreto ANTHROPIC_API_KEY");
      return responder(500, { error: "La lectura automática no está disponible" });
    }
    const respuesta = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 1000,
        messages: [{ role: "user", content: [{ type: "image", source: origenImagen }, { type: "text", text: PROMPT }] }],
      }),
    });
    const datos = await respuesta.json();
    if (!respuesta.ok) {
      // El detalle se queda en los registros de Supabase, no sale a la web
      console.error("Error de la IA", respuesta.status, JSON.stringify(datos));
      return responder(502, { error: "No se pudo leer la foto" });
    }
    return responder(200, { content: datos.content });
  } catch (err) {
    console.error(err);
    return responder(500, { error: "No se pudo leer la foto" });
  }
});
