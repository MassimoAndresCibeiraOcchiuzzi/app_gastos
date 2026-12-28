import Link from "next/link";
import { cerrarSesion } from "@/app/auth/actions";
import type { Permisos } from "@/lib/personas";
import BotonContrasena from "./boton-contrasena";

export default function Encabezado({
  email,
  permisos,
}: {
  email?: string;
  permisos: Permisos;
}) {
  return (
    <header className="flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Gastos</h1>
        <p className="mt-0.5 text-xs break-all opacity-60">{email}</p>
        {permisos.es_admin && (
          <Link
            href="/personas"
            className="mt-1 inline-block text-xs underline underline-offset-4 opacity-60 hover:opacity-100"
          >
            Personas
          </Link>
        )}
      </div>
      <div className="flex shrink-0 gap-2">
        <BotonContrasena email={email} />
        <form action={cerrarSesion}>
          <button
            type="submit"
            className="rounded-lg border border-black/15 px-3 py-1.5 text-sm transition-colors hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
          >
            Salir
          </button>
        </form>
      </div>
    </header>
  );
}
