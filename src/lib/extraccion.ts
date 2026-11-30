import {
  CATEGORIA_POR_DEFECTO,
  CATEGORIAS_SUGERIBLES,
  resolverCategoria,
} from "./categorias";
import { parseImporteBanco, redondearCentavos } from "./formato";

/** Lo que le pedimos a Claude por cada consumo del resumen. */
export type ItemExtraido = {
  /**
   * Fecha de la operación original tal como figura en el resumen.
   * Es dato de referencia: lo que se guarda en la base es el mes en que se
   * paga el resumen, no esta fecha. Ver `importar-pdf.tsx`.
   */
  fecha: string;
  descripcion: string;
  /**
   * Importe en pesos CON SIGNO: negativo es un crédito (devolución,
   * bonificación, "CR IVA"…). Sale del texto que copió la IA
   * (`monto_texto`, ver `parsearRespuesta`), nunca de palabras clave.
   */
  monto: number;
  /**
   * El número de comprobante de la línea tal como figura ("578843*",
   * "156359K"), o null si no tiene: los cargos del banco no llevan.
   */
  comprobante?: string | null;
  /**
   * El rubro que sugirió la IA ("Comida", "Transporte", una propia…), ya
   * validado contra las categorías del usuario: si no existía, "Otros".
   */
  categoria: string;
  /**
   * Si la categoría salió de una regla del usuario ("COTO" → Comida) y no de
   * la IA, el patrón de esa regla. Ver `aplicarReglas`.
   */
  regla?: string;
  /** El comercio fue marcado como gasto fijo antes: la casilla viene tildada. */
  esFijo?: boolean;
  /**
   * Aviso para la fila de revisión cuando la clasificación no es segura (sin
   * comprobante, o comprobante + palabra del banco). Ver `clasificarItems`.
   */
  aviso?: string;
};

/**
 * Palabras que delatan una línea de aritmética del resumen y no un consumo.
 *
 * Esto es una red de seguridad, no un reemplazo del prompt: el modelo se las
 * saltea de vez en cuando, y una línea de "SU PAGO" colada se registra como
 * ingreso y rompe el balance. El filtro corre en el servidor, con la respuesta
 * ya en la mano, así que no depende de que la IA obedezca.
 *
 * Si aparece un caso que la lista no cubre, se destilda a mano en la tabla de
 * revisión.
 */
export const EXCLUSIONES = [
  // Saldos, pagos y totales: aritmética del resumen. Nunca se importan.
  "SALDO ANTERIOR",
  "SALDO ACTUAL",
  "SU PAGO",
  "PAGO MINIMO",
  "PAGO MIN",
  "TOTAL CONSUMOS",
  "LIMITES DE COMPRA",
  "LIMITE DE COMPRA",
  "PROXIMO CIERRE",
  "PROXIMO VTO",
  "CUOTAS A VENCER",
  "DEBITAREMOS",
] as const;

/**
 * Impuestos, percepciones y sus devoluciones. Se debitan de la cuenta, pero
 * no son consumos: por defecto se descartan y sólo se importan si el usuario
 * tilda "Incluir impuestos" antes de subir el PDF.
 *
 * Se comparan por palabra completa (ver `buscarClave`), así que cada variante
 * que usan los bancos va escrita: "PERCEP" ya no agarra "PERCEPCION" ni
 * "PERCEPTRON". "DEVOLUCION" y "REINTEGRO" a secas NO están: sólo cuentan
 * como impuesto si van con el nombre del impuesto ("DEVOLUCION IMPUESTO",
 * "REINTEGRO IVA"). Una devolución de un comercio es un consumo más, que
 * `aCamposGuardables` carga como ingreso.
 */
