import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { GastoCasa, PersonaCasa } from "@/lib/casa";
import type { MetaAhorro } from "@/lib/metas";
import type { Persona } from "@/lib/personas";
import type { Presupuesto } from "@/lib/presupuestos";
import type { ReglaCategoria } from "@/lib/reglas";
import type { CategoriaUsuario, Transaccion } from "@/lib/types";

const POR_PAGINA = 1000; // tope que devuelve PostgREST por request
const MAX_PAGINAS = 50;

type Opciones = {
  /** Inclusive. Si no va, arranca desde la primera transacción. */
  desde?: string;
  /** Exclusive. Si no va, llega hasta la última. */
  hasta?: string;
  /** Por defecto de la más nueva a la más vieja. */
  ascendente?: boolean;
};

/**
 * Trae las transacciones del usuario, paginando.
 * Sin la paginación, a partir de las 1000 filas PostgREST corta la respuesta
 * sin avisar y los totales darían mal de forma silenciosa.
 *
 * El orden tiene que ser total para que las páginas no se pisen: todo lo
 * importado de un resumen comparte fecha (día 1) y `created_at` (`now()` es
 * la hora de inicio de la transacción, igual para todo el insert). Sin el
 * desempate por `id`, dos páginas podían repetir o saltearse filas.
 *
 * Si se llega a MAX_PAGINAS con la última página llena, puede haber más: se
 * devuelve un error en vez de totales incompletos que parezcan buenos.
 */
export async function traerTransacciones({
  desde,
  hasta,
  ascendente = false,
}: Opciones = {}): Promise<{
  transacciones: Transaccion[];
  error: string | null;
}> {
  const supabase = await createClient();
  const filas: Transaccion[] = [];

  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const inicio = pagina * POR_PAGINA;

    let consulta = supabase.from("transacciones").select("*");
    if (desde) consulta = consulta.gte("fecha", desde);
    if (hasta) consulta = consulta.lt("fecha", hasta);

    const { data, error } = await consulta
      .order("fecha", { ascending: ascendente })
      .order("created_at", { ascending: ascendente })
      .order("id", { ascending: ascendente })
      .range(inicio, inicio + POR_PAGINA - 1);

    if (error) return { transacciones: filas, error: error.message };

    // `numeric` puede llegar como string según el driver: lo normalizamos acá.
    filas.push(...(data ?? []).map((t) => ({ ...t, monto: Number(t.monto) })));

    if ((data?.length ?? 0) < POR_PAGINA) {
      return { transacciones: filas, error: null };
    }
  }

  return {
    transacciones: filas,
    error: `Hay ${(MAX_PAGINAS * POR_PAGINA).toLocaleString("es-AR")} transacciones o más en este rango, más de las que se pueden traer de una vez. Los totales estarían incompletos, así que no se muestran.`,
  };
}

/**
 * Trae las categorías personalizadas del usuario, alfabéticas.
 * Si la tabla todavía no existe (no corrieron el SQL), devuelve una lista vacía
 * en vez de romper: la app sigue andando con las categorías del sistema.
 */
export async function traerCategoriasUsuario(): Promise<CategoriaUsuario[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categorias")
    .select("id, nombre")
    .order("nombre", { ascending: true });

  if (error) return [];
  return (data ?? []) as CategoriaUsuario[];
}

/**
 * Trae las reglas de categoría por comercio del usuario, por patrón.
 * Igual que las categorías: si la tabla no existe todavía (no corrieron
 * supabase/reglas_categoria.sql) o la consulta falla, lista vacía. Sin
 * reglas, la importación sigue con la sugerencia de la IA.
 */
export async function traerReglas(): Promise<ReglaCategoria[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reglas_categoria")
    .select("id, patron_comercio, categoria")
    .order("patron_comercio", { ascending: true });

  if (error) {
    console.error("[reglas] no se pudieron leer:", error.message);
    return [];
  }
  return (data ?? []) as ReglaCategoria[];
}

/**
 * Trae los presupuestos mensuales del usuario. Si la tabla no existe todavía
 * (no corrieron supabase/presupuestos.sql) o la consulta falla, `error` lo
 * dice y la lista viene vacía: el Dashboard sigue andando sin la sección.
 */
export async function traerPresupuestos(): Promise<{
  presupuestos: Presupuesto[];
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("presupuestos")
    .select("categoria, monto_mensual");

  if (error) {
    console.error("[presupuestos] no se pudieron leer:", error.message);
    return { presupuestos: [], error: error.message };
  }
  // `numeric` puede llegar como string según el driver.
  return {
    presupuestos: (data ?? []).map((p) => ({
      categoria: p.categoria as string,
      monto_mensual: Number(p.monto_mensual),
    })),
    error: null,
  };
}

/**
 * Trae la meta de ahorro del usuario (hay una sola), o null si no tiene.
 * Si la tabla no existe todavía (no corrieron supabase/metas_ahorro.sql),
 * `error` lo dice: el Dashboard sigue andando y la tarjeta avisa.
 */
export async function traerMeta(): Promise<{
  meta: MetaAhorro | null;
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("metas_ahorro")
    .select("nombre, monto_objetivo, fecha_inicio, fecha_objetivo")
    .maybeSingle();

  if (error) {
    console.error("[metas] no se pudo leer:", error.message);
    return { meta: null, error: error.message };
  }
  if (!data) return { meta: null, error: null };
  // `numeric` puede llegar como string según el driver.
  return {
    meta: { ...(data as MetaAhorro), monto_objetivo: Number(data.monto_objetivo) },
    error: null,
  };
}

/**
 * Los comercios que el usuario marcó como gasto fijo (sus patrones). Si la
 * tabla no existe todavía (no corrieron supabase/gastos_fijos.sql) o falla,
 * lista vacía: la casilla simplemente no se pre-tilda.
 */
export async function traerComerciosFijos(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("comercios_fijos").select("patron_comercio");
  if (error) {
    console.error("[fijos] no se pudieron leer:", error.message);
    return [];
  }
  return (data ?? []).map((f: { patron_comercio: string }) => f.patron_comercio);
}

/**
 * Los gastos de la casa de un rango y quiénes viven en ella. Va por funciones
 * de la base (supabase/casa.sql) y no por la tabla: son lo único que deja ver
 * filas de otra persona, y sólo las marcadas.
 */
export async function traerCasa({ desde, hasta }: { desde: string; hasta: string }): Promise<{
  gastos: GastoCasa[];
  personas: PersonaCasa[];
  error: string | null;
}> {
  const supabase = await createClient();
  const [gastos, personas] = await Promise.all([
    supabase.rpc("gastos_casa", { desde, hasta }).limit(POR_PAGINA),
    supabase.rpc("personas_casa"),
  ]);
  const error = gastos.error ?? personas.error;
  if (error) return { gastos: [], personas: [], error: error.message };

  const filas = (gastos.data ?? []) as GastoCasa[];
  // Con la página llena puede haber más, y el total mentiría.
  if (filas.length >= POR_PAGINA) {
    return { gastos: [], personas: [], error: "Hay demasiados gastos en este mes." };
  }
  return {
    // `numeric` puede llegar como string según el driver.
    gastos: filas.map((g) => ({ ...g, monto: Number(g.monto) })),
    personas: (personas.data ?? []) as PersonaCasa[],
    error: null,
  };
}

/** Todas las cuentas y sus permisos. La base sólo se las da al administrador. */
export async function traerPersonas(): Promise<{
  personas: Persona[];
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("listar_personas");
  if (error) return { personas: [], error: error.message };
  return { personas: (data ?? []) as Persona[], error: null };
}
