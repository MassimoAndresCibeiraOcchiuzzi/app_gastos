import { test } from "node:test";
import assert from "node:assert/strict";
import { ERROR_CONEXION, llamarAccion } from "../src/lib/accion.ts";

test("llamarAccion: devuelve tal cual lo que respondió el servidor", async () => {
  const respuesta = { ok: false, error: "Poné un número." };
  assert.equal(await llamarAccion(async () => respuesta), respuesta);
});

test("llamarAccion: un corte es un resultado con error, no una excepción", async (t) => {
  t.mock.method(console, "error", () => {});
  const cortar = async () => {
    throw new TypeError("Failed to fetch");
  };
  assert.deepEqual(await llamarAccion(cortar), { ok: false, error: ERROR_CONEXION, cortada: true });
  assert.equal((await llamarAccion(cortar, "Otro mensaje")).error, "Otro mensaje");
});
