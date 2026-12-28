import { redirect } from "next/navigation";
import Encabezado from "@/components/encabezado";
import ListaCasa from "@/components/lista-casa";
import Navegacion from "@/components/navegacion";
import RepartoCasa from "@/components/reparto-casa";
import SelectorMes from "@/components/selector-mes";
import { resumenCasa } from "@/lib/casa";
import { traerCasa } from "@/lib/consultas";
import { esMesValido, mesActual, rangoMes } from "@/lib/formato";
import { exigirPersona } from "@/lib/persona-servidor";

export const metadata = { title: "Casa" };

export default async function Casa({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const { email, permisos } = await exigirPersona();
  if (!permisos.en_casa) redirect("/");

  const { mes: mesPedido } = await searchParams;
  const mesDeHoy = mesActual();
  const mes = esMesValido(mesPedido) ? mesPedido : mesDeHoy;

  const { gastos, personas, error } = await traerCasa(rangoMes(mes));
  const { total, aportes } = resumenCasa(gastos, personas);

  return (
    <main className="viz mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-8">
      <Encabezado email={email} permisos={permisos} />
      <Navegacion mes={mes} permisos={permisos} />
      <SelectorMes mes={mes} mesDeHoy={mesDeHoy} />

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 p-4 text-sm text-rose-600 dark:text-rose-400"
        >
          No pudimos traer los gastos de la casa: {error}
        </p>
      ) : (
        <>
          <RepartoCasa total={total} aportes={aportes} />
          <h2 className="text-sm font-medium">Gastos de la casa</h2>
          <ListaCasa gastos={gastos} personas={personas} />
        </>
      )}
    </main>
  );
}
