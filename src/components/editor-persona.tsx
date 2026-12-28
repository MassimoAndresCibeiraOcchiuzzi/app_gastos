"use client";

import { useState, useTransition } from "react";
import { guardarPersona } from "@/app/actions/personas";
import { llamarAccion } from "@/lib/accion";
import { MAX_NOMBRE, type Persona } from "@/lib/personas";
import { CAMPO } from "@/lib/ui";

/** Una cuenta de la pantalla Personas, con su nombre y sus permisos. */
export default function EditorPersona({ persona }: { persona: Persona }) {
  const [valores, setValores] = useState({
    nombre: persona.nombre,
    activo: persona.activo,
    en_casa: persona.en_casa,
    puede_importar: persona.puede_importar,
  });
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [guardando, iniciar] = useTransition();

  function cambiar(cambio: Partial<typeof valores>) {
    setValores((v) => ({ ...v, ...cambio }));
    setGuardado(false);
  }

  function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    iniciar(async () => {
      const resultado = await llamarAccion(() =>
        guardarPersona({ usuario_id: persona.usuario_id, ...valores }),
      );
      setGuardado(resultado.ok);
      if (!resultado.ok) setError(resultado.error);
    });
  }

  const idNombre = `nombre-${persona.usuario_id}`;

  return (
    <li className="rounded-xl border border-black/10 p-4 dark:border-white/15">
      <form onSubmit={guardar} className="flex flex-col gap-3">
        <p className="text-sm break-all">
          {persona.email}
          {persona.es_admin && <span className="opacity-60"> · Administrador</span>}
        </p>

        <div>
          <label htmlFor={idNombre} className="text-xs font-medium opacity-70">
            Nombre
          </label>
          <input
            id={idNombre}
            type="text"
            required
            maxLength={MAX_NOMBRE}
            autoComplete="off"
            value={valores.nombre}
            onChange={(e) => cambiar({ nombre: e.target.value })}
            className={`${CAMPO} mt-1`}
          />
        </div>

        <Permiso
          etiqueta="Puede entrar"
          detalle={
            persona.es_admin
              ? "El administrador siempre puede."
              : "Si lo apagás pierde el acceso, pero sus datos no se borran."
          }
          activo={valores.activo}
          bloqueado={persona.es_admin}
          onChange={(activo) => cambiar({ activo })}
        />
        <Permiso
          etiqueta="Vive en la casa"
          detalle="Ve la pestaña Casa y puede marcar gastos de la casa."
          activo={valores.en_casa}
          onChange={(en_casa) => cambiar({ en_casa })}
        />
        <Permiso
          etiqueta="Puede importar PDF"
          detalle="Cada importación gasta de la clave de Anthropic."
          activo={valores.puede_importar}
          onChange={(puede_importar) => cambiar({ puede_importar })}
        />

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={guardando}
            className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:opacity-90 active:scale-[.99] disabled:opacity-50"
          >
            {guardando ? "Guardando…" : "Guardar"}
          </button>
          <p aria-live="polite" className="text-sm opacity-60">
            {guardado ? "Guardado." : ""}
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}
      </form>
    </li>
  );
}

function Permiso({
  etiqueta,
  detalle,
  activo,
  bloqueado = false,
  onChange,
}: {
  etiqueta: string;
  detalle: string;
  activo: boolean;
  bloqueado?: boolean;
  onChange: (activo: boolean) => void;
}) {
  return (
    <label className={`flex items-start gap-2.5 ${bloqueado ? "" : "cursor-pointer"}`}>
      <input
        type="checkbox"
        checked={activo}
        disabled={bloqueado}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-current"
      />
      <span className="text-sm">
        {etiqueta}
        <span className="block text-xs opacity-60">{detalle}</span>
      </span>
    </label>
  );
}
