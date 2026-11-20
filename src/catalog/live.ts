import { fetchAllHeroes, fetchAllItems } from "../lib/api.js";
import { buildCatalog, type Catalog } from "./catalog.js";

const REFRESH_INTERVAL_MS = 1000 * 60 * 60; // 1 hour

// Empty until the first load lands: suggestions are empty and lookups say "not found".
let current: Catalog = buildCatalog([], []);

/** The Catalog as of the latest successful refresh. */
export function catalog(): Catalog {
  return current;
}

export async function startCatalogRefresh(): Promise<void> {
  await refresh();
  setInterval(refresh, REFRESH_INTERVAL_MS);
}

// A failed refresh keeps the previous Catalog; an unhandled rejection here would exit the process.
async function refresh(): Promise<void> {
  try {
    const [items, heroes] = await Promise.all([fetchAllItems(), fetchAllHeroes()]);
    current = buildCatalog(items, heroes);
    const { items: i, abilities: a, heroes: h } = current.counts;
    console.log(`[catalog] Loaded ${i} items, ${a} abilities, ${h} released heroes`);
  } catch (err) {
    console.warn("[catalog] Refresh failed, keeping previous data:", err);
  }
}
