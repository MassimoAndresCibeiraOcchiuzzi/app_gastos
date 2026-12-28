import type { GastoCasa, PersonaCasa } from "@/lib/casa";
import { formatearARS, formatearFechaCorta } from "@/lib/formato";
import { colorPersona } from "./reparto-casa";

/** Los gastos de la casa del mes, con quién pagó cada uno. Sólo lectura. */
export default function ListaCasa({
  gastos,
  personas,
}: {
  gastos: GastoCasa[];
  personas: PersonaCasa[];
}) {
  if (gastos.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-black/15 p-8 text-center text-sm opacity-60 dark:border-white/20">
        No hay gastos de la casa en este mes. Se agregan desde Movimientos,
        tildando &quot;Gasto de la casa&quot;.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-black/10 overflow-hidden rounded-xl border border-black/10 dark:divide-white/10 dark:border-white/15">
      {gastos.map((g) => {
        const indice = personas.findIndex((p) => p.usuario_id === g.usuario_id);
        return (
          <li key={g.id} className="flex items-center gap-3 px-3 py-2.5">
            <div
              aria-hidden
              className="w-11 shrink-0 text-center text-xs tabular-nums opacity-60"
            >
              {formatearFechaCorta(g.fecha)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm">{g.descripcion}</div>
              <div className="flex items-center gap-1.5 text-xs">
                <span
                  aria-hidden
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: colorPersona(Math.max(indice, 0)) }}
                />
                <span className="truncate opacity-60">
                  {[personas[indice]?.nombre, g.categoria].filter(Boolean).join(" · ")}
                </span>
              </div>
            </div>
            <div className="shrink-0 text-sm font-medium tabular-nums">
              {formatearARS(g.monto)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
