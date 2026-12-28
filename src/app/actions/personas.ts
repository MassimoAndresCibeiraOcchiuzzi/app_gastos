"use server";

import { revalidatePath } from "next/cache";
import { validarPersona, type EntradaPersona } from "@/lib/personas";
import { createClient } from "@/lib/supabase/server";

export type ResultadoPersona = { ok: true } | { ok: false; error: string };

/**
 * Guarda el nombre y los permisos de una cuenta. Que quien lo pide sea el
 * administrador lo controla la base (`guardar_persona`, supabase/casa.sql), y
 * el permiso de administrador no se puede dar por acá.
 */
export async function guardarPersona(entrada: EntradaPersona): Promise<ResultadoPersona> {
  const resultado = validarPersona(entrada);
  if (!resultado.ok) return resultado;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Se cerró tu sesión. Volvé a entrar." };

  const { usuario_id, nombre, activo, en_casa, puede_importar } = resultado.valor;
  const { error } = await supabase.rpc("guardar_persona", {
    p_usuario_id: usuario_id,
    p_nombre: nombre,
    p_activo: activo,
    p_en_casa: en_casa,
    p_puede_importar: puede_importar,
  });
  if (error) {
    return {
      ok: false,
      error:
        error.code === "23514"
          ? "Al administrador no se le puede quitar el acceso."
          : error.message,
    };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
