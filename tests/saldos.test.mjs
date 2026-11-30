import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AVISO_SIN_PAGO,
  AVISO_SIN_SALDOS,
  DESCRIPCION_DOLARES,
  leerPagoPesos,
  leerSaldoActual,
  leerSaldoAnterior,
  leerSaldos,
  lineaDolares,
} from "../src/lib/saldos.ts";
import { TEXTO_NOVIEMBRE, TEXTO_OCTUBRE } from "./fixtures/patagonia.mjs";

test("noviembre: saldos y pago leídos del texto de unpdf", () => {
  assert.equal(leerSaldoAnterior(TEXTO_NOVIEMBRE), 215062.47); // no el 44,99 de dólares
  assert.equal(leerSaldoActual(TEXTO_NOVIEMBRE), 280167.32); // no el U$S 199,68
  // Con TC: bruto = antes del TC, aplicado = después; el 25,80 es de dólares.
  assert.deepEqual(leerPagoPesos(TEXTO_NOVIEMBRE), {
    bruto: 215062.47,
    aplicado: 174562.46,
    usd: 25.8,
    encontrado: true,
  });
});

test("noviembre: 40.500,01 de pesos para dólares, saldo no cubierto 0", () => {
  const saldos = leerSaldos(TEXTO_NOVIEMBRE);
  assert.deepEqual(saldos, {
    saldoAnterior: 215062.47,
    pagoBruto: 215062.47,
    pagoAplicado: 174562.46,
    saldoActual: 280167.32,
    pesosParaDolares: 40500.01,
    usdComprados: 25.8,
    saldoNoCubierto: 0,
    pagoEncontrado: true,
  });
  const linea = lineaDolares(saldos);
  assert.equal(linea.monto, 40500.01);
  assert.equal(
    linea.aviso.replace(/ /g, " "),
    "El banco usó $ 40.500,01 de tu pago para comprar USD 25,80. Esos pesos se vuelven a cobrar ahora; cuando cargues los dólares a mano, cargá lo que te debitan (U$S del SALDO ACTUAL), no la suma de consumos en dólares",
  );
  assert.equal(DESCRIPCION_DOLARES, "Pesos usados para pagar dólares");
});

test("octubre: pago sin TC (bruto = aplicado), nada para dólares, no cubierto 0", () => {
  const saldos = leerSaldos(TEXTO_OCTUBRE);
  assert.deepEqual(saldos, {
    saldoAnterior: 389444.54,
    pagoBruto: 389444.54,
    pagoAplicado: 389444.54,
    saldoActual: 215062.47,
    pesosParaDolares: 0,
    usdComprados: null,
    saldoNoCubierto: 0,
    pagoEncontrado: true,
  });
  assert.equal(lineaDolares(saldos), null);
});

test("pago parcial sin TC: no hay línea a importar; no cubierto positivo", () => {
  const saldos = leerSaldos(
    "SALDO ANTERIOR 100.000,00\n29.09.26 SU PAGO EN PESOS 60.000,00-\nSALDO ACTUAL $ 90.000,00",
  );
  assert.equal(saldos.saldoNoCubierto, 40000);
  assert.equal(saldos.pesosParaDolares, 0);
  assert.equal(lineaDolares(saldos), null);
});

test("pago de más sin TC: no cubierto negativo, sin línea a importar", () => {
  const saldos = leerSaldos(
    "SALDO ANTERIOR 100.000,00\nSU PAGO EN PESOS 120.000,00-\nSALDO ACTUAL $ 30.000,00",
  );
  assert.equal(saldos.saldoNoCubierto, -20000);
  assert.equal(lineaDolares(saldos), null);
});

test("sin línea de pago: bruto = aplicado = 0, sin línea, y se marca para avisar", () => {
  const saldos = leerSaldos("SALDO ANTERIOR 50.000,00\nSALDO ACTUAL $ 80.000,00");
  assert.equal(saldos.pagoEncontrado, false);
  assert.equal(saldos.pagoBruto, 0);
  assert.equal(saldos.pagoAplicado, 0);
  assert.equal(saldos.saldoNoCubierto, 50000);
  assert.equal(lineaDolares(saldos), null);
  assert.equal(AVISO_SIN_PAGO, "No encontramos la línea de pago en el resumen");
});

test("varias líneas de pago: se suman brutos y aplicados por separado", () => {
  const saldos = leerSaldos(
    [
      "SALDO ANTERIOR 300.000,00",
      "05.10.26 SU PAGO EN PESOS 100.000,00 TC1500,000 70.000,00- 20,00-",
      "20.10.26 SU PAGO EN PESOS 200.000,00-",
      "SALDO ACTUAL $ 1.000,00",
    ].join("\n"),
  );
  assert.equal(saldos.pagoBruto, 300000);
  assert.equal(saldos.pagoAplicado, 270000);
  assert.equal(saldos.pesosParaDolares, 30000);
  assert.equal(saldos.usdComprados, 20);
  assert.equal(saldos.saldoNoCubierto, 0);
});

