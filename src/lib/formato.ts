/** Zona horaria de referencia: "hoy" siempre se calcula en hora argentina. */
export const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_MES = /^\d{4}-\d{2}$/;

// ---------------------------------------------------------------- dinero

/**
 * Redondea a centavos. Sumar montos en punto flotante arrastra errores
 * (0.1 + 0.2 = 0.30000000000000004); cada total que se muestra o se compara
 * pasa por acá para cerrar en dos decimales exactos.
 */
export function redondearCentavos(n: number): number {
  // `+ 0` convierte -0 en 0: si no, se mostraba "-$ 0,00".
  return Math.round(n * 100) / 100 + 0;
}

const FORMATO_ARS = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 1234.5 -> "$ 1.234,50" */
export function formatearARS(monto: number): string {
  return FORMATO_ARS.format(monto);
}

/** Igual que formatearARS pero forzando el signo (+/-). */
export function formatearARSConSigno(monto: number): string {
  const signo = monto > 0 ? "+" : monto < 0 ? "−" : "";
  return `${signo}${FORMATO_ARS.format(Math.abs(monto))}`;
}

/**
 * 1234.5 -> "U$S 1.234,50". Los consumos en dólares no se importan, pero el
 * total del resumen sí puede venir en dólares y se muestra como referencia.
 */
export function formatearUSD(monto: number): string {
  return `U$S ${monto.toLocaleString("es-AR", { minimumFractionDigits: 2 })}`;
}

/** Máximo que entra en numeric(14,2). */
export const MONTO_MAXIMO = 999_999_999_999.99;

/**
 * Acepta lo que la gente escribe de verdad: "1234.56", "1.234,56", "$ 1234",
 * "1234,5". Devuelve null si no es un número usable.
 */
export function parsearMonto(entrada: string): number | null {
  const limpio = entrada.replace(/[\s$ ]/g, "");
  if (limpio === "") return null;

  const tienePunto = limpio.includes(".");
  const tieneComa = limpio.includes(",");

  let normalizado: string;
  if (tienePunto && tieneComa) {
    // "1.234,56" -> el último separador manda como decimal
    normalizado =
      limpio.lastIndexOf(",") > limpio.lastIndexOf(".")
        ? limpio.replace(/\./g, "").replace(",", ".")
        : limpio.replace(/,/g, "");
  } else if (tieneComa) {
    normalizado = limpio.replace(",", ".");
  } else if (tienePunto) {
    // Sólo puntos. En es-AR "12.500" son doce mil quinientos, no doce y medio:
    // si los grupos son de miles bien formados, el punto es separador. Si no,
    // un solo punto es decimal, y con varios ("1.234.50") no se adivina: más
    // abajo no pasa la validación. Juntarlos daba 123450, cien veces más.
    normalizado = /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(limpio)
      ? limpio.replace(/\./g, "")
      : limpio;
  } else {
    normalizado = limpio;
  }

  if (!/^-?\d*\.?\d*$/.test(normalizado)) return null;

  const numero = Number(normalizado);
  if (!Number.isFinite(numero)) return null;

  return redondearCentavos(numero);
}

/**
 * Un importe tal como lo imprime el resumen del banco: punto de miles
 * opcional, coma decimal con 2 dígitos, y el signo con un "-" al final
 * ("7.028,93-") o al principio ("-7.028,93"). "$" y espacios se ignoran.
 *
 * Estricta a propósito, a diferencia de `parsearMonto`: no adivina si un
 * punto es decimal ni acepta un número sin centavos. Si el texto no tiene
 * exactamente ese formato devuelve null, y quien llama decide qué hacer en
 * vez de importar un monto mal leído.
 */
export function parseImporteBanco(texto: string): number | null {
  if (typeof texto !== "string") return null;
  const limpio = texto.replace(/[\s$\u00a0]/g, "");
  const m = /^(-?)((?:\d{1,3}(?:\.\d{3})+)|\d+),(\d{2})(-?)$/.exec(limpio);
  if (!m) return null;
  const [, signoInicial, entero, centavos, signoFinal] = m;
  // Un "-" a cada lado no es un formato del banco: mejor no adivinar.
  if (signoInicial && signoFinal) return null;
  const valor = Number(`${entero.replace(/\./g, "")}.${centavos}`);
  if (!Number.isFinite(valor)) return null;
  return redondearCentavos(signoInicial || signoFinal ? -valor : valor);
}

// ---------------------------------------------------------------- fechas

/** Fecha de hoy en hora argentina, como "YYYY-MM-DD". */
export function hoyISO(): string {
  // en-CA formatea como YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA }).format(
    new Date(),
  );
}

