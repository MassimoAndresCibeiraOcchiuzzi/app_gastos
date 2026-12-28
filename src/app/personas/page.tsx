import { redirect } from "next/navigation";
import Encabezado from "@/components/encabezado";
import EditorPersona from "@/components/editor-persona";
import Navegacion from "@/components/navegacion";
import { traerPersonas } from "@/lib/consultas";
import { mesActual } from "@/lib/formato";
import { exigirPersona } from "@/lib/persona-servidor";

export const metadata = { title: "Personas" };

export default async function Personas() {
  const { email, permisos } = await exigirPersona();
  if (!permisos.es_admin) redirect("/");

  const { personas, error } = await traerPersonas();

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-8">
      <Encabezado email={email} permisos={permisos} />
      <Navegacion mes={mesActual()} permisos={permisos} />

      <div>
        <h2 className="text-lg font-semibold">Personas</h2>
        <p className="mt-1 text-sm opacity-60">
          Quién entra a la app y qué puede hacer. Las cuentas nuevas se crean en
          Supabase y aparecen acá sin ningún permiso.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 p-4 text-sm text-rose-600 dark:text-rose-400"
        >
          No pudimos traer las personas: {error}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {personas.map((p) => (
            <EditorPersona key={p.usuario_id} persona={p} />
          ))}
        </ul>
      )}
    </main>
  );
}