export const IMPUESTOS = [
  "IIBB",
  "PERCEP",
  "PERCEPCION",
  "PERCEPCIONES",
  "IVA RG",
  "DB.RG",
  "DEV.IMP",
  "DEVOLUCION IMP",
  "DEVOLUCION IMPUESTO",
  "DEVOLUCION IMPUESTOS",
  "DEVOLUCION IVA",
  "REINTEGRO IMP",
  "REINTEGRO IMPUESTO",
  "REINTEGRO IMPUESTOS",
  "REINTEGRO IVA",
  "IMP. LEY",
  "IMPUESTO LEY",
  "IMPUESTO DE SELLOS",
] as const;

/**
 * Palabras de un crédito a favor (devolución o reintegro), sea de un impuesto
 * o de un comercio. Determinan el signo: en el ajuste de impuestos restan, y
 * un consumo que las lleva se carga como ingreso en vez de egreso.
 */
export const DEVOLUCIONES = [
  "DEV.IMP",
  "DEVOLUCION",
  "DEVOLUCIONES",
  "REINTEGRO",
  "REINTEGROS",
] as const;

/** Descripción del ítem único que netea todos los impuestos del resumen. */
export const DESCRIPCION_AJUSTES = "Ajustes impuestos y percepciones tarjeta";

/** MAYÚSCULAS, sin tildes y sin separadores: "Dev. Imp." → "DEVIMP". */
export function normalizarDescripcion(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "") // las tildes que NFD dejó sueltas
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/**
 * Las palabras de un texto, en MAYÚSCULAS y sin tildes: "Dev. Imp." → [DEV, IMP].
 * La usan también las reglas por comercio (`reglas.ts`), para reconocer las
 * mismas variantes de escritura que el filtro.
 */
export function palabras(texto: string): string[] {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
}

/**
 * ¿Aparece la clave como palabras completas y seguidas? Se comparan pegadas
 * (sin separadores), así cada banco puede puntuar distinto: la clave "DEV.IMP"
 * coincide con "DEV. IMP.", "DEV.IMP" y "DEVIMP". Pero nunca con un pedazo de
 * palabra: "PERCEP" no coincide con "PERCEPTRON", ni "SALDO ACTUAL" con
 * "SALDO ACTUALIZADO".
 */
export function contieneClave(tokens: string[], clave: string): boolean {
  for (let i = 0; i < tokens.length; i++) {
    let pegado = "";
    for (let j = i; j < tokens.length; j++) {
      pegado += tokens[j];
      if (pegado === clave) return true;
      if (!clave.startsWith(pegado)) break;
    }
  }
  return false;
}

/** La primera clave de `lista` que aparece en la descripción, o null. */
function buscarClave(
  descripcion: string,
  lista: readonly string[],
): string | null {
  const tokens = palabras(descripcion);
  return (
    lista.find((clave) => {
      const compacta = normalizarDescripcion(clave);
      return compacta !== "" && contieneClave(tokens, compacta);
    }) ?? null
  );
}

/** La palabra que marca al ítem como aritmética pura (siempre se descarta). */
export function motivoDeExclusion(descripcion: string): string | null {
  return buscarClave(descripcion, EXCLUSIONES);
}

/** La palabra que marca al ítem como impuesto/percepción/devolución, o null. */
export function motivoDeImpuesto(descripcion: string): string | null {
  return buscarClave(descripcion, IMPUESTOS);
}

/**
 * Cargos y créditos del banco que no son impuestos: comisiones,
 * bonificaciones, el IVA sobre ellas, intereses, punitorios y seguros. Por
 * palabra completa, como el resto: "COMIS." coincide, "MERPAGO*COMISA" no.
 */
export const CARGOS_BANCO = [
  "CR IVA",
  "DB IVA",
  // BONIFIC antes que COMIS: en "BONIFIC. COMIS." el motivo que se muestra
  // es la primera que coincide, y es una bonificación, no una comisión.
  "BONIFIC",
  "COMIS",
  "INTERES",
  "INTERESES",
  "PUNITORIO",
  "PUNITORIOS",
  "SEGURO",
] as const;

/**
 * La palabra que marca la línea como cargo o crédito del banco (un impuesto
 * o un cargo de `CARGOS_BANCO`), o null. Es la señal de RESPALDO: la
 * principal es el comprobante (ver `clasificarItems`).
 */
