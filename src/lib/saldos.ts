import { formatearARS, parseImporteBanco, redondearCentavos } from "./formato";

/**
 * Saldos y pago del resumen, leídos con código del texto de unpdf. Sin IA: son
 * los números contra los que se valida la importación, así que tienen que
 * salir del documento y no de una lectura que se pueda equivocar.
 *
 * Formato de Banco Patagonia (Visa), tal como lo devuelve unpdf:
 *   "SALDO ANTERIOR 215.062,47 44,99"            → pesos = primer número
 *   "SU PAGO EN PESOS 215.062,47 TC1570,000 174.562,46- 25,80-"
 *                                                  → con TC: el número que sigue
 *   "SU PAGO EN PESOS 389.444,54-"                → sin TC: el primer número
 *   "SALDO ACTUAL $ 280.167,32 U$S 199,68"       → pesos = el que sigue a "$"
 *
 * unpdf pierde las columnas: en la línea del pago con TC, el último número
 * (25,80-) es de la columna de dólares.
 */

export type CompraUsd = {
  /** Pesos del pago que el banco usó para comprar dólares. */
  pesos: number;
  /** Dólares que compró con eso (el número que sigue al aplicado). null si no está. */
  usd: number | null;
};

export type SaldosResumen = {
  saldoAnterior: number;
  /** Lo que se aplicó a la deuda en pesos (suma de las líneas de pago). */
  pagoAplicado: number;
  saldoActual: number;
  /** saldoAnterior − pagoAplicado. Positivo: deuda que pasa a este resumen. */
  arrastre: number;
  /** Si alguna línea de pago tenía TC: parte del pago se usó para dólares. */
  compraUsd: CompraUsd | null;
};

/** El primer token del texto que es un importe del banco, o null. */
function primerImporte(tokens: string[]): number | null {
  for (const t of tokens) {
    const v = parseImporteBanco(t);
    if (v !== null) return v;
  }
  return null;
}

/** Lo que sigue a `marca` en la misma línea, cortado en tokens. */
function tokensDespuesDe(linea: string, marca: RegExp): string[] {
  const m = marca.exec(linea);
  if (!m) return [];
  return linea.slice(m.index + m[0].length).trim().split(/\s+/).filter(Boolean);
}

const lineas = (texto: string) => texto.split(/\r?\n/);

/** SALDO ANTERIOR en pesos: el primer número de su línea. */
export function leerSaldoAnterior(texto: string): number | null {
  const linea = lineas(texto).find((l) => /\bSALDO ANTERIOR\b/i.test(l));
  if (!linea) return null;
  return primerImporte(tokensDespuesDe(linea, /\bSALDO ANTERIOR\b/i));
}

/** SALDO ACTUAL en pesos: el número que sigue a "SALDO ACTUAL $". */
export function leerSaldoActual(texto: string): number | null {
  const m = /\bSALDO ACTUAL\s*\$\s*(\S+)/i.exec(texto);
  return m ? parseImporteBanco(m[1]) : null;
}

/**
 * Las líneas "SU PAGO EN PESOS": cuánto se aplicó a pesos y, si tiene TC,
 * cuánto del pago se fue a dólares. Puede haber más de un pago en el mes: se
 * suman. Sin ninguna línea, el pago es 0.
 */
export function leerPagoPesos(texto: string): {
  aplicado: number;
  compraUsd: CompraUsd | null;
} | null {
  let aplicado = 0;
  // `as`: sin esto TS lo deja en null dentro del for y lo trata como never.
  let compraUsd = null as CompraUsd | null;

  for (const linea of lineas(texto)) {
    if (!/\bSU PAGO EN PESOS\b/i.test(linea)) continue;
    const tokens = tokensDespuesDe(linea, /\bSU PAGO EN PESOS\b/i);
    const iTc = tokens.findIndex((t) => /^TC/i.test(t));

    if (iTc === -1) {
      const pago = primerImporte(tokens);
      if (pago === null) return null; // la línea existe pero no se puede leer
      aplicado += Math.abs(pago);
      continue;
    }

    const bruto = primerImporte(tokens.slice(0, iTc));
    const aplicadoLinea = parseImporteBanco(tokens[iTc + 1] ?? "");
    if (aplicadoLinea === null) return null;
    const usd = parseImporteBanco(tokens[iTc + 2] ?? "");
    aplicado += Math.abs(aplicadoLinea);
    if (bruto !== null) {
      compraUsd = {
        pesos: redondearCentavos(
          (compraUsd?.pesos ?? 0) + Math.abs(bruto) - Math.abs(aplicadoLinea),
        ),
        usd: usd === null ? null : redondearCentavos((compraUsd?.usd ?? 0) + Math.abs(usd)),
      };
    }
  }

  return { aplicado: redondearCentavos(aplicado), compraUsd };
}

/**
 * Los saldos del resumen, o null si no se pudieron leer con código (camino de
 * visión sin texto, o un formato distinto). En ese caso no hay arrastre ni
 * validación: nunca se inventan con números leídos por la IA.
 */
export function leerSaldos(texto: string | null): SaldosResumen | null {
  if (!texto) return null;
  const saldoAnterior = leerSaldoAnterior(texto);
  const saldoActual = leerSaldoActual(texto);
  const pago = leerPagoPesos(texto);
  if (saldoAnterior === null || saldoActual === null || pago === null) return null;

  return {
    saldoAnterior,
    pagoAplicado: pago.aplicado,
    saldoActual,
    arrastre: redondearCentavos(saldoAnterior - pago.aplicado),
    compraUsd: pago.compraUsd,
  };
}

export const DESCRIPCION_ARRASTRE = "Arrastre resumen anterior";

export const AVISO_SIN_SALDOS =
  "No pudimos leer los saldos del resumen; el arrastre y la validación no están disponibles";

export type LineaArrastre = {
  monto: number;
  /** Destildada cuando conviene revisarla antes (pago parcial sin TC). */
  incluir: boolean;
  aviso: string | null;
};

/**
 * La línea de arrastre que va a la revisión, o null si no hay arrastre.
 *
 * - Con TC: el banco usó parte del pago para comprar dólares, y esos pesos se
 *   vuelven a cobrar en este resumen. Va tildada, con el aviso de cómo cargar
 *   los dólares.
 * - Sin TC y pago menor al saldo anterior (pago parcial): va destildada. El
 *   mes pasado ya se registró completo, así que incluirla puede duplicar.
 * - Si no: va tildada, sin aviso (por ejemplo, un pago mayor al saldo da un
 *   arrastre negativo, a favor).
 */
export function lineaArrastre(saldos: SaldosResumen): LineaArrastre | null {
  if (saldos.arrastre === 0) return null;

  if (saldos.compraUsd) {
    const { pesos, usd } = saldos.compraUsd;
    return {
      monto: saldos.arrastre,
      incluir: true,
      aviso: `El banco usó ${formatearARS(pesos)} de tu pago para comprar ${
        usd === null
          ? "dólares"
          : `USD ${usd.toLocaleString("es-AR", { minimumFractionDigits: 2 })}`
      }. Esos pesos se vuelven a cobrar ahora; cuando cargues los dólares a mano, cargá lo que te debitan (U$S del SALDO ACTUAL), no la suma de consumos en dólares`,
    };
  }

  if (saldos.pagoAplicado < saldos.saldoAnterior) {
    return {
      monto: saldos.arrastre,
      incluir: false,
      aviso:
        "Pagaste menos que el saldo anterior; el mes pasado ya se registró completo, revisá antes de incluirla",
    };
  }

  return { monto: saldos.arrastre, incluir: true, aviso: null };
}
