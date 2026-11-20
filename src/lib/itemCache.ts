import Fuse from "fuse.js";
import { fetchAllItems, fetchAllHeroes, type DeadlockItem, type DeadlockHero } from "./api.js";

let shopItems: DeadlockItem[] = [];
let abilities: DeadlockItem[] = [];
let heroList: DeadlockHero[] = [];
let shopFuse: Fuse<DeadlockItem>;
let abilityFuse: Fuse<DeadlockItem>;
let heroFuse: Fuse<DeadlockHero>;
let heroMap = new Map<number, DeadlockHero>();

const REFRESH_INTERVAL_MS = 1000 * 60 * 60; // 1 hour

const fuseOptions = {
  keys: ["name"],
  threshold: 0.35,
  minMatchCharLength: 1,
};

export async function initItemCache(): Promise<void> {
  await safeRefresh();
  setInterval(safeRefresh, REFRESH_INTERVAL_MS);
}

// A failed refresh keeps the previous data; an unhandled rejection here would exit the process.
async function safeRefresh(): Promise<void> {
  try {
    await refreshCache();
  } catch (err) {
    console.warn("[cache] Refresh failed, keeping previous data:", err);
  }
}

async function refreshCache(): Promise<void> {
  const [all, heroes] = await Promise.all([fetchAllItems(), fetchAllHeroes()]);
  const named = all.filter((i) => i.name && i.name.trim() !== "");

  const SLOT_ORDER: Record<string, number> = { weapon: 0, vitality: 1, spirit: 2 };
  shopItems = named
    .filter((i) => i.shopable === true)
    .sort((a, b) => {
      const slotA = SLOT_ORDER[a.item_slot_type ?? ""] ?? 99;
      const slotB = SLOT_ORDER[b.item_slot_type ?? ""] ?? 99;
      if (slotA !== slotB) return slotA - slotB;
      const tierA = a.item_tier ?? 99;
      const tierB = b.item_tier ?? 99;
      if (tierA !== tierB) return tierA - tierB;
      return (a.name ?? "").localeCompare(b.name ?? "");
    });
  heroMap = new Map(heroes.map((h) => [h.id, h]));
  heroList = heroes.filter((h) => h.name && !h.name.includes("_"));

  // Build class_name → ability slot (1-4) from each hero's signature list
  const abilitySlotMap = new Map<string, number>();
  for (const hero of heroes) {
    const sigs = hero.items;
    if (!sigs) continue;
    for (const [key, className] of Object.entries(sigs)) {
      const m = key.match(/^signature(\d)$/);
      if (m && className) abilitySlotMap.set(className, parseInt(m[1], 10));
    }
  }

  abilities = named
    .filter((i) => i.type === "ability" && (i.heroes?.length ?? 0) > 0 && !i.name.includes("_"))
    .sort((a, b) => {
      const heroA = heroMap.get(a.hero ?? a.heroes?.[0] ?? -1);
      const heroB = heroMap.get(b.hero ?? b.heroes?.[0] ?? -1);
      const nameA = heroA?.name ?? "";
      const nameB = heroB?.name ?? "";
      const nameCmp = nameA.localeCompare(nameB);
      if (nameCmp !== 0) return nameCmp;
      const slotA = abilitySlotMap.get(a.class_name) ?? 99;
      const slotB = abilitySlotMap.get(b.class_name) ?? 99;
      return slotA - slotB;
    });

  shopFuse = new Fuse(shopItems, fuseOptions);
  abilityFuse = new Fuse(abilities, fuseOptions);
  heroFuse = new Fuse(heroList, fuseOptions);

  console.log(`[cache] Loaded ${shopItems.length} shop items, ${abilities.length} abilities, ${heroMap.size} heroes`);
}

export function getHeroById(id: number): DeadlockHero | undefined {
  return heroMap.get(id);
}

export function searchHeroes(query: string, limit = 25): DeadlockHero[] {
  if (!heroFuse) return [];
  if (!query) return heroList.slice(0, limit);
  return heroFuse.search(query, { limit }).map((r) => r.item);
}

export function getAbilitiesByHero(heroId: number): DeadlockItem[] {
  return abilities.filter((a) => a.hero === heroId || (a.heroes?.includes(heroId) ?? false));
}

export function searchItems(query: string, limit = 25): DeadlockItem[] {
  if (!shopFuse) return [];
  if (!query) return shopItems.slice(0, limit);
  return shopFuse.search(query, { limit }).map((r) => r.item);
}

export function searchAbilities(query: string, limit = 25): DeadlockItem[] {
  if (!abilityFuse) return [];
  if (!query) return abilities.slice(0, limit);
  return abilityFuse.search(query, { limit }).map((r) => r.item);
}

export function getItemByName(name: string): DeadlockItem | undefined {
  return shopItems.find((i) => i.name === name);
}

export function getAbilityByName(name: string): DeadlockItem | undefined {
  return abilities.find((i) => i.name === name);
}
