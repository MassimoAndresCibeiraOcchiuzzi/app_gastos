import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AVISO_SIN_COMPROBANTE,
  clasificarItems,
  motivoDeCargoBancario,
  parsearRespuesta,
  tieneComprobante,
} from "../src/lib/extraccion.ts";
import {
  BANCO_NOVIEMBRE,
  BANCO_OCTUBRE,
  CONSUMOS_NOVIEMBRE,
  TEXTO_NOVIEMBRE,
  TEXTO_OCTUBRE,
  respuestaIA,
} from "./fixtures/patagonia.mjs";

const suma = (xs) => Math.round(xs.reduce((a, x) => a + x, 0) * 100) / 100;

/** Del JSON de la IA a la clasificación, como hace /api/importar. */
function procesar(json, texto) {
  const r = parsearRespuesta(json);
  assert.equal(r.ok, true);
  assert.deepEqual(r.ilegibles, []);
  return clasificarItems(r.items, texto);
}

test("noviembre real: los cargos del banco se netean en un ajuste de 97.174,54", () => {
  const { consumos, ajuste, descartados } = procesar(
    respuestaIA({ consumos: CONSUMOS_NOVIEMBRE, banco: BANCO_NOVIEMBRE }),
    TEXTO_NOVIEMBRE,
  );
  assert.equal(ajuste.neto, 97174.54);
  assert.equal(ajuste.lineas.length, 8);
  // Los cinco consumos tienen comprobante y están en el texto: sin avisos.
  assert.equal(consumos.length, 5);
  assert.equal(suma(consumos.map((c) => c.monto)), 142492.77);
  assert.ok(consumos.every((c) => c.aviso === undefined), JSON.stringify(consumos));
  assert.deepEqual(descartados, []);
});

test("octubre real: 32.198,19, con las líneas repetidas sumadas dos veces", () => {
  const { consumos, ajuste } = procesar(respuestaIA({ banco: BANCO_OCTUBRE }), TEXTO_OCTUBRE);
  assert.equal(ajuste.neto, 32198.19);
  assert.equal(ajuste.lineas.length, 10);
  assert.equal(ajuste.lineas.filter((l) => /IIBB/.test(l.descripcion)).length, 2);
  assert.equal(ajuste.lineas.filter((l) => /IVA RG 4240/.test(l.descripcion)).length, 2);
  assert.deepEqual(consumos, []);
});

test("si la IA igual devuelve los pagos, son ruido y se descartan", () => {
  const { ajuste, descartados } = procesar(
    respuestaIA({
      banco: BANCO_NOVIEMBRE,
      extra: [
        { fecha: "2026-11-11", descripcion: "SU PAGO EN PESOS", comprobante: null, monto_texto: "174.562,46-" },
        { fecha: "2026-11-11", descripcion: "SU PAGO EN USD", comprobante: null, monto_texto: "44,99-" },
      ],
    }),
    TEXTO_NOVIEMBRE,
  );
  assert.equal(ajuste.neto, 97174.54);
  assert.deepEqual(descartados.map((d) => d.motivo), ["SU PAGO", "SU PAGO"]);
});

test("MERPAGO*MOVISAPPHOGAR sin comprobante: consumo con aviso, no ajuste", () => {
  const { consumos, ajuste } = procesar(
    respuestaIA({ consumos: [["2026-11-16", "MERPAGO*MOVISAPPHOGAR", null, "33.046,78"]] }),
    TEXTO_NOVIEMBRE,
  );
  assert.equal(ajuste, null);
  assert.equal(consumos.length, 1);
  assert.equal(consumos[0].monto, 33046.78);
  assert.equal(consumos[0].aviso, AVISO_SIN_COMPROBANTE);
  assert.equal(AVISO_SIN_COMPROBANTE, "Sin comprobante: revisá si es un cargo del banco");
});

test("un comprobante que no está en el PDF se trata como null", () => {
  // Inventado por la IA: tiene el formato, pero no aparece en el texto.
  const { consumos, ajuste } = procesar(
    respuestaIA({
      consumos: [
        ["2026-11-16", "MERPAGO*MOVISAPPHOGAR", "999999X", "33.046,78"],
        ["2026-10-30", "COMIS. PROD. PAT. PLUS PREMIUM", "123456", "33.471,08"],
      ],
    }),
    TEXTO_NOVIEMBRE,
  );
  // Sin palabra del banco: consumo con aviso, y sin el comprobante falso.
  assert.equal(consumos.length, 1);
  assert.equal(consumos[0].aviso, AVISO_SIN_COMPROBANTE);
  assert.equal(consumos[0].comprobante, null);
  // Con palabra del banco: va al ajuste, como si no tuviera comprobante.
  assert.equal(ajuste.neto, 33471.08);
});

