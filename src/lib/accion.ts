/**
 * Llamar a una server action desde el navegador sin que un corte rompa la
 * pantalla. Si no hay conexión (o la app se actualizó y la acción ya no
 * existe), la llamada tira una excepción: dentro de una transición, React
 * cambiaba toda la pantalla por la de error y se perdía lo cargado; fuera de
 * una, el botón quedaba trabado en "Guardando…".
 */

export const ERROR_CONEXION =
  "No pudimos comunicarnos con la app. Revisá tu conexión y probá de nuevo.";

/**
 * Para lo que agrega filas: el corte puede haber llegado después de guardar,
 * y reintentar a ciegas duplicaría.
 */
export const ERROR_CONEXION_ALTA =
  "Se cortó la conexión y no sabemos si se guardó. Antes de probar de nuevo, fijate si ya aparece en Movimientos.";

/** `cortada` distingue el corte de un error que devolvió el servidor. */
export type AccionCortada = { ok: false; error: string; cortada: true };

export async function llamarAccion<T>(
  accion: () => Promise<T>,
  mensaje: string = ERROR_CONEXION,
): Promise<T | AccionCortada> {
  try {
    return await accion();
  } catch (e) {
    console.error("[accion] no hubo respuesta:", e);
    return { ok: false, error: mensaje, cortada: true };
  }
}
