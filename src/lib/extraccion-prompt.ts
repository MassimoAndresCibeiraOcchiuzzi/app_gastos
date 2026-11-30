import "server-only";

import { CATEGORIAS_SUGERIBLES } from "./categorias";

/**
 * Lo que se le manda a Claude para extraer un resumen: el esquema de salida y
 * el prompt. Vive aparte de `extraccion.ts` porque ese módulo también lo usa
 * la pantalla de importación (en el navegador), y esto no tiene por qué viajar
 * al cliente. `server-only` hace que el build falle si alguien lo importa
 * desde un componente de cliente.
 */

/**
 * Esquema de salida estructurada. Con esto la API garantiza que la respuesta es
 * JSON válido con la forma esperada.
 *
 * Es una función porque cada consumo trae una `categoria_sugerida` restringida
 * con `enum` a las categorías de ESE usuario (las del sistema y las propias):
 * el modelo no puede inventar una. `parsearRespuesta` la vuelve a validar
 * igual. Un esquema nuevo (p. ej. después de crear una categoría) tiene un
 * costo de compilación la primera vez; la API lo cachea 24 horas.
 */
export function esquemaExtraccion(categorias: readonly string[]) {
  return {
    type: "object",
    properties: {
      items: {
        type: "array",
        description:
          "Un elemento por cada consumo y por cada cargo o crédito del banco en pesos. Nunca líneas de saldo, pago ni total, ni las que están sólo en dólares.",
        items: {
          type: "object",
          properties: {
            fecha: {
              type: "string",
              format: "date",
              description:
                "Fecha de la operación original tal como figura en el resumen, en formato YYYY-MM-DD.",
            },
            descripcion: {
              type: "string",
              description:
                "El comercio (o el concepto del cargo del banco) como figura en el resumen, sin el comprobante ni el importe, pero conservando la indicación de cuota si la hay (por ejemplo 'Cuota 03/06').",
            },
            monto_texto: {
              type: "string",
              description:
                "El importe EN PESOS de la línea, copiado tal cual figura: punto de miles, coma decimal y el '-' final si lo tiene (por ejemplo '7.028,93-' o '42.247,99'). Es el último importe en pesos de la línea: nunca la base entre paréntesis, ni el primer número de 'DB IVA $ 21% 33.471,08 7.028,93', ni un tipo de cambio 'TC...'.",
            },
            comprobante: {
              anyOf: [{ type: "string" }, { type: "null" }],
              description:
                "El número de comprobante de la línea copiado tal cual (por ejemplo '578843*' o '156359K'), o null si la línea no tiene. Los cargos y créditos del banco no tienen comprobante.",
            },
            categoria_sugerida: {
              type: "string",
              enum: [...categorias],
              description:
                "El rubro del comercio, elegido de la lista. Si no estás seguro, \"Otros\".",
            },
          },
          required: [
            "fecha",
            "descripcion",
            "monto_texto",
            "comprobante",
            "categoria_sugerida",
          ],
          additionalProperties: false,
        },
      },
      total_resumen: {
        type: "object",
        description:
          "El monto que el banco efectivamente debita de la cuenta, para poder verificar la suma. Sale de SALDO ACTUAL o de la línea DEBITAREMOS DE SU C.A.",
        properties: {
          pesos: {
            anyOf: [{ type: "number" }, { type: "null" }],
            description:
              "Total a debitar en pesos. null si el resumen no lo dice.",
          },
          dolares: {
            anyOf: [{ type: "number" }, { type: "null" }],
            description:
              "Total a debitar en dólares. null si el resumen no opera en dólares.",
          },
        },
        required: ["pesos", "dolares"],
        additionalProperties: false,
      },
    },
    required: ["items", "total_resumen"],
    additionalProperties: false,
  } as const;
}

/**
 * Cómo elegir la categoría de cada línea. Las del sistema llevan una guía de
 * qué comercios van en cada una; las propias del usuario van aparte, para que
 * el modelo las prefiera cuando el comercio encaja claramente.
 */
