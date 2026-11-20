import { readFileSync } from "fs";
import { join } from "path";
import type { DeadlockHero, DeadlockItem } from "../src/lib/api.js";

// Trimmed snapshots of api.deadlock-api.com/v1/assets, keyed by name.
const load = <T>(file: string): Record<string, T> =>
  JSON.parse(readFileSync(join(__dirname, "fixtures", file), "utf8"));

export const items = load<DeadlockItem>("items.json");
export const abilities = load<DeadlockItem>("abilities.json");
export const heroes = load<DeadlockHero>("heroes.json");

export function heroFor(ability: DeadlockItem): DeadlockHero | undefined {
  const id = ability.hero ?? ability.heroes?.[0];
  return Object.values(heroes).find((h) => h.id === id);
}
