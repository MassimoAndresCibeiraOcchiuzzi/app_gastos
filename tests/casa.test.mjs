import { test } from "node:test";
import assert from "node:assert/strict";
import { admiteCasa, resumenCasa } from "../src/lib/casa.ts";

const A = { usuario_id: "a", nombre: "Ana" };
const B = { usuario_id: "b", nombre: "Beto" };
const C = { usuario_id: "c", nombre: "Caro" };
const g = (usuario_id, monto) => ({
  id: `${usuario_id}-${monto}`, fecha: "2026-09-10", descripcion: "x", monto, categoria: null, usuario_id,
});

test("resumenCasa: total, cuánto puso cada uno y porcentaje", () => {
  const r = resumenCasa([g("a", 400), g("b", 430), g("a", 170)], [A, B]);
  assert.equal(r.total, 1000);
  assert.deepEqual(r.aportes, [
    { ...A, monto: 570, porcentaje: 57 },
    { ...B, monto: 430, porcentaje: 43 },
  ]);
});

test("resumenCasa: los porcentajes siempre suman 100", () => {
  for (const montos of [[1, 1, 1], [0.01, 999999.99, 5], [33.33, 33.33, 33.34], [2, 1, 4]]) {
    const r = resumenCasa(montos.map((m, i) => g("abc"[i], m)), [A, B, C]);
    assert.equal(r.aportes.reduce((s, a) => s + a.porcentaje, 0), 100, String(montos));
  }
});

test("resumenCasa: quien no puso nada aparece en 0, y sin gastos no divide por cero", () => {
  assert.deepEqual(resumenCasa([g("a", 10)], [A, B]).aportes.map((a) => a.porcentaje), [100, 0]);
  const vacio = resumenCasa([], [A, B]);
  assert.equal(vacio.total, 0);
  assert.deepEqual(vacio.aportes.map((a) => [a.monto, a.porcentaje]), [[0, 0], [0, 0]]);
});

test("resumenCasa: suma en centavos, sin arrastrar decimales", () => {
  assert.equal(resumenCasa([g("a", 0.1), g("a", 0.2)], [A]).total, 0.3);
});

test("admiteCasa: ni ingresos ni el ajuste de impuestos", () => {
  assert.equal(admiteCasa("egreso", "Comida"), true);
  assert.equal(admiteCasa("ingreso", "Comida"), false);
  assert.equal(admiteCasa("egreso", "Ajustes tarjeta"), false);
});
