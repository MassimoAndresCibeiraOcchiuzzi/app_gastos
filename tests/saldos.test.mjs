import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AVISO_SIN_SALDOS,
  DESCRIPCION_ARRASTRE,
  leerPagoPesos,
  leerSaldoActual,
  leerSaldoAnterior,
  leerSaldos,
  lineaArrastre,
} from "../src/lib/saldos.ts";
import { TEXTO_NOVIEMBRE, TEXTO_OCTUBRE } from "./fixtures/patagonia.mjs";

test("noviembre: saldos y pago leídos del texto de unpdf", () => {
  assert.equal(leerSaldoAnterior(TEXTO_NOVIEMBRE), 215062.47); // no el 44,99 de dólares
  assert.equal(leerSaldoActual(TEXTO_NOVIEMBRE), 280167.32); // no el U$S 199,68
  const pago = leerPagoPesos(TEXTO_NOVIEMBRE);
  // Con TC: el aplicado es el que sigue al TC, no el bruto ni el 25,80 de dólares.
  assert.equal(pago.aplicado, 174562.46);
  assert.deepEqual(pago.compraUsd, { pesos: 40500.01, usd: 25.8 });
});

test("noviembre: arrastre 40.500,01, con TC, tildado y con el aviso de los dólares", () => {
  const saldos = leerSaldos(TEXTO_NOVIEMBRE);
  assert.deepEqual(saldos, {
    saldoAnterior: 215062.47,
    pagoAplicado: 174562.46,
    saldoActual: 280167.32,
    arrastre: 40500.01,
    compraUsd: { pesos: 40500.01, usd: 25.8 },
  });
  const linea = lineaArrastre(saldos);
  assert.equal(linea.monto, 40500.01);
  assert.equal(linea.incluir, true);
  assert.equal(
    linea.aviso.replace(/ /g, " "),
    "El banco usó $ 40.500,01 de tu pago para comprar USD 25,80. Esos pesos se vuelven a cobrar ahora; cuando cargues los dólares a mano, cargá lo que te debitan (U$S del SALDO ACTUAL), no la suma de consumos en dólares",
  );
  assert.equal(DESCRIPCION_ARRASTRE, "Arrastre resumen anterior");
});

test("octubre: pago sin TC = primer número; arrastre 0, no se crea la línea", () => {
  const saldos = leerSaldos(TEXTO_OCTUBRE);
  assert.deepEqual(saldos, {
    saldoAnterior: 389444.54,
    pagoAplicado: 389444.54,
    saldoActual: 215062.47,
    arrastre: 0,
    compraUsd: null,
  });
  assert.equal(lineaArrastre(saldos), null);
});

test("pago parcial sin TC: arrastre positivo, destildado y con aviso", () => {
  const texto = [
    "SALDO ANTERIOR 100.000,00",
    "29.09.26 SU PAGO EN PESOS 60.000,00-",
    "SALDO ACTUAL $ 90.000,00 U$S 0,00",
  ].join("\n");
  const linea = lineaArrastre(leerSaldos(texto));
  assert.deepEqual(linea, {
    monto: 40000,
    incluir: false,
    aviso:
      "Pagaste menos que el saldo anterior; el mes pasado ya se registró completo, revisá antes de incluirla",
  });
});

test("pago mayor al saldo sin TC: arrastre negativo (a favor), tildado sin aviso", () => {
  const texto = [
    "SALDO ANTERIOR 100.000,00",
    "SU PAGO EN PESOS 120.000,00-",
    "SALDO ACTUAL $ 5.000,00",
  ].join("\n");
  assert.deepEqual(lineaArrastre(leerSaldos(texto)), { monto: -20000, incluir: true, aviso: null });
});

test("sin línea de pago: el pago es 0 y todo el saldo anterior es arrastre", () => {
  const texto = "SALDO ANTERIOR 50.000,00\nSALDO ACTUAL $ 80.000,00";
  const saldos = leerSaldos(texto);
  assert.equal(saldos.pagoAplicado, 0);
  assert.equal(saldos.arrastre, 50000);
  assert.equal(lineaArrastre(saldos).incluir, false); // pago (0) < saldo anterior
});

test("dos pagos en el mes se suman", () => {
  const texto = [
    "SALDO ANTERIOR 100.000,00",
    "05.10.26 SU PAGO EN PESOS 30.000,00-",
    "20.10.26 SU PAGO EN PESOS 70.000,00-",
    "SALDO ACTUAL $ 1.000,00",
  ].join("\n");
  assert.equal(leerSaldos(texto).pagoAplicado, 100000);
  assert.equal(lineaArrastre(leerSaldos(texto)), null);
});

test("sin texto (visión) o con saldos ilegibles: null, nunca un arrastre inventado", () => {
  assert.equal(leerSaldos(null), null);
  assert.equal(leerSaldos(""), null);
  // Falta SALDO ACTUAL.
  assert.equal(leerSaldos("SALDO ANTERIOR 100,00\nSU PAGO EN PESOS 100,00-"), null);
  // Falta SALDO ANTERIOR.
  assert.equal(leerSaldos("SALDO ACTUAL $ 100,00"), null);
  // La línea del pago está pero el número es ilegible.
  assert.equal(
    leerSaldos("SALDO ANTERIOR 100,00\nSU PAGO EN PESOS TC1570,000 xx\nSALDO ACTUAL $ 1,00"),
    null,
  );
  assert.equal(
    AVISO_SIN_SALDOS,
    "No pudimos leer los saldos del resumen; el arrastre y la validación no están disponibles",
  );
});
