import { redirect } from "next/navigation";
import { cerrarSesion } from "@/app/auth/actions";
import PantallaEstado, { BOTON_PRINCIPAL } from "@/components/pantalla-estado";
import { traerPermisos } from "@/lib/persona-servidor";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Sin acceso" };

export default async function SinAcceso() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if ((await traerPermisos(supabase, user.id))?.activo) redirect("/");

  return (
    <PantallaEstado
      titulo="Tu cuenta no tiene acceso"
      mensaje="Pedile a quien administra la app que te lo dé. Después volvé a abrirla."
      detalle={user.email}
    >
      <form action={cerrarSesion}>
        <button type="submit" className={BOTON_PRINCIPAL}>
          Salir
        </button>
      </form>
    </PantallaEstado>
  );
}
