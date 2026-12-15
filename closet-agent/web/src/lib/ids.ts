// Database ids in URLs (/api/photos/:id). Postgres rejects a parameter that isn't a valid INTEGER (NaN, 1.5,
// 99999999999) with an error, so routes check the id first and answer 404 instead of crashing.

const MAX_INTEGER = 2147483647; // Postgres INTEGER

/** The id in `text` if it's a positive whole number that fits in an INTEGER column, else null. */
export function parseId(text: string): number | null {
  if (!/^[1-9][0-9]*$/.test(text)) return null;
  const id = Number(text);
  return id <= MAX_INTEGER ? id : null;
}
