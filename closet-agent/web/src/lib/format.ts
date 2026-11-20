// Small display helpers, safe to use on the server and in the browser.

/** Folder name -> label: "upper_body" -> "Upper body", "t-shirt" -> "T-shirt". */
export function pretty(name: string): string {
  return name.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
