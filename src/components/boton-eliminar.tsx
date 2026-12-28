"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { eliminarTransaccion } from "@/app/actions/transacciones";
import { llamarAccion } from "@/lib/accion";

/**
 * La × de cada fila de Movimientos: pide confirmación en un modal propio (nada
 * de window.confirm, que no anda en la PWA instalada) y recién ahí borra.
 * "Cancelar" va primero para que el foco inicial del modal no caiga en borrar.
 */
export default function BotonEliminar({
  id,
  descripcion,
}: {
  id: string;
  descripcion: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [eliminando, iniciarEliminacion] = useTransition();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (abierto && !dlg.open) dlg.showModal();
    else if (!abierto && dlg.open) dlg.close();
  }, [abierto]);

  function eliminar() {
    setError(null);
    iniciarEliminacion(async () => {
      const resultado = await llamarAccion(() => eliminarTransaccion(id));
      // Si falló, el modal queda abierto con el motivo.
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      // Si se borró, la fila (y este modal) desaparecen con la revalidación.
      setAbierto(false);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        disabled={eliminando}
        aria-label={`Eliminar ${descripcion}`}
        title="Eliminar"
        className="flex h-8 w-8 items-center justify-center rounded-lg text-base leading-none opacity-40 transition hover:bg-rose-500/10 hover:text-rose-600 hover:opacity-100 disabled:opacity-20 dark:hover:text-rose-400"
      >
        {eliminando ? "…" : "×"}
      </button>

      <dialog
        ref={dialogRef}
        role="alertdialog"
        onClose={() => setAbierto(false)}
        aria-labelledby={`eliminar-${id}`}
        aria-describedby={`eliminar-detalle-${id}`}
        className="m-auto w-[min(24rem,92vw)] rounded-xl border border-black/10 bg-background p-0 text-foreground backdrop:bg-black/40 dark:border-white/15"
      >
        <div className="flex flex-col gap-4 p-5">
          <div>
            <h2 id={`eliminar-${id}`} className="text-base font-semibold">
              ¿Eliminar este movimiento?
            </h2>
            <p
              id={`eliminar-detalle-${id}`}
              className="mt-1 text-sm break-words opacity-70"
            >
              “{descripcion}” se borra y no se puede deshacer.
            </p>
          </div>
          {error && (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAbierto(false)}
              disabled={eliminando}
              className="rounded-lg border border-black/15 px-4 py-2 text-sm hover:bg-black/5 disabled:opacity-40 dark:border-white/20 dark:hover:bg-white/10"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={eliminar}
              disabled={eliminando}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-700 active:scale-[.99] disabled:opacity-60"
            >
              {eliminando ? "Eliminando…" : "Eliminar"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