function seccionCategoria(categorias: readonly string[]): string {
  const propias = categorias.filter((c) => !CATEGORIAS_SUGERIBLES.includes(c));
  const lista = categorias.map((c) => JSON.stringify(c)).join(", ");
  const conPropias =
    propias.length > 0
      ? `\n  El usuario creó estas categorías propias: ${propias.map((c) => JSON.stringify(c)).join(", ")}. Si el comercio encaja claramente en una de ellas, preferila antes que una general.`
      : "";
  return `- categoria_sugerida: el rubro del comercio, elegido SÓLO de esta lista: ${lista}. Guía para las generales:
  · Comida: supermercados, almacenes, verdulerías, carnicerías, restaurantes, bares, cafeterías, delivery de comida.
  · Transporte: combustible, peajes, estacionamiento, transporte público, taxis y apps de viaje.
  · Suscripciones: streaming, música, software, apps y membresías que se cobran todos los meses.
  · Servicios: luz, gas, agua, internet, telefonía, cable.
  · Salud: farmacias, médicos, clínicas, prepagas, ópticas.
  · Entretenimiento: cine, teatro, recitales, juegos, salidas.
  · Alquiler: alquiler y expensas.
  · Otros: lo que no encaja en ninguna, o cuando no estás seguro. No inventes categorías.${conPropias}
  Una devolución o reintegro de un comercio lleva el rubro de ese comercio. Para los cargos y créditos del banco usá "Otros".`;
}

/**
 * El prompt: qué líneas extraer y cómo copiar cada importe. Pide SIEMPRE los
 * consumos y los cargos y créditos del banco en pesos (comisiones,
 * bonificaciones, IVA, percepciones, devoluciones de impuestos…): sin ellos
 * la suma no da el SALDO ACTUAL.
 *
 * El importe se pide como TEXTO, copiado tal cual con su "-": el signo lo
 * decide el código (`montoConSigno`), no la IA ni palabras clave.
 *
 * `categorias` son las del usuario (ver `categoriasParaSugerir`); tienen que
 * ser las mismas que se le pasan a `esquemaExtraccion`.
 */
