import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularChecksum, TOLERANCIA_CHECKSUM } from "../src/lib/checksum.ts";
import { clasificarItems, parsearRespuesta } from "../src/lib/extraccion.ts";
import { leerSaldos, lineaDolares } from "../src/lib/saldos.ts";
import {
  BANCO_NOVIEMBRE,
  BANCO_OCTUBRE,
  CONSUMOS_NOVIEMBRE,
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
  const { consumos, ajuste } = clasificarItems(r.items, true, texto);
  const saldos = leerSaldos(texto);
  const dolares = saldos ? lineaDolares(saldos) : null;
  const movimientos = r2(
    consumos.reduce((a, c) => a + c.monto, 0) + (ajuste?.neto ?? 0),
  );
  const pesosParaDolares = dolares?.monto ?? 0;
  const total = r2(movimientos + pesosParaDolares);
  return {
    movimientos,
    pesosParaDolares,
    total,
    saldos,
    checksum: calcularChecksum(total, saldos, r.totalResumen.pesos),
  };
}

test("noviembre de punta a punta: 142.492,77 + 97.174,54 + 40.500,01 = 280.167,32 − 0", () => {
  const { movimientos, pesosParaDolares, total, checksum } = importar(
    respuestaIA({ consumos: CONSUMOS_NOVIEMBRE, banco: BANCO_NOVIEMBRE }),
    TEXTO_NOVIEMBRE,
  );
  assert.equal(movimientos, r2(142492.77 + 97174.54));
  assert.equal(pesosParaDolares, 40500.01);
  assert.equal(total, 280167.32);
  assert.deepEqual(checksum, {
    fuente: "saldos",
    esperado: 280167.32,
    diferencia: 0,
    hayDiferencia: false,
  });
});

test("octubre de punta a punta: 182.864,28 + 32.198,19 + 0 = 215.062,47 − 0", () => {
  // Los consumos de octubre no están detallados en el fixture: uno que los
  // representa, con su comprobante presente en el texto.
  const texto = `${TEXTO_OCTUBRE}\n15.10.26 111111* CONSUMOS DE OCTUBRE 182.864,28`;
  const { total, pesosParaDolares, checksum } = importar(
    respuestaIA({
      consumos: [["2026-10-15", "CONSUMOS DE OCTUBRE", "111111*", "182.864,28"]],
      banco: BANCO_OCTUBRE,
    }),
    texto,
  );
  assert.equal(pesosParaDolares, 0);
  assert.equal(total, 215062.47);
  assert.equal(checksum.diferencia, 0);
  assert.equal(checksum.hayDiferencia, false);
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
