"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MIN_CONTRASENA, errorContrasena, mensajeErrorAcceso } from "@/lib/acceso";

const INPUT =
  "mt-1 w-full rounded-lg border border-black/15 bg-transparent px-3 py-2.5 text-sm outline-none focus:border-black/40 dark:border-white/20 dark:focus:border-white/50";

/**
 * Crear o cambiar la contraseña con la sesión abierta. Va directo del
 * navegador a Supabase Auth: la contraseña no pasa por nuestro servidor.
 */
export default function BotonContrasena({ email }: { email?: string }) {
  const [abierto, setAbierto] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (abierto && !dlg.open) dlg.showModal();
    else if (!abierto && dlg.open) dlg.close();
  }, [abierto]);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="rounded-lg border border-black/15 px-3 py-1.5 text-sm transition-colors hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
      >
        Contraseña
      </button>

      <dialog
        ref={dialogRef}
        onClose={() => setAbierto(false)}
        aria-labelledby="titulo-contrasena"
        className="m-auto w-[min(24rem,92vw)] rounded-xl border border-black/10 bg-background p-0 text-foreground backdrop:bg-black/40 dark:border-white/15"
      >
        {/* Se monta al abrir: cada apertura arranca vacía. */}
        {abierto && <Formulario email={email} onCerrar={() => setAbierto(false)} />}
      </dialog>
    </>
  );
}

function Formulario({ email, onCerrar }: { email?: string; onCerrar: () => void }) {
  const [contrasena, setContrasena] = useState("");
  const [repetida, setRepetida] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [guardada, setGuardada] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problema = errorContrasena(contrasena, repetida);
    setError(problema);
    if (problema) return;

    setGuardando(true);
    const { error } = await createClient().auth.updateUser({ password: contrasena });
    setGuardando(false);
    if (error) setError(mensajeErrorAcceso(error));
    else setGuardada(true);
  }

  return (
    <div className="flex flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-4">
        <h2 id="titulo-contrasena" className="text-base font-semibold">
          Tu contraseña
        </h2>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="rounded-lg px-2 py-1 text-lg leading-none opacity-60 hover:bg-black/5 dark:hover:bg-white/10"
        >
          ✕
        </button>
      </div>

      {guardada ? (
        <>
          <p role="status" className="text-sm">
            Listo, guardamos tu contraseña. La próxima vez entrá con tu email y con ella.
          </p>
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background transition hover:opacity-90"
          >
            Cerrar
          </button>
        </>
      ) : (
        <form onSubmit={guardar} className="flex flex-col gap-3">
          <p className="text-sm opacity-70">
            Creá tu contraseña o cambiá la que tenés. Mínimo {MIN_CONTRASENA} caracteres.
          </p>
          {/* Para que el gestor de contraseñas sepa de qué cuenta es. */}
          <input
            type="email"
            name="email"
            autoComplete="username"
            value={email ?? ""}
            readOnly
            hidden
          />
          <label className="text-sm font-medium">
            Contraseña nueva
            <input
              type="password"
              required
              autoComplete="new-password"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              className={INPUT}
            />
          </label>
          <label className="text-sm font-medium">
            Repetila
            <input
              type="password"
              required
              autoComplete="new-password"
              value={repetida}
              onChange={(e) => setRepetida(e.target.value)}
              className={INPUT}
            />
          </label>
          <button
            type="submit"
            disabled={guardando}
            className="rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background transition hover:opacity-90 active:scale-[.99] disabled:opacity-50 disabled:active:scale-100"
          >
            {guardando ? "Guardando…" : "Guardar contraseña"}
          </button>
          {error && (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
