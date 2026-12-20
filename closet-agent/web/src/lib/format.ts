// Small display helpers, safe to use on the server and in the browser.

/** Taxonomy name -> label: "upper_body" -> "Upper body", "t-shirt" -> "T-shirt". */
export function pretty(name: string): string {
  return name.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

/** "1 item", otherwise "N items" (0 items, 2 items, …). */
export function itemCount(n: number): string {
  return `${n} ${n === 1 ? "item" : "items"}`;
}
