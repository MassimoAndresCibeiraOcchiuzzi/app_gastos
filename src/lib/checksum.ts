import { redondearCentavos } from "./formato";
import type { SaldosResumen } from "./saldos";

/** Un centavo de tolerancia, para no gritar por un redondeo. */
export const TOLERANCIA_CHECKSUM = 0.01;

/**
 * Contra qué se valida lo importado:
 * - `saldos`: los saldos leídos con código del PDF (lo normal).
 * - `ia`: no se pudieron leer; respaldo con el total que leyó la IA, avisado.
 * - `ninguna`: tampoco hay total de la IA; no hay validación.
 */
export type FuenteChecksum = "saldos" | "ia" | "ninguna";

export type Checksum = {
  fuente: FuenteChecksum;
  /** Lo que tiene que sumar lo importado, o null si no hay referencia. */
  esperado: number | null;
  /** totalImportado − esperado, o null si no hay referencia. */
  diferencia: number | null;
  /** true si la diferencia es mayor a la tolerancia: hay que revisar. */
  hayDiferencia: boolean;
};

/**
 * La validación de la importación.
 *
 *   movimientos importados + pesos para dólares
 *     == SALDO ACTUAL − saldo no cubierto del resumen anterior
 *
 * `totalImportado` es lo que suman las filas tildadas, con su signo (egresos
 * − ingresos): ya incluye la línea de pesos para dólares si está tildada. El
 * saldo no cubierto no se importa (se registró el mes pasado), por eso se
 * resta del lado del SALDO ACTUAL.
 *
 * Si los saldos no se pudieron leer, el respaldo es el total de la IA tal
 * cual (sin saldo no cubierto, que no se conoce).
 */
export function calcularChecksum(
  totalImportado: number,
  saldos: SaldosResumen | null,
  totalIA: number | null,
): Checksum {
  let fuente: FuenteChecksum;
  let esperado: number | null;
  if (saldos) {
    fuente = "saldos";
    esperado = redondearCentavos(saldos.saldoActual - saldos.saldoNoCubierto);
  } else if (totalIA !== null) {
    fuente = "ia";
    esperado = totalIA;
  } else {
    return { fuente: "ninguna", esperado: null, diferencia: null, hayDiferencia: false };
  }

  const diferencia = redondearCentavos(totalImportado - esperado);
  return {
    fuente,
    esperado,
    diferencia,
    hayDiferencia: Math.abs(diferencia) > TOLERANCIA_CHECKSUM,
  };
}