export function motivoDeCargoBancario(descripcion: string): string | null {
  return buscarClave(descripcion, IMPUESTOS) ?? buscarClave(descripcion, CARGOS_BANCO);
}

/** El formato de un comprobante de consumo: 6 dígitos y, opcional, una letra o "*". */
const FORMATO_COMPROBANTE = /^\d{6}[A-Z*]?$/;

/**
 * ¿La línea trae un comprobante de consumo creíble? Tiene que tener el
 * formato y aparecer en el texto del PDF como TOKEN SUELTO (inicio de línea
 * o espacio antes, espacio o fin de línea después): así uno que la IA
 * inventó no convierte un cargo del banco en consumo, tampoco si coincide
 * con un pedazo de otro número ("045318" dentro de "000000045318123").
 *
 * `textoPdf` null es el camino de visión (PDF escaneado, sin texto): ahí no
 * hay contra qué verificar y alcanza con el formato.
 */
export function tieneComprobante(item: ItemExtraido, textoPdf: string | null): boolean {
  const c = item.comprobante;
  if (typeof c !== "string" || !FORMATO_COMPROBANTE.test(c)) return false;
  if (textoPdf === null) return true;
  const escapado = c.replace(/[*]/g, "\\*");
  return new RegExp(`(?:^|\\s)${escapado}(?=\\s|$)`, "m").test(textoPdf);
}

export const AVISO_SIN_COMPROBANTE = "Sin comprobante: revisá si es un cargo del banco";

/** Un crédito a favor (de impuesto o de comercio): resta en vez de sumar. */
export function esDevolucion(descripcion: string): boolean {
  return buscarClave(descripcion, DEVOLUCIONES) !== null;
}

/**
 * Una línea que el filtro sacó, con todo lo necesario para mostrarla como
 * fila destildada en la revisión: si el filtro se equivocó, se re-incluye.
 */
export type Descartado = ItemExtraido & { motivo: string };

/** Una línea de impuesto con su aporte al neto (las devoluciones ya en negativo). */
export type LineaImpuesto = { descripcion: string; monto: number };

/**
 * El ajuste neteado de impuestos y percepciones de un resumen.
 *
 * `neto` puede dar negativo cuando las devoluciones superan a las percepciones
 * (como en el resumen de junio). Se guarda como un único egreso con ese monto:
 * un egreso negativo resta de los egresos del mes sin tocar los ingresos.
 * `lineas` es sólo el detalle, para que el usuario vea qué se neteó.
 */
export type Ajuste = { neto: number; lineas: LineaImpuesto[] };

/** El aporte de una línea al neto: los impuestos suman, las devoluciones restan. */
function aporteAlNeto(item: ItemExtraido): number {
  // El signo ya viene decidido por `parsearRespuesta` (del texto del importe).
  return item.monto;
}

/**
 * Reparte lo que devolvió el modelo en consumos, ajuste del banco y ruido.
 *
 * 1. Ruido (saldos, pagos, totales): siempre se descarta. Va primero:
 *    "TOTAL CONSUMOS E IIBB" es un subtotal, no un impuesto.
 * 2. Comprobante válido (ver `tieneComprobante`) → consumo. Si además
 *    coincide con una palabra del banco, gana el comprobante y la fila lleva
 *    un aviso.
 * 3. Sin comprobante (o uno inválido o que no está en el PDF) y con palabra
 *    del banco → cargo o crédito del banco: se netea CON SU SIGNO en un solo
 *    `ajuste`, si `incluirImpuestos` es true; si no, se descarta.
 * 4. Sin comprobante y sin palabra del banco → caso ambiguo: entra como
 *    consumo (no al ajuste), con el aviso "Sin comprobante". El checksum
 *    muestra si quedó mal.
 *
 * Los descartados se devuelven en vez de tirarse: explican por qué el
 * checksum puede no cerrar.
 */
