import { formatearARS, parseImporteBanco, redondearCentavos } from "./formato";

/**
 * Saldos y pago del resumen, leídos con código del texto de unpdf. Sin IA: son
 * los números contra los que se valida la importación, así que tienen que
 * salir del documento y no de una lectura que se pueda equivocar.
 *
 * Formato de Banco Patagonia (Visa), tal como lo devuelve unpdf:
 *   "SALDO ANTERIOR 215.062,47 44,99"            → pesos = primer número
 *   "SU PAGO EN PESOS 215.062,47 TC1570,000 174.562,46- 25,80-"
 *       bruto = el número ANTES del TC, aplicado = el que sigue al TC
 *   "SU PAGO EN PESOS 389.444,54-"                → sin TC: bruto = aplicado
 *   "SALDO ACTUAL $ 280.167,32 U$S 199,68"       → pesos = el que sigue a "$"
 *
 * unpdf pierde las columnas: en la línea del pago con TC, el último número
 * (25,80-) es de la columna de dólares (lo que se compró con la diferencia).
 *
 * Qué se hace con cada cosa:
 * - pesos usados para pagar dólares = bruto − aplicado. El banco tomó esa
 *   parte del pago en pesos para cancelar la deuda en dólares, y la vuelve a
 *   cobrar en pesos en este resumen: SE IMPORTA (ver `lineaDolares`).
 * - saldo no cubierto = saldo anterior − bruto. Lo que no se pagó del resumen
 *   anterior (o, negativo, lo pagado de más). NO SE IMPORTA NUNCA: esos gastos
 *   ya se registraron el mes pasado. Sólo entra en la validación.
 */

