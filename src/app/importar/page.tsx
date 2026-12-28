import { redirect } from "next/navigation";
import { traerCategoriasUsuario } from "@/lib/consultas";
import Encabezado from "@/components/encabezado";
import ImportarPdf from "@/components/importar-pdf";
import Navegacion from "@/components/navegacion";
import { esMesValido, mesActual } from "@/lib/formato";
import { exigirPersona } from "@/lib/persona-servidor";

export const metadata = { title: "Importar resumen" };

export default async function Importar({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const { email, permisos } = await exigirPersona();
  if (!permisos.puede_importar) redirect("/");

  const { mes: mesPedido } = await searchParams;
  // El `mes` de la URL sólo mantiene la navegación coherente entre pestañas.
  // El del resumen arranca en el mes actual y, al analizar el PDF, pasa al mes
  // de su CIERRE ACTUAL (ver ImportarPdf).
  const mes = esMesValido(mesPedido) ? mesPedido : mesActual();
  const categoriasUsuario = await traerCategoriasUsuario();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-8">
      <Encabezado email={email} permisos={permisos} />
      <Navegacion mes={mes} permisos={permisos} />

      <div>
        <h1 className="text-lg font-semibold">Importar resumen</h1>
        <p className="mt-1 text-sm opacity-60">
          Subí el PDF y la IA extrae los movimientos; el mes de cierre del
          resumen se completa solo con el que trae el PDF. Los revisás, corregís lo que haga falta y recién ahí se
          guardan.
        </p>
      </div>

      <ImportarPdf
        mesPorDefecto={mesActual()}
        categoriasIniciales={categoriasUsuario}
        enCasa={permisos.en_casa}
      />
    </main>
  );
}