export function clasificarItems(
  items: ItemExtraido[],
  incluirImpuestos: boolean,
  /** El texto que sacó unpdf del PDF; null en el camino de visión. */
  textoPdf: string | null = null,
): {
  consumos: ItemExtraido[];
  ajuste: Ajuste | null;
  descartados: Descartado[];
} {
  const consumos: ItemExtraido[] = [];
  const lineas: LineaImpuesto[] = [];
  const descartados: Descartado[] = [];

  for (const item of items) {
    const ruido = motivoDeExclusion(item.descripcion);
    if (ruido !== null) {
      descartados.push({ ...item, motivo: ruido });
      continue;
    }

    const cargo = motivoDeCargoBancario(item.descripcion);

    if (tieneComprobante(item, textoPdf)) {
      consumos.push(
        cargo === null
          ? item
          : {
              ...item,
              aviso: `Tiene comprobante pero dice “${cargo}”: revisá si es un cargo del banco`,
            },
      );
      continue;
    }

    // Un comprobante inválido o que no está en el PDF se trata como si no hubiera.
    const sinComprobante = { ...item, comprobante: null };

    if (cargo !== null) {
      if (incluirImpuestos) {
        lineas.push({ descripcion: item.descripcion, monto: aporteAlNeto(item) });
      } else {
        descartados.push({ ...sinComprobante, motivo: cargo });
      }
      continue;
    }

    consumos.push({ ...sinComprobante, aviso: AVISO_SIN_COMPROBANTE });
  }

  const neto = redondearCentavos(lineas.reduce((acc, l) => acc + l.monto, 0));
  // Si no hubo impuestos, o netean a cero, no hay ajuste que cargar: sin él el
  // total ya cuadra (los impuestos se cancelan entre sí).
  const ajuste = lineas.length > 0 && neto !== 0 ? { neto, lineas } : null;

  return { consumos, ajuste, descartados };
}

/**
 * Traduce un ítem del modelo a los campos que se van a guardar.
 *
 * Entra como **egreso**, salvo que el monto sea negativo (un crédito: el
 * importe del resumen traía "-", como una devolución de un comercio). Como
 * egreso sumaría en vez de restar, así que va como **ingreso**, en positivo:
 * en la base sólo el ajuste de impuestos puede ser negativo. El signo lo
 * decidió `parsearRespuesta` con el texto del importe. El tipo sigue siendo
 * editable en la tabla.
 *
 * La categoría es el rubro que sugirió la IA, ya validado por
 * `parsearRespuesta` (también para devoluciones: una devolución de un
 * supermercado va en Comida, como ingreso). El usuario la puede cambiar fila
 * por fila en la tabla de revisión. Que salió de la tarjeta queda en la
 * cuenta, no en la categoría.
 */
export function aCamposGuardables(item: ItemExtraido): {
  descripcion: string;
  monto: string;
  tipo: "ingreso" | "egreso";
  categoria: string;
} {
  return {
    descripcion: item.descripcion,
    monto: Math.abs(item.monto).toFixed(2),
    tipo: item.monto < 0 ? "ingreso" : "egreso",
    categoria: item.categoria.trim() || CATEGORIA_POR_DEFECTO,
  };
}

/**
 * Cómo se leyó el PDF. `texto` es el camino normal y preciso; `vision` es el
 * de respaldo para PDFs escaneados, donde el modelo lee las páginas como
 * imágenes y puede equivocarse con los importes.
 */
export type Metodo = "texto" | "vision";

/**
 * Lo que se debita de la cuenta, por moneda. Cada una va por separado: sumar
 * pesos con dólares no significa nada.
 */
export type TotalResumen = { pesos: number | null; dolares: number | null };

export const TOTAL_VACIO: TotalResumen = { pesos: null, dolares: null };

/**
 * Una línea que la IA devolvió pero cuyo importe no tiene el formato del banco
 * ("1.234,56" con o sin "-"). No se importa: se avisa, porque falta en el
 * total y el checksum no va a cerrar.
 */
