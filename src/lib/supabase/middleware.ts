import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Rutas accesibles sin sesión iniciada. */
const RUTAS_PUBLICAS = ["/login", "/auth"];

/**
 * Una redirección que conserva las cookies que Supabase renovó (o borró) en
 * este request: una respuesta nueva no las trae, y el navegador se quedaría
 * con un token viejo.
 */
function redirigir(url: URL, supabaseResponse: NextResponse): NextResponse {
  const respuesta = NextResponse.redirect(url);
  supabaseResponse.cookies.getAll().forEach((c) => respuesta.cookies.set(c));
  return respuesta;
}

/**
 * Refresca el token de sesión en cada request y protege las rutas privadas.
 * Importante: devolver siempre el `supabaseResponse` para no perder las cookies.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // No poner código entre createServerClient y getUser(): puede provocar
  // deslogueos aleatorios difíciles de debuggear.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const esPublica = RUTAS_PUBLICAS.some(
    (ruta) => pathname === ruta || pathname.startsWith(`${ruta}/`),
  );

  if (!user && !esPublica) {
    // Una server action no se redirige: el navegador espera la respuesta de la
    // acción y con un redirect al login la pantalla se rompía y se perdía lo
    // cargado. Cada acción chequea la sesión y devuelve "Se cerró tu sesión",
    // y las páginas chequean la suya, así que dejarla pasar no expone nada.
    if (request.method === "POST" && request.headers.has("next-action")) {
      return supabaseResponse;
    }

    // Una ruta de API tampoco: quien la llama espera datos, no el HTML del
    // login, y volver a "/api/…" después de entrar no lleva a ninguna pantalla.
    if (pathname.startsWith("/api/")) {
      const respuesta = NextResponse.json(
        { error: "Se cerró tu sesión. Volvé a entrar." },
        { status: 401 },
      );
      supabaseResponse.cookies.getAll().forEach((c) => respuesta.cookies.set(c));
      return respuesta;
    }

    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return redirigir(url, supabaseResponse);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return redirigir(url, supabaseResponse);
  }

  return supabaseResponse;
}
