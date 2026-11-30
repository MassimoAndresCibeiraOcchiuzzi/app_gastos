// Imprime el texto de un PDF tal como lo ve la app (src/lib/pdf.ts:
// unpdf, extractText con mergePages: true, trim). Sirve para armar fixtures.
//
//   node scripts/texto-pdf.mjs resumen.pdf > tests/fixtures/patagonia-noviembre.txt
//
// OJO: el repo es público. Antes de commitear el resultado, reemplazá los
// datos personales (nombre, domicilio, DNI/CUIT, números de tarjeta y de
// cuenta) por texto genérico del MISMO largo y formato, sin tocar las líneas
// de saldos, pagos, CIERRE ACTUAL ni los importes.
import { readFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";

const archivo = process.argv[2];
if (!archivo) {
  console.error("Uso: node scripts/texto-pdf.mjs <archivo.pdf>");
  process.exit(1);
}
const pdf = await getDocumentProxy(new Uint8Array(readFileSync(archivo)));
const { text } = await extractText(pdf, { mergePages: true });
process.stdout.write(text.trim() + "\n");
