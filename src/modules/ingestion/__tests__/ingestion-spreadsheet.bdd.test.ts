import { zipSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildStaging } from '../domain/staging';
import {
  MAX_IMPORT_FILE_BYTES,
  parseSpreadsheetBuffer,
  UnsupportedSpreadsheetError,
} from '../parsers/spreadsheet';
import { buildTemplateCsv } from '../parsers/template-generator';

/** Construye un archivo .xlsx mínimo y válido en memoria (sin dependencias extra). */
function makeMinimalXlsx(rows: (string | number)[][]): Buffer {
  const xmlEscape = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const sheetRowsXml = rows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = cells
        .map((cell, cIdx) => {
          const col = String.fromCharCode(65 + cIdx);
          const ref = `${col}${rowNum}`;
          if (typeof cell === 'number') {
            return `<c r="${ref}"><v>${cell}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(cell)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
        `</Types>`,
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets><sheet name="Compras" sheetId="1" r:id="rId1"/></sheets>` +
        `</workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
        `</Relationships>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
        `<sheetData>${sheetRowsXml}</sheetData>` +
        `</worksheet>`,
    ),
  };

  return Buffer.from(zipSync(files));
}

describe('Feature: Lectura de archivos CSV y XLSX + Plantilla descargable', () => {
  it('Given la plantilla CSV generada, When la re-importo, Then se parsea sin errores y arma staging válido', async () => {
    const csv = buildTemplateCsv({ includeExamples: true });
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const parsed = await parseSpreadsheetBuffer(Buffer.from(csv, 'utf8'), 'plantilla.csv');
    expect(parsed.format).toBe('csv');
    expect(parsed.fileErrors).toEqual([]);
    expect(parsed.records).toHaveLength(2);
    expect(parsed.fileSha256).toMatch(/^[a-f0-9]{64}$/);

    const staged = buildStaging(parsed.records, {
      products: [],
      existingInvoiceRefs: new Set(),
      collections: [{ code: 'HOME', label: 'HOME' }],
      productTypes: [],
      usdExchangeRate: '510',
    });
    expect(staged.rowErrors).toEqual([]);
    expect(staged.invoices).toHaveLength(1);
    expect(staged.invoices[0]?.computedTotalMinor).toBe(1_805_000n);
  });

  it('Given un archivo .xlsx real, When lo parseo, Then lee valores de texto y números correctamente', async () => {
    const buffer = makeMinimalXlsx([
      ['numero_factura', 'fecha', 'moneda', 'producto', 'cantidad', 'costo_unitario', 'destino', 'impuesto_pct'],
      ['F-XLSX-1', '2026-11-05', 'CRC', 'Vela Lavanda', 2, 5000, 'inventario', 7],
    ]);

    const parsed = await parseSpreadsheetBuffer(buffer, 'compras.xlsx');
    expect(parsed.format).toBe('xlsx');
    expect(parsed.fileErrors).toEqual([]);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0]?.values).toMatchObject({
      numero_factura: 'F-XLSX-1',
      producto: 'Vela Lavanda',
      cantidad: 2,
      costo_unitario: 5000,
    });
  });

  it('Given formatos inseguros o inválidos, When intento parsearlos, Then los rechaza', async () => {
    const dummy = Buffer.from('a,b\n1,2');
    await expect(parseSpreadsheetBuffer(dummy, 'macros.xlsm')).rejects.toBeInstanceOf(
      UnsupportedSpreadsheetError,
    );
    await expect(parseSpreadsheetBuffer(dummy, 'viejo.xls')).rejects.toBeInstanceOf(
      UnsupportedSpreadsheetError,
    );
    await expect(parseSpreadsheetBuffer(dummy, 'imagen.png')).rejects.toBeInstanceOf(
      UnsupportedSpreadsheetError,
    );
    await expect(parseSpreadsheetBuffer(Buffer.alloc(0), 'vacio.csv')).rejects.toBeInstanceOf(
      UnsupportedSpreadsheetError,
    );
    await expect(parseSpreadsheetBuffer(dummy, 'falso.xlsx')).rejects.toBeInstanceOf(
      UnsupportedSpreadsheetError,
    );
    await expect(
      parseSpreadsheetBuffer(Buffer.alloc(MAX_IMPORT_FILE_BYTES + 1, 65), 'grande.csv'),
    ).rejects.toBeInstanceOf(UnsupportedSpreadsheetError);
  });
});
