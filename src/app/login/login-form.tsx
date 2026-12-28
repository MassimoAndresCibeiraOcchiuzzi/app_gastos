"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { mensajeErrorAcceso, rutaInterna } from "@/lib/acceso";

type Modo = "contrasena" | "link";
type Estado = "idle" | "enviando" | "enviado";

const INPUT =
  "rounded-lg border border-black/15 bg-transparent px-3 py-2.5 text-sm outline-none focus:border-black/40 dark:border-white/20 dark:focus:border-white/50";

/**
 * Entrar con mail y contraseña, o pedir un link por mail (para quien todavía
 * no creó su contraseña o la olvidó). Ninguno de los dos crea cuentas: las da
 * de alta el administrador en Supabase.
 */
export default function LoginForm() {
  const next = rutaInterna(useSearchParams().get("next"));

  const [modo, setModo] = useState<Modo>("contrasena");
  const [email, setEmail] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [estado, setEstado] = useState<Estado>("idle");
  const [error, setError] = useState<string | null>(null);

  function cambiarModo(nuevo: Modo) {
    setModo(nuevo);
    setEstado("idle");
    setError(null);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEstado("enviando");
    setError(null);

    const supabase = createClient();

    if (modo === "contrasena") {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: contrasena,
      });
      if (error) {
        setEstado("idle");
        setError(mensajeErrorAcceso(error));
        return;
      }
      // Carga completa y no router.push: así el servidor arma la pantalla con
      // las cookies de la sesión nueva, sin nada guardado de antes de entrar.
      window.location.replace(next);
      return;
    }

    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        shouldCreateUser: false,
      },
    });
    if (error) {
      setEstado("idle");
      setError(mensajeErrorAcceso(error));
      return;
    }
    setEstado("enviado");
  }

  if (estado === "enviado") {
    return (
      <div className="rounded-lg border border-black/10 p-6 text-center dark:border-white/15">
        <p className="text-sm">
          Te mandamos un link a <strong className="break-all">{email}</strong>.
        </p>
        <p className="mt-2 text-sm opacity-70">
          Abrilo en este mismo navegador para entrar. Si no lo ves, revisá spam.
        </p>
        <button
          type="button"
          onClick={() => cambiarModo("contrasena")}
          className="mt-4 text-sm underline underline-offset-4 opacity-70 hover:opacity-100"
        >
          Volver
        </button>
      </div>
    );
  }

  const enviando = estado === "enviando";
  const conContrasena = modo === "contrasena";

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm font-medium">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="username"
        placeholder="vos@ejemplo.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className={INPUT}
      />

      {conContrasena ? (
        <>
          <label htmlFor="contrasena" className="text-sm font-medium">
            Contraseña
          </label>
          <input
            id="contrasena"
            name="contrasena"
            type="password"
            required
            autoComplete="current-password"
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            className={INPUT}
          />
        </>
      ) : (
        <p className="text-sm opacity-70">
          Te mandamos un link para entrar sin contraseña. Adentro podés crear una nueva.
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background transition hover:opacity-90 active:scale-[.99] disabled:opacity-50 disabled:active:scale-100"
      >
        {conContrasena
          ? enviando
            ? "Entrando…"
            : "Entrar"
          : enviando
            ? "Enviando…"
            : "Enviarme el link"}
      </button>

      {error && (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={enviando}
        onClick={() => cambiarModo(conContrasena ? "link" : "contrasena")}
        className="mt-1 self-center py-1 text-sm underline underline-offset-4 opacity-70 hover:opacity-100 disabled:opacity-40"
      >
        {conContrasena
          ? "No tengo contraseña o la olvidé"
          : "Entrar con contraseña"}
      </button>
    </form>
  );
}