export type SaldosResumen = {
  saldoAnterior: number;
  /** Suma de lo pagado en pesos (antes del TC, si lo hay). */
  pagoBruto: number;
  /** Suma de lo que se aplicó a la deuda en pesos (después del TC). */
  pagoAplicado: number;
  saldoActual: number;
  /** pagoBruto − pagoAplicado: pesos que el banco usó para pagar dólares. */
  pesosParaDolares: number;
  /** Dólares comprados con esos pesos (el número que sigue al aplicado), o null. */
  usdComprados: number | null;
  /** saldoAnterior − pagoBruto. Positivo: no pagado; negativo: pagado de más. */
  saldoNoCubierto: number;
  /** false si el resumen no tiene ninguna línea "SU PAGO EN PESOS". */
  pagoEncontrado: boolean;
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

/**
 * SALDO ANTERIOR en pesos: el primer número de la primera línea con la
 * etiqueta que TENGA un importe después. En el texto completo de unpdf la
 * etiqueta aparece antes en el encabezado, sin número ("VTO. ANTERIOR SALDO
 * ANTERIOR $ U$S PROXIMO CIERRE"): esas líneas se saltean.
 */
export function leerSaldoAnterior(texto: string): number | null {
  for (const linea of lineas(texto)) {
    if (!/\bSALDO ANTERIOR\b/i.test(linea)) continue;
    const valor = primerImporte(tokensDespuesDe(linea, /\bSALDO ANTERIOR\b/i));
    if (valor !== null) return valor;
  }
  return null;
}

/**
 * SALDO ACTUAL en pesos: el número que sigue a "SALDO ACTUAL $", en la
 * primera aparición donde ese número sea un importe (por si un encabezado
 * trae la etiqueta sin valor).
 */
export function leerSaldoActual(texto: string): number | null {
  for (const m of texto.matchAll(/\bSALDO ACTUAL\s*\$\s*(\S+)/gi)) {
    const valor = parseImporteBanco(m[1]);
    if (valor !== null) return valor;
  }
  return null;
}

/**
 * Las líneas "SU PAGO EN PESOS". Con TC: bruto = el número antes del TC,
 * aplicado = el que sigue. Sin TC: bruto = aplicado = el único número. Varias
 * líneas: se suman brutos y aplicados por separado. Sin ninguna, todo en 0 y
 * `encontrado` false. null si una línea existe pero no se puede leer.
 */
export function leerPagoPesos(texto: string): {
  bruto: number;
  aplicado: number;
  usd: number | null;
  encontrado: boolean;
} | null {
  let bruto = 0;
  let aplicado = 0;
  let usd = null as number | null;
  let encontrado = false;

  for (const linea of lineas(texto)) {
    if (!/\bSU PAGO EN PESOS\b/i.test(linea)) continue;
    const tokens = tokensDespuesDe(linea, /\bSU PAGO EN PESOS\b/i);
    // Sin ningún importe después de la etiqueta es un encabezado, no un pago.
    if (primerImporte(tokens) === null) continue;
    encontrado = true;
    const iTc = tokens.findIndex((t) => /^TC/i.test(t));

    if (iTc === -1) {
      const pago = primerImporte(tokens);
      if (pago === null) return null;
      bruto += Math.abs(pago);
      aplicado += Math.abs(pago);
      continue;
    }

    const brutoLinea = primerImporte(tokens.slice(0, iTc));
    const aplicadoLinea = parseImporteBanco(tokens[iTc + 1] ?? "");
    if (brutoLinea === null || aplicadoLinea === null) return null;
    bruto += Math.abs(brutoLinea);
    aplicado += Math.abs(aplicadoLinea);
    const usdLinea = parseImporteBanco(tokens[iTc + 2] ?? "");
    if (usdLinea !== null) usd = (usd ?? 0) + Math.abs(usdLinea);
  }

  return {
    bruto: redondearCentavos(bruto),
    aplicado: redondearCentavos(aplicado),
    usd: usd === null ? null : redondearCentavos(usd),
    encontrado,
  };
}

/**
 * Los saldos del resumen, o null si no se pudieron leer con código (camino de
 * visión sin texto, o un formato distinto). En ese caso no hay línea de
 * dólares ni validación contra los saldos: nunca se arman con números de la IA.
 */
export function leerSaldos(texto: string | null): SaldosResumen | null {
  if (!texto) return null;
  const saldoAnterior = leerSaldoAnterior(texto);
  const saldoActual = leerSaldoActual(texto);
  const pago = leerPagoPesos(texto);
  if (saldoAnterior === null || saldoActual === null || pago === null) return null;

  return {
    saldoAnterior,
    pagoBruto: pago.bruto,
    pagoAplicado: pago.aplicado,
    saldoActual,
    pesosParaDolares: redondearCentavos(pago.bruto - pago.aplicado),
    usdComprados: pago.usd,
    saldoNoCubierto: redondearCentavos(saldoAnterior - pago.bruto),
    pagoEncontrado: pago.encontrado,
  };
}

export const DESCRIPCION_DOLARES = "Pesos usados para pagar dólares";

export const AVISO_SIN_SALDOS =
  "No pudimos leer los saldos del resumen; el arrastre y la validación no están disponibles";

export const AVISO_SIN_PAGO = "No encontramos la línea de pago en el resumen";

export type LineaDolares = { monto: number; aviso: string };

/**
 * La línea "Pesos usados para pagar dólares" que se importa (siempre
 * tildada), o null si el pago no tuvo TC o no se usó nada para dólares.
 */
export function lineaDolares(saldos: SaldosResumen): LineaDolares | null {
  if (!(saldos.pesosParaDolares > 0)) return null;
  const usd = saldos.usdComprados;
  return {
    monto: saldos.pesosParaDolares,
    aviso: `El banco usó ${formatearARS(saldos.pesosParaDolares)} de tu pago para comprar ${
      usd === null
        ? "dólares"
        : `USD ${usd.toLocaleString("es-AR", { minimumFractionDigits: 2 })}`
    }. Esos pesos se vuelven a cobrar ahora; cuando cargues los dólares a mano, cargá lo que te debitan (U$S del SALDO ACTUAL), no la suma de consumos en dólares`,
  };
}

const MESES_ABREV: Record<string, number> = {
  ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6,
  JUL: 7, AGO: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12,
};

/**
 * El mes ("YYYY-MM") de la fecha que sigue a "CIERRE ACTUAL", o null si no
 * está o no se puede leer. Tolera el formato numérico ("26/11/26",
 * "26.11.2026", "26-11-26") y el de los resúmenes Visa con el mes en letras
 * ("26 Nov 26"), y que la fecha venga en la línea siguiente (unpdf pierde las
 * columnas): mira los primeros 80 caracteres después de la etiqueta.
 *
 * Los resúmenes se cargan en el mes de su CIERRE: así se precarga el selector.
 */
export function leerMesCierre(texto: string | null): string | null {
  if (!texto) return null;
  const m = /\bCIERRE ACTUAL\b/i.exec(texto);
  if (!m) return null;
  const tramo = texto.slice(m.index + m[0].length, m.index + m[0].length + 80);

  let mes: number | null = null;
  let anio: number | null = null;
  const numerica = /(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})(?!\d)/.exec(tramo);
  const enLetras = /(\d{1,2})[\s.-]+([A-Za-z]{3})[a-z]*\.?[\s.-]+(\d{2}|\d{4})(?!\d)/.exec(tramo);
  // La que aparece primero en el tramo.
  const primera =
    numerica && (!enLetras || numerica.index <= enLetras.index) ? "numerica" : enLetras ? "letras" : null;
  if (primera === "numerica" && numerica) {
    mes = Number(numerica[2]);
    anio = Number(numerica[3]);
  } else if (primera === "letras" && enLetras) {
    mes = MESES_ABREV[enLetras[2].toUpperCase()] ?? null;
    anio = Number(enLetras[3]);
  }
  if (mes === null || anio === null || mes < 1 || mes > 12) return null;
  if (anio < 100) anio += 2000;
  if (anio < 2000 || anio > 2100) return null;
  return `${anio}-${String(mes).padStart(2, "0")}`;
}
