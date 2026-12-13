// Reads CSV text into rows of objects keyed by the header line. Handles quoted cells,
// including commas, doubled quotes and line breaks inside quotes.
// Throws a ParseError with the line number for a row with the wrong number of cells
// or a quote that is never closed.
export class ParseError extends Error {
  constructor(line, message) { super(`Line ${line}: ${message}`); this.line = line; }
}

export function readTable(text) {
  const records = []; // [line number, cells]
  let cells = [], cell = "", quoted = false, line = 1, start = 1;
  const endCell = () => { cells.push(cell); cell = ""; };
  const endRow = () => { endCell(); if (cells.some((c) => c.trim() !== "")) records.push([start, cells]); cells = []; start = line; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else { if (ch === "\n") line++; cell += ch; }
    } else if (ch === '"') quoted = true;
    else if (ch === ",") endCell();
    else if (ch === "\n") { line++; endRow(); }
    else if (ch !== "\r") cell += ch;
  }
  if (quoted) throw new ParseError(start, "quote is never closed");
  if (cell !== "" || cells.length) endRow();
  const [, header] = records[0];
  return records.slice(1).map(([n, row]) => {
    if (row.length !== header.length) throw new ParseError(n, "wrong number of cells");
    return Object.fromEntries(header.map((h, j) => [h.trim(), row[j].trim()]));
  });
}