export function promptExtraccion(
  categorias: readonly string[] = CATEGORIAS_SUGERIBLES,
): string {
  return `Extraé de este resumen (de tarjeta, de cuenta bancaria o de billetera virtual) lo que se pide abajo y devolvelo como JSON.

QUÉ EXTRAER — dos clases de línea, todas en pesos
1. CONSUMOS: compras puntuales, con fecha, número de comprobante, nombre de un comercio e importe. Suelen estar bajo "DETALLE DE TRANSACCION", "DETALLE DE MOVIMIENTOS" o "CONSUMOS".
2. CARGOS Y CRÉDITOS DEL BANCO: comisiones ("COMIS."), bonificaciones ("BONIFIC."), "DB IVA", "CR IVA", IIBB y percepciones, "IVA RG", "DB.RG", devoluciones de impuestos ("DEV.IMP."), intereses, punitorios y seguros. Suelen tener fecha y texto, sin comprobante. Extraelos SIEMPRE, cada uno como un ítem individual, con la descripción tal cual figura. NO los agrupes ni los sumes entre sí.
Si una línea aparece dos veces en el resumen, devolvela dos veces: las dos son cargos reales. Nunca deduplicar.

QUÉ NO EXTRAER NUNCA
Lo que es aritmética del resumen y no una línea propia:
- Saldos: "SALDO ANTERIOR", "SALDO ACTUAL", "SALDO AL CIERRE".
- Totales y subtotales: "TOTAL CONSUMOS", "TOTAL CONSUMOS DE [nombre]", y cualquier total parcial por tarjeta adicional, por titular o por moneda.
- Pagos ya hechos: "SU PAGO EN PESOS", "SU PAGO EN USD", "PAGO RECIBIDO", "GRACIAS POR SU PAGO".
- "PAGO MINIMO", "PAGO TOTAL", límites de compra y de financiación.
- Cotizaciones de moneda, leyendas informativas, cuotas a vencer y próximos vencimientos.
- La línea "DEBITAREMOS DE SU C.A. ..." (va en total_resumen, no en items).
- Las líneas que están sólo en dólares (por ejemplo un consumo con "USD"): no se importan.

CÓMO DEVOLVER CADA LÍNEA
- fecha: la de la operación tal como figura en la línea, en formato YYYY-MM-DD. Si sólo aparecen día y mes, deducí el año del período del resumen; si el resumen abarca dos años (por ejemplo diciembre y enero), asigná a cada uno el que corresponda. En compras en cuotas es la fecha de la compra original, que puede ser de varios meses atrás: dejala como está.
- descripcion: el comercio (o el concepto del cargo del banco) como figura en el resumen, sin el comprobante ni el importe, conservando la indicación de cuota si la hay (por ejemplo "SMARTPHONE XYZ - Cuota 03/06").
- comprobante: el número de comprobante tal cual figura en la línea (por ejemplo "578843*", "156359K", "993769"), o null si la línea no tiene. Los cargos y créditos del banco no tienen.
- monto_texto: el importe EN PESOS copiado tal cual, como TEXTO, sin recalcular: punto de miles, coma decimal y el "-" final si lo tiene (por ejemplo "7.028,93-" o "42.247,99"). No cambies ni saques el signo: del signo nos ocupamos nosotros. Si la línea tiene varios números, es el ÚLTIMO importe en pesos:
  · no la base entre paréntesis: en "IIBB PERCEP-CABA 2,00%( 17898,00) 357,96" es "357,96";
  · no la base de "DB IVA $ 21% 33.471,08 7.028,93": ahí es "7.028,93";
  · no un tipo de cambio "TC...", ni un importe en dólares.
${seccionCategoria(categorias)}

EL TOTAL DEL RESUMEN (campo total_resumen)
Es el monto que el banco efectivamente debita, y se usa como referencia para verificar la suma. Buscalo en este orden:
1. La línea "DEBITAREMOS DE SU C.A. ... LA SUMA DE $ [monto] + U$S [monto]", que suele estar al pie.
2. Si no está, "SALDO ACTUAL" (el del total del resumen, no el de una tarjeta adicional).
Nunca lo saques de "TOTAL CONSUMOS DE [nombre]": eso es un subtotal parcial de una tarjeta adicional, antes de impuestos, y no es lo que se paga.
Poné el importe en pesos en "pesos" y el de dólares en "dolares", cada uno en su moneda y SIN convertir ni sumarlos entre sí. Si el resumen no informa alguno de los dos, poné null.

CASOS PARTICULARES
- Consumos en dólares: NO los conviertas ni los mezcles con los pesos. Omitilos de items; el total en dólares va en total_resumen.dolares.
- No inventes líneas que no estén en el documento, y no omitas ninguna de las que sí están.
- Si el documento no es un resumen de cuenta, devolvé la lista vacía y los totales en null.`;
}

/** El prompt por defecto (sin categorías propias), para los tests. */
export const PROMPT_EXTRACCION = promptExtraccion();

/**
 * Arma el mensaje para el camino de texto plano.
 *
 * El texto va primero y las instrucciones después: es el orden que mejor
 * funciona con documentos largos, y el mismo que tiene el camino de visión
 * (bloque `document` y después el prompt).
 */
export function mensajeConTexto(
  textoDelPdf: string,
  categorias: readonly string[] = CATEGORIAS_SUGERIBLES,
): string {
  return `<resumen>\n${textoDelPdf}\n</resumen>\n\n${promptExtraccion(categorias)}\n\nTrabajá sobre el texto de arriba, que es el resumen completo tal como lo extrajimos del PDF. Los importes están tal cual figuran en el documento: copialos exactamente, sin redondear ni recalcular.`;
}
