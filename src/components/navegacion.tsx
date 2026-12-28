"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Permisos } from "@/lib/personas";

const SECCIONES: { href: string; etiqueta: string; permiso?: "en_casa" | "puede_importar" }[] = [
  { href: "/", etiqueta: "Movimientos" },
  { href: "/dashboard", etiqueta: "Dashboard" },
  { href: "/casa", etiqueta: "Casa", permiso: "en_casa" },
  { href: "/importar", etiqueta: "Importar", permiso: "puede_importar" },
];

/**
 * Tabs entre las pantallas que esta persona puede usar, manteniendo el mes que
 * estás mirando.
 */
export default function Navegacion({ mes, permisos }: { mes: string; permisos: Permisos }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Secciones"
      className="flex gap-1 rounded-xl border border-black/10 p-1 dark:border-white/15"
    >
      {SECCIONES.filter((s) => !s.permiso || permisos[s.permiso]).map(({ href, etiqueta }) => {
        const activa = pathname === href;
        return (
          <Link
            key={href}
            href={`${href}?mes=${mes}`}
            aria-current={activa ? "page" : undefined}
            className={`flex-1 rounded-lg px-2 py-1.5 text-center text-sm transition-colors ${
              activa
                ? "bg-foreground font-medium text-background"
                : "hover:bg-black/5 dark:hover:bg-white/10"
            }`}
          >
            {etiqueta}
          </Link>
        );
      })}
    </nav>
  );
}