test("un comprobante que sólo aparece como pedazo de otro número se trata como null", () => {
  // "012345" está dentro de "000000012345678" (una referencia de socio, como
  // la del club en el resumen real), pero no como token suelto.
  const texto = `${TEXTO_NOVIEMBRE}\n29.10.26 054284* CLUB ATLETICO RI 000000012345678 49.300,00`;
  const item = (comprobante) => ({ comprobante, descripcion: "X", monto: 1, fecha: "", categoria: "" });
  assert.ok(texto.includes("012345"));
  assert.equal(tieneComprobante(item("012345"), texto), false);
  // Ni pegado a otro texto, ni sin el "*" que lo sigue en el PDF.
  assert.equal(tieneComprobante(item("578843"), TEXTO_NOVIEMBRE), false);
  // Como token suelto, sí: "054284*" está entre espacios.
  assert.equal(tieneComprobante(item("054284*"), TEXTO_NOVIEMBRE), true);

  const { consumos, ajuste } = procesar(
    respuestaIA({ consumos: [["2026-10-29", "CLUB ATLETICO RI", "012345", "49.300,00"]] }),
    texto,
  );
  assert.equal(ajuste, null);
  assert.equal(consumos[0].comprobante, null);
  assert.equal(consumos[0].aviso, AVISO_SIN_COMPROBANTE);
});

test("comprobante como token al principio o al final de una línea", () => {
  const item = (comprobante) => ({ comprobante, descripcion: "X", monto: 1, fecha: "", categoria: "" });
  assert.equal(tieneComprobante(item("123456"), "123456 COMERCIO 1,00\notra"), true);
  assert.equal(tieneComprobante(item("123456"), "linea\nCOMERCIO 123456"), true);
  assert.equal(tieneComprobante(item("123456"), "COMERCIO 1234567 1,00"), false);
  assert.equal(tieneComprobante(item("123456"), "COMERCIO X123456 1,00"), false);
});

test("un comprobante con formato inválido se trata como null", () => {
  for (const c of ["12345", "1234567", "578843**", "abc123", "", "P1qhFO53"]) {
    assert.equal(
      tieneComprobante({ comprobante: c, descripcion: "X", monto: 1, fecha: "", categoria: "" }, TEXTO_NOVIEMBRE),
      false,
      c,
    );
  }
  for (const c of ["578843*", "156359K", "054284*"]) {
    assert.equal(
      tieneComprobante({ comprobante: c, descripcion: "X", monto: 1, fecha: "", categoria: "" }, TEXTO_NOVIEMBRE),
      true,
      c,
    );
  }
});

test("comprobante válido + palabra del banco: gana el comprobante, con aviso", () => {
  const texto = "05.11.26 445566 SEGUROS RIVADAVIA 12.000,00";
  const { consumos, ajuste } = procesar(
    respuestaIA({ consumos: [["2026-11-05", "SEGURO RIVADAVIA", "445566", "12.000,00"]] }),
    texto,
  );
  assert.equal(ajuste, null);
  assert.equal(consumos.length, 1);
  assert.match(consumos[0].aviso, /Tiene comprobante pero dice “SEGURO”/);
});

test("sin texto del PDF (visión) alcanza con el formato del comprobante", () => {
  const { consumos } = procesar(
    respuestaIA({ consumos: [["2026-11-16", "MERPAGO*MOVISAPPHOGAR", "156359K", "33.046,78"]] }),
    null,
  );
  assert.equal(consumos[0].aviso, undefined);
});

test("palabras del banco por palabra completa, sin falsos positivos de comercio", () => {
  for (const [desc, clave] of [
    ["CR IVA $ 21 %", "CR IVA"],
    ["DB IVA $ 21%", "DB IVA"],
    ["COMIS. PROD. PAT. PLUS PREMIUM", "COMIS"],
    ["BONIFIC. COMIS. PROD. PAT", "BONIFIC"],
    ["INTERESES FINANCIACION", "INTERESES"],
    ["INTERES PUNITORIO", "INTERES"],
    ["PUNITORIOS", "PUNITORIOS"],
    ["SEGURO DE VIDA", "SEGURO"],
    ["IIBB PERCEP-CABA 2,00%", "IIBB"],
    ["DEV.IMP. RG 5617 30%", "DEV.IMP"],
  ]) {
    assert.equal(motivoDeCargoBancario(desc), clave, desc);
  }
  for (const desc of [
    "MERPAGO*MOVISAPPHOGAR", "MERPAGO*COMISARIA", "COMISIONISTA SRL", "BONIFICADOS SA",
    "INTERESANTE LIBROS", "SEGUROLA SA", "CLUB ATLETICO RI", "GOOGLE *YouTubeP",
  ]) {
    assert.equal(motivoDeCargoBancario(desc), null, desc);
  }
});