test("sin texto (visión) o con saldos ilegibles: null, nunca números de la IA", () => {
  assert.equal(leerSaldos(null), null);
  assert.equal(leerSaldos(""), null);
  assert.equal(leerSaldos("SALDO ANTERIOR 100,00\nSU PAGO EN PESOS 100,00-"), null); // sin SALDO ACTUAL
  assert.equal(leerSaldos("SALDO ACTUAL $ 100,00"), null); // sin SALDO ANTERIOR
  assert.equal(
    leerSaldos("SALDO ANTERIOR 100,00\nSU PAGO EN PESOS 100,00 TC1570,000 xx\nSALDO ACTUAL $ 1,00"),
    null,
  );
  assert.equal(
    AVISO_SIN_SALDOS,
    "No pudimos leer los saldos del resumen; el arrastre y la validación no están disponibles",
  );
});

test("leerMesCierre: el mes de la fecha que sigue a CIERRE ACTUAL, en varios formatos", async () => {
  const { leerMesCierre } = await import("../src/lib/saldos.ts");
  for (const [texto, mes] of [
    ["CIERRE ACTUAL 26/11/26 VENCIMIENTO ACTUAL 09/12/26", "2026-11"],
    ["CIERRE ACTUAL: 26.11.2026", "2026-11"],
    ["CIERRE ACTUAL 26-11-26", "2026-11"],
    ["CIERRE ACTUAL 26 Nov 26 VENCIMIENTO ACTUAL 09 Dic 26", "2026-11"],
    ["CIERRE ACTUAL 29 Oct 2026", "2026-10"],
    ["CIERRE ACTUAL 02 Sep 26", "2026-09"],
    ["CIERRE ACTUAL 30 Dic 26", "2026-12"],
    // La fecha en la línea siguiente (unpdf pierde las columnas).
    ["CIERRE ACTUAL VENCIMIENTO ACTUAL\n26 Nov 26 09 Dic 26", "2026-11"],
    // Con "CIERRE ANTERIOR" antes: manda el actual.
    ["CIERRE ANTERIOR 29 Oct 26\nCIERRE ACTUAL 26 Nov 26", "2026-11"],
  ]) {
    assert.equal(leerMesCierre(texto), mes, JSON.stringify(texto));
  }
});

test("leerMesCierre: sin etiqueta, sin fecha o con fecha absurda da null (no adivina)", async () => {
  const { leerMesCierre } = await import("../src/lib/saldos.ts");
  for (const texto of [
    null, "", "Resumen cierre 26/11/2026", "CIERRE ACTUAL", "CIERRE ACTUAL 26/13/26",
    "CIERRE ACTUAL 26 Xyz 26", "CIERRE ACTUAL 26/11/1999",
  ]) {
    assert.equal(leerMesCierre(texto), null, JSON.stringify(texto));
  }
});

// Regresión: en el texto completo de unpdf la etiqueta aparece primero en el
// encabezado, sin importe. Líneas reales del resumen de noviembre (líneas 15,
// 16 y 45 del texto completo).
test("leerSaldoAnterior saltea el encabezado sin importe (texto real de noviembre)", () => {
  const texto = [
    "VTO. ANTERIOR SALDO ANTERIOR $ U$S PROXIMO CIERRE",
    "11 Nov 26 215062,47 44,99 30 Dic 26",
    "30.10.26 CR IVA $ 21 % 7.028,93-",
    "SALDO ANTERIOR 215.062,47 44,99",
    "11.11.26 SU PAGO EN PESOS 215.062,47 TC1570,000 174.562,46- 25,80-",
    "SALDO ACTUAL $ 280.167,32 U$S 199,68",
  ].join("\n");
  assert.equal(leerSaldoAnterior(texto), 215062.47);
  const saldos = leerSaldos(texto);
  assert.equal(saldos.saldoAnterior, 215062.47);
  assert.equal(saldos.pesosParaDolares, 40500.01);
  assert.equal(saldos.saldoNoCubierto, 0);
  assert.equal(saldos.saldoActual, 280167.32);
});

test("las etiquetas sin importe (encabezados) no rompen ningún lector", () => {
  const texto = [
    "SALDO ACTUAL $ U$S",
    "SU PAGO EN PESOS",
    "SALDO ANTERIOR $ U$S",
    "SALDO ANTERIOR 100.000,00",
    "SU PAGO EN PESOS 100.000,00-",
    "SALDO ACTUAL $ 50.000,00 U$S 0,00",
  ].join("\n");
  assert.equal(leerSaldoActual(texto), 50000);
  assert.deepEqual(leerPagoPesos(texto), { bruto: 100000, aplicado: 100000, usd: null, encontrado: true });
  assert.equal(leerSaldos(texto).saldoNoCubierto, 0);
  // Una línea de pago con números pero ilegible (TC sin aplicado) sí anula.
  assert.equal(leerPagoPesos("SU PAGO EN PESOS 100.000,00 TC1570,000 xx"), null);
});
