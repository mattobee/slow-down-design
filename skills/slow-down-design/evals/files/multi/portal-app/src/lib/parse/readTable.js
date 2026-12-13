// Reads comma separated text into rows of objects keyed by the header line.
// Throws a ParseError with the line number for a row with the wrong number of cells.
export class ParseError extends Error {
  constructor(line, message) { super(`Line ${line}: ${message}`); this.line = line; }
}

export function readTable(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n").filter((l) => l.trim() !== "");
  const header = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line, i) => {
    const cells = line.split(",");
    if (cells.length !== header.length) throw new ParseError(i + 2, "wrong number of cells");
    return Object.fromEntries(header.map((h, j) => [h, cells[j].trim()]));
  });
}
