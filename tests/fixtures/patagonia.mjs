/**
 * Texto completo que devuelve unpdf para los resúmenes Visa de Banco
 * Patagonia (anonimizado: titular, tarjetas y números de cuenta/socio), y lo
 * que tiene que devolver la IA por cada línea en pesos:
 * consumos [fecha, descripcion, comprobante, monto_texto] y líneas del banco
 * [fecha, descripcion, monto_texto]. Las líneas de dólares (USD) y las de
 * pago no van: no se importan. Las líneas de octubre repetidas son reales.
 */

import { readFileSync } from "node:fs";

const leer = (nombre) =>
  readFileSync(new URL(`./${nombre}`, import.meta.url), "utf8");

export const TEXTO_NOVIEMBRE = leer("patagonia-noviembre.txt");
export const TEXTO_OCTUBRE = leer("patagonia-octubre.txt");

export const CONSUMOS_NOVIEMBRE = [
  ["2026-06-02", "MERPAGO*MIXDEALSA Cuota 06/06", "578843*", "42.247,99"],
  ["2026-10-29", "CLUB ATLETICO RI", "054284*", "49.300,00"],
  ["2026-11-16", "MERPAGO*MOVISAPPHOGAR", "156359K", "33.046,78"],
  ["2026-11-25", "GOOGLE *YouTubeP", "521685P", "10.299,00"],
  ["2026-11-26", "Spotify P49B7925", "843322V", "7.599,00"],
];

export const BANCO_NOVIEMBRE = [
  ["2026-10-30", "CR IVA $ 21 %", "7.028,93-"],
  ["2026-10-30", "BONIFIC. COMIS. PROD. PAT", "33.471,08-"],
  ["2026-11-11", "DEV.IMP. RG 5617 30%", "20.812,37-"],
  ["2026-10-30", "COMIS. PROD. PAT. PLUS PREMIUM", "33.471,08"],
  ["2026-11-26", "DB IVA $ 21%", "7.028,93"],
  ["2026-11-26", "IIBB PERCEP-CABA 2,00%", "357,96"],
  ["2026-11-26", "IVA RG 4240 21%", "3.758,58"],
  ["2026-11-26", "DB.RG 5617 30%", "113.870,37"],
];

export const CONSUMOS_OCTUBRE = [
  ["2026-05-13", "MERPAGO*NIKEARGENTINA Cuota 06/06", "169692*", "29.999,83"],
  ["2026-06-02", "MERPAGO*MIXDEALSA Cuota 05/06", "578843*", "42.247,99"],
  ["2026-09-25", "GOOGLE *YouTubeP", "355807Q", "10.299,00"],
  ["2026-09-25", "MERPAGO*MOVISAPPHOGAR", "205294K", "25.499,98"],
  ["2026-09-26", "Spotify P474D904", "313921V", "7.599,00"],
  ["2026-10-01", "CLUB ATLETICO RI", "053152*", "48.400,00"],
  ["2026-10-03", "SUBE VIAJES - BUSES", "161300K", "920,48"],
  ["2026-10-25", "GOOGLE *YouTubeP", "784879P", "10.299,00"],
  ["2026-10-26", "Spotify P4873827", "670007V", "7.599,00"],
];

export const BANCO_OCTUBRE = [
  ["2026-09-30", "CR IVA $ 21 %", "2.212,81-"],
  ["2026-09-30", "BONIFIC. COMIS. PROD. PAT", "10.537,19-"],
  ["2026-10-05", "DEV.IMP. RG 5617 30%", "7.586,06-"],
  ["2026-09-30", "COMIS. PROD. PAT. CLáSICA MAS", "10.537,19"],
  ["2026-10-29", "DB IVA $ 21%", "2.212,81"],
  ["2026-10-29", "IIBB PERCEP-CABA 2,00%", "357,96"],
  ["2026-10-29", "IIBB PERCEP-CABA 2,00%", "357,96"],
  ["2026-10-29", "IVA RG 4240 21%", "3.758,58"],
  ["2026-10-29", "IVA RG 4240 21%", "3.758,58"],
  ["2026-10-29", "DB.RG 5617 30%", "31.551,17"],
];

/** La respuesta JSON que daría la IA con esas líneas. */
export function respuestaIA({ consumos = [], banco = [], extra = [] }) {
  return JSON.stringify({
    items: [
      ...consumos.map(([fecha, descripcion, comprobante, monto_texto]) => ({
        fecha, descripcion, comprobante, monto_texto, categoria_sugerida: "Otros",
      })),
      ...banco.map(([fecha, descripcion, monto_texto]) => ({
        fecha, descripcion, comprobante: null, monto_texto, categoria_sugerida: "Otros",
      })),
      ...extra,
    ],
    total_resumen: { pesos: null, dolares: null },
  });
}
