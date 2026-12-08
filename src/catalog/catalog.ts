import Fuse from "fuse.js";
import type { DeadlockHero, DeadlockItem } from "../lib/api.js";

/** One autocomplete choice: what the user sees, and the unique key the command receives. */
export interface Suggestion {
  label: string;
  key: string;
}

/**
 * The searchable set of Items, Abilities and released Heroes the bot currently knows.
 * Keys are `class_name`s, which are unique; lookups also accept an exact name
 * for values typed without picking a suggestion.
 */
export interface Catalog {
  suggestItems(query: string): Suggestion[];
  /** Typing the start of a hero's name (2+ characters) browses that hero's abilities. */
  suggestAbilities(query: string): Suggestion[];
  findItem(keyOrName: string): DeadlockItem | undefined;
  findAbility(keyOrName: string): DeadlockItem | undefined;
  /** The ability's one released owner; undefined for roster-wide abilities (Mantle, Dash, ...). */
  heroOf(ability: DeadlockItem): DeadlockHero | undefined;
  readonly counts: { items: number; abilities: number; heroes: number };
}

/** Discord shows at most 25 autocomplete choices. */
const MAX_SUGGESTIONS = 25;
const FUSE_OPTIONS = { keys: ["name"], threshold: 0.35, minMatchCharLength: 1 };
const SLOT_ORDER: Record<string, number> = { weapon: 0, vitality: 1, spirit: 2 };

export function buildCatalog(allItems: DeadlockItem[], allHeroes: DeadlockHero[]): Catalog {
  const named = allItems.filter((i) => i.name && i.name.trim() !== "");
  const heroById = new Map(allHeroes.map((h) => [h.id, h]));
  const released = allHeroes.filter(isReleased);
  const releasedIds = new Set(released.map((h) => h.id));
  const releasedOwners = (a: DeadlockItem) => (a.heroes ?? []).filter((id) => releasedIds.has(id));

  const items = named
    .filter((i) => i.shopable === true)
    .sort((a, b) =>
      (SLOT_ORDER[a.item_slot_type ?? ""] ?? 99) - (SLOT_ORDER[b.item_slot_type ?? ""] ?? 99) ||
      (a.item_tier ?? 99) - (b.item_tier ?? 99) ||
      a.name.localeCompare(b.name),
    );

  // class_name → ability slot (1-4), from each hero's signature list; orders a hero's kit.
  const abilitySlot = new Map<string, number>();
  for (const hero of allHeroes) {
    for (const [key, className] of Object.entries(hero.items ?? {})) {
      const m = key.match(/^signature(\d)$/);
      if (m && className) abilitySlot.set(className, parseInt(m[1], 10));
    }
  }
  const sortHeroName = (a: DeadlockItem) => heroById.get(a.hero ?? a.heroes?.[0] ?? -1)?.name ?? "";
  // Every hero's basic melee is its own "Melee" ability with nothing to show; leave them out.
  const abilities = named
    .filter((i) =>
      i.type === "ability" &&
      i.ability_type !== "melee" &&
      (i.heroes?.length ?? 0) > 0 &&
      !i.name.includes("_") &&
      releasedOwners(i).length > 0,
    )
    .sort((a, b) =>
      sortHeroName(a).localeCompare(sortHeroName(b)) ||
      (abilitySlot.get(a.class_name) ?? 99) - (abilitySlot.get(b.class_name) ?? 99),
    );

  const itemFuse = new Fuse(items, FUSE_OPTIONS);
  const abilityFuse = new Fuse(abilities, FUSE_OPTIONS);
  const heroFuse = new Fuse(released, FUSE_OPTIONS);
  const search = <T>(fuse: Fuse<T>, all: T[], query: string): T[] =>
    query ? fuse.search(query, { limit: MAX_SUGGESTIONS }).map((r) => r.item) : all.slice(0, MAX_SUGGESTIONS);

  const heroOf = (ability: DeadlockItem): DeadlockHero | undefined => {
    const owners = releasedOwners(ability);
    return owners.length === 1 ? heroById.get(owners[0]) : undefined;
  };
  const find = (list: DeadlockItem[], keyOrName: string) =>
    list.find((i) => i.class_name === keyOrName) ?? list.find((i) => i.name === keyOrName);

  return {
    suggestItems: (query) => search(itemFuse, items, query).map((i) => ({ label: i.name, key: i.class_name })),

    suggestAbilities(query) {
      const hero = query.length >= 2 ? heroFuse.search(query, { limit: 1 })[0]?.item : undefined;
      if (hero && hero.name.toLowerCase().startsWith(query.toLowerCase())) {
        return abilities
          .filter((a) => a.hero === hero.id || (a.heroes?.includes(hero.id) ?? false))
          .slice(0, MAX_SUGGESTIONS)
          .map((a) => ({ label: `${hero.name} • ${a.name}`, key: a.class_name }));
      }
      return search(abilityFuse, abilities, query).map((a) => {
        const owner = heroOf(a);
        return { label: owner ? `${owner.name} • ${a.name}` : a.name, key: a.class_name };
      });
    },

    findItem: (keyOrName) => find(items, keyOrName),
    findAbility: (keyOrName) => find(abilities, keyOrName),
    heroOf,
    counts: { items: items.length, abilities: abilities.length, heroes: released.length },
  };
}

function isReleased(hero: DeadlockHero): boolean {
  return hero.player_selectable === true && hero.disabled !== true;
}
