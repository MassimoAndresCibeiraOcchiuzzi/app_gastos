/**
 * Texto real que devuelve unpdf para los resúmenes Visa de Banco Patagonia
 * (sólo las líneas que importan), y lo que tiene que devolver la IA por cada
 * línea en pesos: [descripcion, comprobante, monto_texto]. Las líneas de
 * octubre repetidas son reales: van dos veces.
 */

export const TEXTO_NOVIEMBRE = [
  "SALDO ANTERIOR 215.062,47 44,99",
  "30.10.26 CR IVA $ 21 % 7.028,93-",
  "30.10.26 BONIFIC. COMIS. PROD. PAT 33.471,08-",
  "11.11.26 SU PAGO EN PESOS 215.062,47 TC1570,000 174.562,46- 25,80-",
  "11.11.26 SU PAGO EN USD 44,99-",
  "11.11.26 DEV.IMP. RG 5617 30%( 69374,58) 20.812,37- _",
  "02.06.26 578843* MERPAGO*MIXDEALSA Cuota 06/06 42.247,99",
  "29.10.26 054284* CLUB ATLETICO RI 000000045318123 49.300,00",
  "30.10.26 993769 Amazon.com*VG7L18YP3 USD 220,49 220,49",
  "16.11.26 156359K MERPAGO*MOVISAPPHOGAR 33.046,78",
  "25.11.26 521685P GOOGLE *YouTubeP P1qhFO53 10.299,00",
  "26.11.26 843322V Spotify P49B7925 Spotify P49B792572 7.599,00",
  "30.10.26 COMIS. PROD. PAT. PLUS PREMIUM 33.471,08",
  "26.11.26 DB IVA $ 21% 33.471,08 7.028,93",
  "26.11.26 IIBB PERCEP-CABA 2,00%( 17898,00) 357,96",
  "26.11.26 IVA RG 4240 21%( 17898,00) 3.758,58",
  "26.11.26 DB.RG 5617 30% ( 379567,92 ) 113.870,37",
  "SALDO ACTUAL $ 280.167,32 U$S 199,68",
].join("\n");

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

export const TEXTO_OCTUBRE = [
  "SALDO ANTERIOR 389.444,54",
  "29.09.26 SU PAGO EN PESOS 389.444,54-",
  "30.09.26 CR IVA $ 21 % 2.212,81-",
  "30.09.26 BONIFIC. COMIS. PROD. PAT 10.537,19-",
  "05.10.26 DEV.IMP. RG 5617 30%( 25286,88) 7.586,06- _",
  "30.09.26 COMIS. PROD. PAT. CLáSICA MAS 10.537,19",
  "29.10.26 DB IVA $ 21% 10.537,19 2.212,81",
  "29.10.26 IIBB PERCEP-CABA 2,00%( 17898,00) 357,96",
  "29.10.26 IIBB PERCEP-CABA 2,00%( 17898,00) 357,96",
  "29.10.26 IVA RG 4240 21%( 17898,00) 3.758,58",
  "29.10.26 IVA RG 4240 21%( 17898,00) 3.758,58",
  "29.10.26 DB.RG 5617 30% ( 105170,58 ) 31.551,17",
  "SALDO ACTUAL $ 215.062,47 U$S 44,99",
].join("\n");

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
