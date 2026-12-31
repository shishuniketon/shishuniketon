export type SpreadsheetFormat = "xlsx" | "csv" | "tsv";

export function parseSpreadsheetFormat(raw?: string | null): SpreadsheetFormat {
  const f = (raw ?? "").trim().toLowerCase();
  if (f === "csv") return "csv";
  if (f === "tsv") return "tsv";
  return "xlsx";
}

export function formatExtension(fileName: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  return m ? m[1].toLowerCase() : "";
}

export function spreadsheetMime(format: SpreadsheetFormat): string {
  if (format === "csv") return "text/csv; charset=utf-8";
  if (format === "tsv") return "text/tab-separated-values; charset=utf-8";
  return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
}

export function spreadsheetHeaders(fileName: string, format: SpreadsheetFormat, asciiFallback?: string): Record<string, string> {
  const fallback = asciiFallback ?? fileName.replace(/[^\x20-\x7E]/g, "_");
  return {
    "Content-Type": spreadsheetMime(format),
    "Content-Disposition": `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    "Cache-Control": "no-store",
  };
}

/** Neutralise spreadsheet formula injection in text cells before writing out. */
export function safeCellText(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

/**
 * Serializes 2D grid data as UTF-8 with BOM (`\uFEFF`) so Windows Microsoft Excel,
 * LibreOffice Calc, WPS Office and Google Sheets render Bangla text correctly with zero extra prompts.
 */
export function serializeDelimited(rows: (string | number | null | undefined)[][], sep: "," | "\t"): Buffer {
  const lines = rows.map((row) =>
    row
      .map((cell) => {
        if (cell === null || cell === undefined) return "";
        const raw = typeof cell === "number" ? String(cell) : safeCellText(String(cell));
        const needsQuote = raw.includes(sep) || raw.includes('"') || raw.includes("\n") || raw.includes("\r");
        return needsQuote ? `"${raw.replace(/"/g, '""')}"` : raw;
      })
      .join(sep),
  );
  return Buffer.from("\uFEFF" + lines.join("\r\n") + "\r\n", "utf8");
}

/** Checks whether buffer looks like plain UTF-8/UTF-16 text (not binary ZIP/PDF/image). */
export function looksLikeTextSpreadsheet(buf: Buffer): boolean {
  if (buf.length === 0) return false;
  // Reject ZIP (.xlsx/.xlsm/.zip), PDF, PNG/JPG magic bytes
  if (buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b) return false;
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "%PDF") return false;
  // Allow UTF-16 LE BOM ("Unicode Text" saved by Excel on Windows)
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return true;
  // Reject NUL bytes anywhere in UTF-8 text
  return !buf.includes(0x00);
}

function decodeTextBuffer(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString("utf16le").replace(/^\uFEFF/, "");
  }
  return buf.toString("utf8").replace(/^\uFEFF/, "");
}

function detectDelimiter(text: string, hintExt: string): string {
  if (hintExt === "tsv") return "\t";
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  let tabs = 0;
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === "\t") tabs++;
      else if (ch === ",") commas++;
      else if (ch === ";") semis++;
    }
  }
  if (tabs > commas && tabs > semis) return "\t";
  if (semis > commas && commas === 0) return ";";
  return ",";
}

/** RFC-4180 parser handling quoted cells, commas, tabs, semicolons and multiline strings. */
export function parseDelimited(buf: Buffer, hintExt = "csv"): (string | null)[][] {
  const text = decodeTextBuffer(buf);
  const sep = detectDelimiter(text, hintExt);
  const rows: (string | null)[][] = [];
  let row: (string | null)[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field.trim() === "" ? null : field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim() === "" ? null : field.trim());
      if (row.some((c) => c !== null)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim() === "" ? null : field.trim());
    if (row.some((c) => c !== null)) rows.push(row);
  }
  return rows;
}