export type Ilegible = { fecha: string; descripcion: string; montoTexto: string };

export type ResultadoExtraccion =
  | {
      ok: true;
      items: ItemExtraido[];
      totalResumen: TotalResumen;
      ilegibles: Ilegible[];
    }
  | { ok: false; error: string };

/**
 * El importe con signo a partir del texto que copió la IA. El signo sale del
 * "-" del texto. Sólo si el texto no trae signo y la descripción dice
 * devolución o reintegro ("DEV.IMP.", "DEVOLUCION ZARA"), se toma como
 * crédito: es el respaldo por si la IA perdió el "-". null si el texto no
 * tiene el formato del banco.
 */
export function montoConSigno(montoTexto: string, descripcion: string): number | null {
  const valor = parseImporteBanco(montoTexto);
  if (valor === null) return null;
  if (valor < 0) return valor; // el texto trae el "-"
  return esDevolucion(descripcion) ? -valor : valor;
}

/** Number finito y positivo, o null. Cualquier otra cosa se descarta. */
function montoOpcional(valor: unknown): number | null {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return null;
  return Math.abs(valor);
}

/**
 * Valida lo que devolvió el modelo antes de mostrarlo.
 * La salida estructurada ya garantiza la forma, pero esto cubre el caso de que
 * el modelo se corte a mitad de camino o devuelva algo raro: preferimos un
 * mensaje claro antes que una pantalla rota.
 *
 * `categoriasValidas` son las del usuario (sistema + propias, ver
 * `categoriasParaSugerir`). La categoría sugerida se valida contra esa lista
 * aunque el esquema ya la restrinja: una que no exista, falte o venga rota
 * queda en "Otros", nunca se inventa una.
 */
export function parsearRespuesta(
  texto: string,
  categoriasValidas: readonly string[] = CATEGORIAS_SUGERIBLES,
): ResultadoExtraccion {
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    return { ok: false, error: "La IA no devolvió un JSON válido." };
  }

  if (typeof datos !== "object" || datos === null || !("items" in datos)) {
    return { ok: false, error: "La respuesta de la IA no tiene el formato esperado." };
  }

  const items = (datos as { items: unknown }).items;
  if (!Array.isArray(items)) {
    return { ok: false, error: "La respuesta de la IA no tiene el formato esperado." };
  }

  // El total es opcional: si falta o viene raro, se sigue sin checksum en vez
  // de tirar toda la importación abajo.
  const crudo = (datos as { total_resumen?: unknown }).total_resumen;
  const totalResumen: TotalResumen =
    typeof crudo === "object" && crudo !== null
      ? {
          pesos: montoOpcional((crudo as Record<string, unknown>).pesos),
          dolares: montoOpcional((crudo as Record<string, unknown>).dolares),
        }
      : TOTAL_VACIO;

  const validos: ItemExtraido[] = [];
  const ilegibles: Ilegible[] = [];
  for (const item of items) {
    if (typeof item !== "object" || item === null) continue;
    const { fecha, descripcion, monto_texto, comprobante, categoria_sugerida } =
      item as Record<string, unknown>;

    if (typeof fecha !== "string") continue;
    if (typeof descripcion !== "string") continue;
    if (typeof monto_texto !== "string") continue;

    const monto = montoConSigno(monto_texto, descripcion);
    if (monto === null) {
      ilegibles.push({ fecha, descripcion: descripcion.trim(), montoTexto: monto_texto });
      continue;
    }
    if (monto === 0) continue; // una línea en $0 no suma nada

    validos.push({
      fecha,
      descripcion: descripcion.trim(),
      monto,
      comprobante:
        typeof comprobante === "string" && comprobante.trim() !== ""
          ? comprobante.trim()
          : null,
      categoria: resolverCategoria(categoria_sugerida, categoriasValidas),
    });
  }

  return { ok: true, items: validos, totalResumen, ilegibles };
}