/** Mes actual en hora argentina, como "YYYY-MM". */
export function mesActual(): string {
  return hoyISO().slice(0, 7);
}

export function esFechaISO(valor: unknown): valor is string {
  if (typeof valor !== "string" || !RE_FECHA.test(valor)) return false;
  const [a, m, d] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(a, m - 1, d));
  return (
    fecha.getUTCFullYear() === a &&
    fecha.getUTCMonth() === m - 1 &&
    fecha.getUTCDate() === d
  );
}

export function esMesValido(valor: unknown): valor is string {
  if (typeof valor !== "string" || !RE_MES.test(valor)) return false;
  const mes = Number(valor.slice(5, 7));
  return mes >= 1 && mes <= 12;
}

/** "2026-07" -> "2026-07-01" */
export function primerDia(mes: string): string {
  return `${mes}-01`;
}

/** Rango [desde, hasta) que cubre el mes. `hasta` es el día 1 del mes siguiente. */
export function rangoMes(mes: string): { desde: string; hasta: string } {
  return { desde: primerDia(mes), hasta: primerDia(sumarMeses(mes, 1)) };
}

/** Cuántos días tiene un mes "YYYY-MM" (28 a 31). */
export function diasDelMes(mes: string): number {
  const anio = Number(mes.slice(0, 4));
  const numeroMes = Number(mes.slice(5, 7));
  // Día 0 del mes siguiente = último día de éste. UTC para no depender del
  // huso del servidor.
  return new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate();
}

export function sumarMeses(mes: string, delta: number): string {
  const anio = Number(mes.slice(0, 4));
  const numeroMes = Number(mes.slice(5, 7));
  const total = anio * 12 + (numeroMes - 1) + delta;
  const nuevoAnio = Math.floor(total / 12);
  const nuevoMes = (total % 12) + 1;
  return `${String(nuevoAnio).padStart(4, "0")}-${String(nuevoMes).padStart(2, "0")}`;
}

const FORMATO_MES = new Intl.DateTimeFormat("es-AR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "2026-07" -> "julio de 2026" */
export function nombreMes(mes: string): string {
  const fecha = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 1));
  return FORMATO_MES.format(fecha);
}

const MESES_CORTOS = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

/**
 * "2026-07-23" -> "23 jul".
 * Se arma a mano y no con Intl: la columna es `date` (sin hora), así que
 * convertirla a Date local correría el día para atrás según la zona horaria.
 */
export function formatearFechaCorta(fecha: string): string {
  const [, mes, dia] = fecha.split("-");
  return `${dia} ${MESES_CORTOS[Number(mes) - 1]}`;
}

/**
 * "2026-06-03" -> "03/06/2026". Con año, porque se usa para mostrar la fecha
 * de compra original de un resumen, que puede ser de hace varios meses.
 * Si no es una fecha ISO, devuelve lo que vino: es dato de referencia, no
 * queremos inventar nada ni romper la pantalla.
 */
export function formatearFechaNumerica(fecha: string): string {
  if (!esFechaISO(fecha)) return fecha;
  const [anio, mes, dia] = fecha.split("-");
  return `${dia}/${mes}/${anio}`;
}

/**
 * Etiqueta corta para el eje del gráfico de meses: "jul", y con el año cuando
 * arranca uno nuevo ("ene 26"), para que una serie a caballo de dos años no
 * quede ambigua.
 */
export function etiquetaMesCorta(mes: string): string {
  const numero = Number(mes.slice(5, 7));
  const corto = MESES_CORTOS[numero - 1];
  return numero === 1 ? `${corto} ${mes.slice(2, 4)}` : corto;
}

/** Para los ticks del eje Y: "$ 1,2 M", "$ 350 k", "$ 900". */
export function formatearCompacto(monto: number): string {
  const signo = monto < 0 ? "-" : "";
  const abs = Math.abs(monto);
  const conUnidad = (valor: number, unidad: string) =>
    `${signo}$ ${valor.toLocaleString("es-AR", { maximumFractionDigits: 1 })} ${unidad}`;

  if (abs >= 1_000_000) return conUnidad(abs / 1_000_000, "M");
  if (abs >= 1_000) return conUnidad(abs / 1_000, "k");
  return `${signo}$ ${abs.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
}

/** Los `cantidad` meses que terminan en `mes`, del más viejo al más nuevo. */
export function ultimosMeses(mes: string, cantidad: number): string[] {
  return Array.from({ length: cantidad }, (_, i) =>
    sumarMeses(mes, i - (cantidad - 1)),
  );
}
