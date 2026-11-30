import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularChecksum, TOLERANCIA_CHECKSUM } from "../src/lib/checksum.ts";
import { clasificarItems, parsearRespuesta } from "../src/lib/extraccion.ts";
import { leerMesCierre, leerSaldos, lineaDolares } from "../src/lib/saldos.ts";
import {
  BANCO_NOVIEMBRE,
  BANCO_OCTUBRE,
  CONSUMOS_NOVIEMBRE,
  CONSUMOS_OCTUBRE,
  TEXTO_NOVIEMBRE,
  TEXTO_OCTUBRE,
  respuestaIA,
} from "./fixtures/patagonia.mjs";

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * De punta a punta, como /api/importar + la revisión: IA → parseo →
 * clasificación → saldos → línea de dólares → total importado → validación.
 * El total importado es egresos − ingresos de todo lo tildado: consumos con
 * su signo, el ajuste neto y la línea de pesos para dólares.
 */
function importar(json, texto) {
  const r = parsearRespuesta(json);
  const { consumos, ajuste } = clasificarItems(r.items, texto);
  const saldos = leerSaldos(texto);
  const dolares = saldos ? lineaDolares(saldos) : null;
  const totalConsumos = r2(consumos.reduce((a, c) => a + c.monto, 0));
  const movimientos = r2(totalConsumos + (ajuste?.neto ?? 0));
  const pesosParaDolares = dolares?.monto ?? 0;
  const total = r2(movimientos + pesosParaDolares);
  return {
    consumos,
    ajuste,
    totalConsumos,
    dolares,
    mesCierre: leerMesCierre(texto),
    movimientos,
    pesosParaDolares,
    total,
    saldos,
    checksum: calcularChecksum(total, saldos, r.totalResumen.pesos),
  };
}

// De punta a punta con el texto completo de unpdf: la IA devuelve las líneas
// en pesos (consumos con comprobante, cargos del banco sin él) y todo lo
// demás (saldos, pago, línea de dólares, mes) sale del texto.

test("noviembre de punta a punta (texto completo): 142.492,77 + 97.174,54 + 40.500,01 = 280.167,32 − 0", () => {
  const r = importar(
    respuestaIA({ consumos: CONSUMOS_NOVIEMBRE, banco: BANCO_NOVIEMBRE }),
    TEXTO_NOVIEMBRE,
  );
  assert.equal(r.consumos.length, 5);
  assert.equal(r.totalConsumos, 142492.77);
  assert.deepEqual(r.consumos.map((c) => c.aviso ?? null), [null, null, null, null, null]);
  assert.equal(r.ajuste.neto, 97174.54);
  assert.equal(r.dolares.monto, 40500.01);
  assert.equal(r.pesosParaDolares, 40500.01);
  assert.equal(r.total, 280167.32);
  assert.equal(r.saldos.saldoNoCubierto, 0);
  assert.equal(r.mesCierre, "2026-11");
  assert.deepEqual(r.checksum, {
    fuente: "saldos",
    esperado: 280167.32,
    diferencia: 0,
    hayDiferencia: false,
  });
});

test("octubre de punta a punta (texto completo): 182.864,28 + 32.198,19 + 0 = 215.062,47 − 0", () => {
  const r = importar(
    respuestaIA({ consumos: CONSUMOS_OCTUBRE, banco: BANCO_OCTUBRE }),
    TEXTO_OCTUBRE,
  );
  assert.equal(r.consumos.length, 9);
  assert.equal(r.totalConsumos, 182864.28);
  assert.ok(r.consumos.every((c) => !c.aviso));
  assert.equal(r.ajuste.neto, 32198.19);
  assert.equal(r.dolares, null);
  assert.equal(r.pesosParaDolares, 0);
  assert.equal(r.total, 215062.47);
  assert.equal(r.saldos.saldoNoCubierto, 0);
  assert.equal(r.mesCierre, "2026-10");
  assert.deepEqual(r.checksum, {
    fuente: "saldos",
    esperado: 215062.47,
    diferencia: 0,
    hayDiferencia: false,
  });
});

const conSaldos = (saldoAnterior, pago, saldoActual) =>
  leerSaldos(
    `SALDO ANTERIOR ${saldoAnterior}\nSU PAGO EN PESOS ${pago}-\nSALDO ACTUAL $ ${saldoActual}`,
  );

test("pago parcial: 50.000 == 90.000 − 40.000", () => {
  const saldos = conSaldos("100.000,00", "60.000,00", "90.000,00");
  const c = calcularChecksum(50000, saldos, null);
  assert.equal(c.esperado, 50000);
  assert.equal(c.diferencia, 0);
  assert.equal(c.hayDiferencia, false);
});

test("pago de más: 50.000 == 30.000 + 20.000", () => {
  const saldos = conSaldos("100.000,00", "120.000,00", "30.000,00");
  const c = calcularChecksum(50000, saldos, null);
  assert.equal(c.esperado, 50000);
  assert.equal(c.diferencia, 0);
});

test("con diferencia: se marca para bloquear; un centavo de redondeo no", () => {
  const saldos = leerSaldos(TEXTO_NOVIEMBRE);
  const falta = calcularChecksum(280167.32 - 7599, saldos, null); // faltó Spotify
  assert.equal(falta.diferencia, -7599);
  assert.equal(falta.hayDiferencia, true);
  assert.equal(calcularChecksum(280167.33, saldos, null).hayDiferencia, false);
  assert.equal(calcularChecksum(280167.34, saldos, null).hayDiferencia, true);
  assert.equal(TOLERANCIA_CHECKSUM, 0.01);
});

test("sin saldos: respaldo con el total de la IA; sin ninguno, no hay validación", () => {
  const ia = calcularChecksum(100, null, 150);
  assert.deepEqual(ia, { fuente: "ia", esperado: 150, diferencia: -50, hayDiferencia: true });
  const nada = calcularChecksum(100, null, null);
  assert.deepEqual(nada, { fuente: "ninguna", esperado: null, diferencia: null, hayDiferencia: false });
});

test("los saldos leídos ganan siempre sobre el total de la IA", () => {
  const c = calcularChecksum(280167.32, leerSaldos(TEXTO_NOVIEMBRE), 999);
  assert.equal(c.fuente, "saldos");
  assert.equal(c.diferencia, 0);
});
