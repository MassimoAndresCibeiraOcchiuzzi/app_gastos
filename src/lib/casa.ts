import { CATEGORIA_AJUSTES } from "./categorias";
import { redondearCentavos } from "./formato";

/**
 * Gastos de la casa: lo que cada uno marcó como compartido. Puro (sin
 * Supabase). La marca no toca ningún total personal.
 */

/** Un gasto compartido, como lo devuelve `gastos_casa` (supabase/casa.sql). */
export type GastoCasa = {
  id: string;
  fecha: string;
  descripcion: string;
  monto: number;
  categoria: string | null;
  usuario_id: string;
};

export type PersonaCasa = { usuario_id: string; nombre: string };

export type AporteCasa = PersonaCasa & {
  monto: number;
  /** Entero. Los de todos suman 100, salvo que no haya gastos: ahí son 0. */
  porcentaje: number;
};

/** Sólo un gasto real se comparte: ni ingresos ni el ajuste de impuestos. */
export function admiteCasa(tipo: string, categoria: string): boolean {
  return tipo === "egreso" && categoria !== CATEGORIA_AJUSTES;
}

/**
 * Total y cuánto puso cada persona, incluidas las que no pusieron nada.
 *
 * Los porcentajes van enteros y suman 100: se redondea para abajo y los
 * puntos que faltan van a los restos más grandes (con tres partes iguales,
 * 34/33/33 y no 33/33/33). Se cuenta en centavos para no arrastrar decimales.
 */
export function resumenCasa(
  gastos: readonly GastoCasa[],
  personas: readonly PersonaCasa[],
): { total: number; aportes: AporteCasa[] } {
  const centavos = new Map(personas.map((p) => [p.usuario_id, 0]));
  let total = 0;
  for (const g of gastos) {
    const c = Math.round(g.monto * 100);
    total += c;
    centavos.set(g.usuario_id, (centavos.get(g.usuario_id) ?? 0) + c);
  }

  const partes = personas.map((p) => {
    const monto = centavos.get(p.usuario_id) ?? 0;
    const exacto = total > 0 ? (monto * 100) / total : 0;
    return { persona: p, monto, entero: Math.floor(exacto), resto: exacto % 1 };
  });
  let faltan = total > 0 ? 100 - partes.reduce((a, p) => a + p.entero, 0) : 0;
  for (const parte of [...partes].sort((a, b) => b.resto - a.resto)) {
    if (faltan <= 0) break;
    parte.entero += 1;
    faltan -= 1;
  }

  return {
    total: redondearCentavos(total / 100),
    aportes: partes.map(({ persona, monto, entero }) => ({
      ...persona,
      monto: redondearCentavos(monto / 100),
      porcentaje: entero,
    })),
  };
}
