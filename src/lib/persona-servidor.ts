import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { Permisos } from "@/lib/personas";
import { createClient } from "@/lib/supabase/server";

/** Los permisos de la persona de la sesión, o null si no se le dieron. */
export async function traerPermisos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  usuarioId: string,
): Promise<Permisos | null> {
  const { data, error } = await supabase
    .from("personas")
    .select("nombre, es_admin, activo, en_casa, puede_importar")
    .eq("usuario_id", usuarioId)
    .maybeSingle();
  // Sin saber los permisos no se sigue: lo muestra app/error.tsx.
  if (error) throw new Error(`No se pudieron leer los permisos: ${error.message}`);
  return data as Permisos | null;
}

/**
 * La puerta de cada pantalla: sin sesión va al login, y con sesión pero sin
 * acceso, a /sin-acceso. Decide qué se muestra; lo que protege los datos es la
 * base, que a una persona sin acceso no le devuelve nada.
 */
export const exigirPersona = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const permisos = await traerPermisos(supabase, user.id);
  if (!permisos?.activo) redirect("/sin-acceso");
  return { usuarioId: user.id, email: user.email, permisos };
});
