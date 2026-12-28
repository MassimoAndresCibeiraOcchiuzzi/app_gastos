import { test } from "node:test";
import assert from "node:assert/strict";
import { validarPersona } from "../src/lib/personas.ts";

const base = {
  usuario_id: "00000000-0000-0000-0000-00000000000b",
  nombre: " Beto ", activo: true, en_casa: true, puede_importar: false,
};

test("validarPersona: normaliza y no deja pasar es_admin", () => {
  assert.deepEqual(validarPersona({ ...base, es_admin: true }), {
    ok: true, valor: { ...base, nombre: "Beto" },
  });
});

test("validarPersona: un permiso que no es true queda en false", () => {
  const r = validarPersona({ ...base, activo: "true", en_casa: 1, puede_importar: undefined });
  assert.deepEqual([r.valor.activo, r.valor.en_casa, r.valor.puede_importar], [false, false, false]);
});

test("validarPersona: rechaza id y nombres inválidos", () => {
  for (const malo of [null, {}, { ...base, usuario_id: "x" }, { ...base, nombre: " " }, { ...base, nombre: "a".repeat(41) }]) {
    assert.equal(validarPersona(malo).ok, false);
  }
});
