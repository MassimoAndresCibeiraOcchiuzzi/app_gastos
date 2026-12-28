import type { AporteCasa } from "@/lib/casa";
import { formatearARS } from "@/lib/formato";

/** Un color por persona, en el orden de la lista. */
export const colorPersona = (indice: number) => `var(--viz-${(indice % 8) + 1})`;

/** Total de la casa en el mes y cuánto puso cada uno, en pesos y porcentaje. */
export default function RepartoCasa({
  total,
  aportes,
}: {
  total: number;
  aportes: AporteCasa[];
}) {
  return (
    <section
      aria-label="Resumen de la casa"
      className="rounded-xl border border-black/10 p-4 dark:border-white/15"
    >
      <div className="text-xs opacity-60">Gastaron en total</div>
      <div className="fuente-display mt-1 text-2xl font-semibold tabular-nums">
        {formatearARS(total)}
      </div>

      {total > 0 && (
        <div aria-hidden className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
          {aportes.map((a, i) =>
            a.monto > 0 ? (
              <div
                key={a.usuario_id}
                style={{ flexGrow: a.monto, flexBasis: 0, background: colorPersona(i) }}
              />
            ) : null,
          )}
        </div>
      )}

      <ul className="mt-4 flex flex-col gap-2">
        {aportes.map((a, i) => (
          <li key={a.usuario_id} className="flex items-center gap-2.5 text-sm">
            <span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: colorPersona(i) }}
            />
            <span className="min-w-0 flex-1 truncate">{a.nombre}</span>
            <span className="shrink-0 tabular-nums">{formatearARS(a.monto)}</span>
            <span className="w-11 shrink-0 text-right font-medium tabular-nums">
              {a.porcentaje}%
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
