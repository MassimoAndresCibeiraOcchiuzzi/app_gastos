/**
 * Lógica pura del ingreso: a dónde ir después de entrar, qué contraseña se
 * acepta y cómo se cuentan los errores de Supabase Auth. Sin Supabase acá: lo
 * usan los componentes del login y el modal de contraseña.
 */

export const MIN_CONTRASENA = 8;
/** bcrypt, que es lo que usa Supabase Auth, sólo admite 72 bytes. */
export const MAX_BYTES_CONTRASENA = 72;

/**
 * El `?next=` del login, sólo si es una ruta de esta app. "//otro.com" y
 * "/\otro.com" empiezan con "/", pero el navegador los toma como otro sitio:
 * por eso se resuelve la URL y se compara el origen.
 */
export function rutaInterna(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/";
  const base = "https://app.invalid";
  try {
    const url = new URL(next, base);
    if (url.origin !== base) return "/";
    const ruta = `${url.pathname}${url.search}${url.hash}`;
    // "/.//otro.com" se normaliza a "//otro.com".
    return ruta.startsWith("//") ? "/" : ruta;
  } catch {
    return "/";
  }
}

/** El motivo por el que no se puede usar la contraseña, o null si está bien. */
export function errorContrasena(contrasena: string, repetida: string): string | null {
  if (contrasena.length < MIN_CONTRASENA) {
    return `Tiene que tener al menos ${MIN_CONTRASENA} caracteres.`;
  }
  if (new TextEncoder().encode(contrasena).length > MAX_BYTES_CONTRASENA) {
    return "Es demasiado larga.";
  }
  if (contrasena !== repetida) return "Las dos contraseñas no coinciden.";
  return null;
}

/** Lo que interesa de un `AuthError` de Supabase. */
type ErrorAuth = { code?: string; name?: string; message: string };

const MENSAJES: Record<string, string> = {
  invalid_credentials: "El mail o la contraseña no son correctos.",
  email_not_confirmed: "Esa cuenta todavía no está confirmada.",
  user_banned: "Esa cuenta no tiene acceso.",
  // Pedir un link con un mail sin cuenta: con shouldCreateUser en false,
  // Supabase contesta otp_disabled; con los registros cerrados, signup_disabled.
  otp_disabled: "Ese mail no tiene acceso a la app.",
  signup_disabled: "Ese mail no tiene acceso a la app.",
  user_not_found: "Ese mail no tiene acceso a la app.",
  email_address_not_authorized:
    "No podemos mandarle mails a esa dirección. Entrá con tu contraseña.",
  over_email_send_rate_limit: "Se pidieron muchos links. Probá de nuevo en un rato.",
  over_request_rate_limit: "Demasiados intentos. Probá de nuevo en un rato.",
  weak_password: "Esa contraseña es muy fácil de adivinar. Probá con otra.",
  same_password: "Es la misma contraseña que ya tenías.",
  reauthentication_needed: "Por seguridad, salí, volvé a entrar y cambiala enseguida.",
  session_not_found: "Se cerró tu sesión. Volvé a entrar.",
  session_expired: "Se cerró tu sesión. Volvé a entrar.",
};

/** El error de Supabase en palabras claras; si no lo conocemos, el original. */
export function mensajeErrorAcceso(error: ErrorAuth): string {
  if (error.code && Object.hasOwn(MENSAJES, error.code)) return MENSAJES[error.code];
  if (error.name === "AuthSessionMissingError") return MENSAJES.session_expired;
  // Sin conexión no hay código: supabase-js devuelve este error.
  if (error.name === "AuthRetryableFetchError") {
    return "No pudimos conectarnos. Revisá tu conexión y probá de nuevo.";
  }
  return error.message;
}
