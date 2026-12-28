import { test } from "node:test";
import assert from "node:assert/strict";
import { errorContrasena, mensajeErrorAcceso, rutaInterna } from "../src/lib/acceso.ts";

test("rutaInterna: conserva las rutas de la app", () => {
  assert.equal(rutaInterna("/dashboard?mes=2026-09"), "/dashboard?mes=2026-09");
  assert.equal(rutaInterna("/"), "/");
});

test("rutaInterna: lo que lleva a otro sitio va al inicio", () => {
  for (const next of [
    null,
    undefined,
    "",
    "dashboard",
    "https://otro.com",
    "javascript:alert(1)",
    "//otro.com",
    "/\\otro.com",
    "/\t/otro.com",
    "/.//otro.com",
  ]) {
    assert.equal(rutaInterna(next), "/", String(next));
  }
});

test("errorContrasena: largo mínimo, máximo en bytes y repetición", () => {
  assert.match(errorContrasena("1234567", "1234567"), /al menos 8/);
  assert.equal(errorContrasena("12345678", "12345678"), null);
  assert.match(errorContrasena("12345678", "12345679"), /no coinciden/);
  assert.equal(errorContrasena("a".repeat(72), "a".repeat(72)), null);
  // 40 "ñ" son 80 bytes aunque sean 40 caracteres.
  assert.match(errorContrasena("ñ".repeat(40), "ñ".repeat(40)), /demasiado larga/);
});

test("mensajeErrorAcceso: traduce los conocidos y deja pasar el resto", () => {
  assert.match(
    mensajeErrorAcceso({ code: "invalid_credentials", message: "Invalid login credentials" }),
    /no son correctos/,
  );
  assert.match(mensajeErrorAcceso({ code: "otp_disabled", message: "x" }), /no tiene acceso/);
  assert.match(
    mensajeErrorAcceso({ name: "AuthRetryableFetchError", message: "Failed to fetch" }),
    /conexión/,
  );
  assert.equal(mensajeErrorAcceso({ code: "otro", message: "Otro error" }), "Otro error");
  assert.equal(mensajeErrorAcceso({ code: "toString", message: "Otro error" }), "Otro error");
});
