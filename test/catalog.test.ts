import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { buildCatalog } from "../src/catalog/catalog.js";
import type { DeadlockHero, DeadlockItem } from "../src/lib/api.js";

// Full item + hero lists from deadlock-api, trimmed to the fields search uses.
const fx: { items: DeadlockItem[]; heroes: DeadlockHero[] } = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "catalog.json"), "utf8"),
);
// What the pre-Catalog search returned for the same data (class_names, in rank order):
// `items`/`abilities`/`topHero` are its exact calls (limit 25 / 1); the `*All` lists are uncapped.
const golden: {
  queries: string[];
  items: Record<string, string[]>;
  abilities: Record<string, string[]>;
  abilitiesAll: Record<string, string[]>;
  topHero: Record<string, string | null>;
  heroesAll: Record<string, string[]>;
  heroAbilities: Record<string, string[]>;
} = JSON.parse(readFileSync(join(__dirname, "fixtures", "search-golden.json"), "utf8"));

const catalog = buildCatalog(fx.items, fx.heroes);
const keys = (s: { key: string }[]) => s.map((x) => x.key);

const released = new Set(fx.heroes.filter((h) => h.player_selectable && !h.disabled).map((h) => h.class_name));
const heroByClass = new Map(fx.heroes.map((h) => [h.class_name, h]));
const itemByClass = new Map(fx.items.map((i) => [i.class_name, i]));
const releasedIds = new Set(fx.heroes.filter((h) => released.has(h.class_name)).map((h) => h.id));
// The Catalog keeps an ability when a released hero owns it and it isn't a basic Melee.
const kept = (cn: string) => {
  const a = itemByClass.get(cn)!;
  return a.ability_type !== "melee" && (a.heroes ?? []).some((id) => releasedIds.has(id));
};

describe("search matches the pre-Catalog behaviour", () => {
  it.each(golden.queries)("items for %j", (q) => {
    expect(keys(catalog.suggestItems(q))).toEqual(golden.items[q]);
  });

  // Melees, unreleased heroes and the abilities only they own are gone; everything else ranks as before.
  it.each(golden.queries)("abilities for %j", (q) => {
    const got = keys(catalog.suggestAbilities(q));
    const oldTop = golden.topHero[q];
    const topHero = q.length < 2 ? undefined : oldTop && released.has(oldTop) ? oldTop : golden.heroesAll[q].find((cn) => released.has(cn));
    if (topHero && heroByClass.get(topHero)!.name.toLowerCase().startsWith(q.toLowerCase())) {
      expect(got).toEqual(golden.heroAbilities[topHero].filter(kept).slice(0, 25));
    } else if (golden.abilitiesAll[q].every(kept)) {
      expect(got).toEqual(golden.abilities[q]);
    } else {
      // Removing entries lets lower-ranked ones in; the old survivors keep their order.
      const survivors = golden.abilities[q].filter(kept);
      expect(got.every(kept)).toBe(true);
      expect(got.length).toBe(Math.min(25, golden.abilitiesAll[q].filter(kept).length));
      expect(got.filter((k) => survivors.includes(k))).toEqual(survivors);
    }
  });
});

describe("Catalog", () => {
  it("only knows released heroes", () => {
    expect(catalog.counts).toEqual({ items: 173, abilities: 183, heroes: 44 });
    expect(catalog.suggestAbilities("raven").map((s) => s.label)).not.toContain("Raven • Full Auto");
  });

  it("leaves out every hero's basic Melee", () => {
    expect(catalog.suggestAbilities("melee").map((s) => s.label)).not.toContain("Abrams • Melee");
    expect(catalog.suggestAbilities("abr").map((s) => s.label)).not.toContain("Abrams • Melee");
    expect(catalog.findAbility("citadel_ability_melee_bull")).toBeUndefined();
  });

  it("resolves the one released owner of an ability the API also lists for unreleased heroes", () => {
    const pulse = catalog.findAbility("citadel_ability_chrono_pulse_grenade")!;
    expect(pulse.heroes!.length).toBeGreaterThan(1);
    expect(catalog.heroOf(pulse)?.name).toBe("Paradox");
  });

  it("treats roster-wide abilities as heroless", () => {
    const mantle = catalog.findAbility("Mantle")!;
    expect(catalog.heroOf(mantle)).toBeUndefined();
    expect(catalog.suggestAbilities("mantle")[0]).toEqual({ label: "Mantle", key: mantle.class_name });
  });

  it("browses a hero's kit when the query starts their name", () => {
    const kit = catalog.suggestAbilities("abr");
    expect(kit.length).toBeGreaterThan(4);
    expect(kit.every((s) => s.label.startsWith("Abrams • "))).toBe(true);
    expect(kit.map((s) => s.label)).toContain("Abrams • Siphon Life");
  });

  it("finds by key first, then by exact typed name", () => {
    const [first] = catalog.suggestItems("monster rounds");
    expect(catalog.findItem(first.key)?.name).toBe("Monster Rounds");
    expect(catalog.findItem("Monster Rounds")?.class_name).toBe(first.key);
    expect(catalog.findAbility("Siphon Life")?.name).toBe("Siphon Life");
    expect(catalog.findItem("monster rounds")).toBeUndefined();
  });

  it("is empty but usable before data arrives", () => {
    const empty = buildCatalog([], []);
    expect(empty.suggestItems("")).toEqual([]);
    expect(empty.suggestAbilities("abr")).toEqual([]);
    expect(empty.findItem("anything")).toBeUndefined();
  });
});
