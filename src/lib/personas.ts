/** Permisos de cada persona (ver supabase/casa.sql). Puro, sin Supabase. */

export const MAX_NOMBRE = 40;

export type Permisos = {
  nombre: string;
  es_admin: boolean;
  activo: boolean;
  en_casa: boolean;
  puede_importar: boolean;
};

/** Una cuenta en la pantalla Personas. Sin permisos dados, `nombre` es "". */
export type Persona = Permisos & { usuario_id: string; email: string };

export type EntradaPersona = Omit<Permisos, "es_admin"> & { usuario_id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Revisa lo que manda la pantalla. La base vuelve a controlar quién lo pide. */
export function validarPersona(
  entrada: unknown,
): { ok: true; valor: EntradaPersona } | { ok: false; error: string } {
  const e = (entrada ?? {}) as Record<string, unknown>;
  if (typeof e.usuario_id !== "string" || !UUID.test(e.usuario_id)) {
    return { ok: false, error: "No encontramos esa cuenta." };
  }
  const nombre = typeof e.nombre === "string" ? e.nombre.trim() : "";
  if (nombre === "") return { ok: false, error: "Poné un nombre." };
  if (nombre.length > MAX_NOMBRE) {
    return { ok: false, error: `El nombre puede tener hasta ${MAX_NOMBRE} caracteres.` };
  }
  return {
    ok: true,
    valor: {
      usuario_id: e.usuario_id,
      nombre,
      activo: e.activo === true,
      en_casa: e.en_casa === true,
      puede_importar: e.puede_importar === true,
    },
  };
}
