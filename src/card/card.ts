import type { DeadlockHero, DeadlockItem, ItemProperty, TooltipSection, TooltipSectionAttribute } from "../lib/api.js";

/**
 * A Card is the display-ready description of one shop item or one hero ability:
 * every string is finished plain text (no HTML, no entities; descriptions may
 * contain "\n" line breaks), and colours are semantic Accents. Adapters (PNG,
 * Discord embed) only lay it out.
 */
export type Card = ItemCard | AbilityCard;

export type Accent = "weapon" | "vitality" | "spirit" | "neutral" | "ability";

export interface CardStat {
  label: string;
  value: string;
}

export interface ItemStat extends CardStat {
  /** e.g. "✕0.19 spirit" */
  scaling?: string;
}

/** An Effect Paragraph: one paragraph of an Effect, with the numbers the game shows under it. */
export interface ItemEffectBlock {
  text?: string;
  /** Highlights: the paragraph's headline numbers. */
  highlights: ItemStat[];
  /** Statuses it applies ("Silenced"). */
  statuses: string[];
  stats: ItemStat[];
}

/** A passive or active effect: what the item does beyond its stat bonuses. */
export interface ItemEffect {
  kind: "passive" | "active";
  cooldown?: string;
  blocks: ItemEffectBlock[];
}

export interface ItemCard {
  kind: "item";
  name: string;
  accent: Accent;
  tierLabel?: string;
  imageUrl?: string;
  /** Category and Cost, in display order. Passive/active shows on each effect instead. */
  facts: CardStat[];
  /** Always-on stat bonuses, values signed ("+8%"). */
  innate: ItemStat[];
  /** Every passive and active effect, in tooltip order. */
  effects: ItemEffect[];
}

export interface AbilityStat extends CardStat {
  /** e.g. "✕0.80 spirit" */
  scaling?: string;
  /** Melee and bullet stats are drawn in the weapon colour. */
  tone: "ability" | "weapon";
}

export interface AbilityUpgrade {
  /** Ability points to unlock this tier. */
  cost: number;
  /** One bonus per line. */
  lines: string[];
}

export interface AbilityCard {
  kind: "ability";
  name: string;
  accent: "ability";
  imageUrl?: string;
  heroName?: string;
  heroIconUrl?: string;
  description?: string;
  stats: AbilityStat[];
  upgrades: AbilityUpgrade[];
}

const IGNORED_PROPERTIES = new Set(["model_scale"]);
const MAX_ABILITY_STATS = 6;
const UPGRADE_COSTS = [1, 2, 5];

const SCALE_LABELS: Record<string, string> = {
  scale_function_tech_damage: "spirit",
  scale_function_bullet_damage: "bullet",
  scale_function_healing: "spirit",
  scale_function_health: "spirit",
};

const SPECIFIC_STAT_LABELS: Record<string, string> = {
  ELightMeleeDamage: "light melee",
  EHeavyMeleeDamage: "heavy melee",
  ETechPower: "spirit",
  ETechDuration: "duration",
  ETechRange: "range",
  ETechRadius: "radius",
  ETechCooldown: "cooldown",
  EHealingOutput: "healing",
  EMaxHealth: "max HP",
};

const SCALE_STAT_LABELS: Record<string, string> = {
  ETechPower: "Spirit",
  ETechRange: "Spirit Range",
  EBulletDamage: "Bullet",
  EHealingOutput: "Healing",
  EMaxHealth: "Max Health",
};

export function describeItem(item: DeadlockItem): ItemCard {
  const slot = item.item_slot_type ?? "";
  const facts: CardStat[] = [];
  if (slot) facts.push({ label: "Category", value: capitalize(slot) });
  if (item.cost != null) facts.push({ label: "Cost", value: `${item.cost.toLocaleString("en-US")} souls` });

  const props = item.properties ?? {};
  const stat = (key: string): ItemStat | undefined => {
    const p = props[key];
    if (!p || !p.label || IGNORED_PROPERTIES.has(key) || isHidden(p)) return undefined;
    let label = decodeEntities(p.label);
    // "Weapon Damage" + "within Range"; skip labels that already say it ("... vs. NPCs").
    if (p.conditional && !/\bvs\.?\s/i.test(label)) label += ` ${p.conditional}`;
    return { label, value: signedValue(p), scaling: scalingText(p) };
  };
  const stats = (keys: string[] | undefined) => (keys ?? []).map(stat).filter((s): s is ItemStat => !!s);

  const sections = item.tooltip_sections ?? [];
  const innate: ItemStat[] = [];
  const effects: ItemEffect[] = [];
  for (const section of sections) {
    if (section.section_type === "innate") {
      for (const a of section.section_attributes ?? []) innate.push(...stats(a.elevated_properties), ...stats(a.properties));
      continue;
    }
    // Untyped sections are passive effects in-game (e.g. Berserker's stacking bonus).
    const effect: ItemEffect = { kind: section.section_type === "active" ? "active" : "passive", blocks: [] };
    for (const a of section.section_attributes ?? []) {
      const block = effectBlock(a, stats);
      const cd = block.stats.findIndex((s) => s.label === "Cooldown");
      if (cd >= 0 && !effect.cooldown) effect.cooldown = block.stats.splice(cd, 1)[0].value;
      if (block.text || block.highlights.length || block.stats.length || block.statuses.length) effect.blocks.push(block);
    }
    if (effect.blocks.length || effect.cooldown) effects.push(effect);
  }
  if (sections.length === 0) innate.push(...stats(Object.keys(props)));

  return {
    kind: "item",
    name: item.name,
    accent: isSlotAccent(slot) ? slot : "neutral",
    tierLabel: item.item_tier != null ? `Tier ${item.item_tier}` : undefined,
    imageUrl: item.shop_image_webp ?? item.shop_image ?? undefined,
    facts,
    innate: dedupe(innate),
    effects,
  };
}

function effectBlock(a: TooltipSectionAttribute, stats: (keys: string[] | undefined) => ItemStat[]): ItemEffectBlock {
  const statusKeys = new Set((a.important_properties_with_icon ?? []).map((s) => s.name));
  return {
    text: a.loc_string ? plainText(a.loc_string) || undefined : undefined,
    highlights: stats((a.important_properties ?? []).filter((k) => !statusKeys.has(k))),
    statuses: (a.important_properties_with_icon ?? []).map((s) => s.localized_name ?? splitCamelCase(s.name)).filter(Boolean),
    stats: stats(a.properties),
  };
}

function dedupe(stats: ItemStat[]): ItemStat[] {
  const seen = new Set<string>();
  return stats.filter((s) => !seen.has(s.label) && seen.add(s.label));
}

/** Hidden like the game hides it: zero, the -1 "unset" sentinel, or the property's own "disabled" value. */
function isHidden(p: ItemProperty): boolean {
  const n = parseFloat(String(p.value));
  if (p.value === "" || p.value == null || n === 0 || n === -1) return true;
  return p.disable_value != null && p.disable_value !== "" && String(p.value) === String(p.disable_value);
}

/** formatValue plus the sign the tooltip shows: "{s:sign}" and "+" mean "+" on positive values. */
function signedValue(p: ItemProperty): string {
  const v = formatValue(p);
  if (v.startsWith("-")) return v;
  if (p.prefix === "{s:sign}" || p.prefix === "+") return `+${v}`;
  if (p.prefix === "-") return `-${v}`;
  return v;
}

/** "✕0.19 spirit": how much a value grows per point of another stat. */
function scalingText(p: ItemProperty): string | undefined {
  const scale = p.scale_function;
  if (scale?.stat_scale == null) return undefined;
  const type = scale.specific_stat_scale_type;
  if (type === "ELevelUpBoons") return `+${trimNumber(scale.stat_scale)} per boon`;
  const name = type ? (SPECIFIC_STAT_LABELS[type] ?? type) : (SCALE_LABELS[scale.class_name ?? ""] ?? "scaling");
  return `✕${scale.stat_scale.toFixed(2)} ${name}`;
}

function trimNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

/** `hero` is the ability's owner; it supplies the header and resolves hero-scaled stats. */
export function describeAbility(ability: DeadlockItem, hero: DeadlockHero | undefined): AbilityCard {
  const sections = ability.tooltip_sections ?? [];
  const description =
    sectionText(sections, "innate", "passive", "active") ??
    (plainText(ability.description?.desc ?? ability.description?.active ?? "") || undefined);

  const heroStats: Record<string, number> = {};
  for (const stat of Object.values(hero?.starting_stats ?? {})) {
    heroStats[stat.display_stat_name] = stat.value;
  }

  const allProps = ability.properties ?? {};
  const isDisplayable = (k: string, p: ItemProperty): boolean => {
    if (!p.label || IGNORED_PROPERTIES.has(k)) return false;
    const v = Number(p.value);
    if (isNaN(v)) return !!p.value;
    if (v === 0 || v === -1) return false;
    if (Math.abs(v) >= 0.05) return true;
    const scale = p.scale_function;
    return scale?.stat_scale != null && !!scale.specific_stat_scale_type && heroStats[scale.specific_stat_scale_type] != null;
  };

  const orderedKeys = tooltipPropertyOrder(ability);
  const statEntries: [string, ItemProperty][] = (
    orderedKeys.length > 0
      ? orderedKeys.filter((k) => allProps[k]).map((k): [string, ItemProperty] => [k, allProps[k]])
      : Object.entries(allProps)
  )
    .filter(([k, p]) => isDisplayable(k, p))
    .slice(0, MAX_ABILITY_STATS);

  const stats = statEntries.map(([, p]): AbilityStat => {
    const scale = p.scale_function;
    const isMelee = scale?.specific_stat_scale_type?.toLowerCase().includes("melee") ?? false;
    const isBullet = !isMelee && (p.css_class === "bullet_damage" || p.css_class === "weapon_damage");
    return {
      label: decodeEntities(p.label!),
      value: resolveAbilityValue(p, heroStats),
      scaling: scalingText(p),
      tone: isMelee || isBullet ? "weapon" : "ability",
    };
  });

  const propLabels: Record<string, string> = {};
  for (const [k, p] of Object.entries(allProps)) {
    if (p.label) propLabels[k] = decodeEntities(p.label);
  }
  const tierDescs = [ability.description?.t1_desc, ability.description?.t2_desc, ability.description?.t3_desc];
  const upgrades = (ability.upgrades ?? []).slice(0, 3).map((u, i): AbilityUpgrade => {
    const prewritten = tierDescs[i];
    const lines = prewritten
      ? plainText(prewritten).split("\n").filter(Boolean)
      : (u.property_upgrades ?? []).map((pu) => upgradeLine(pu, propLabels));
    return { cost: UPGRADE_COSTS[i] ?? i + 1, lines };
  });

  return {
    kind: "ability",
    name: ability.name,
    accent: "ability",
    imageUrl: ability.image_webp ?? ability.image ?? undefined,
    heroName: hero?.name || undefined,
    heroIconUrl: hero?.images?.icon_image_small_webp ?? hero?.images?.icon_image_small ?? undefined,
    description,
    stats,
    upgrades,
  };
}

/** Property keys in the order the game's own tooltip lists them: important first, then basic. */
function tooltipPropertyOrder(ability: DeadlockItem): string[] {
  const important: string[] = [];
  const basic: string[] = [];
  for (const section of ability.tooltip_details?.info_sections ?? []) {
    for (const block of section.properties_block ?? []) {
      for (const ref of block.properties ?? []) {
        if (ref.important_property && !important.includes(ref.important_property)) important.push(ref.important_property);
      }
    }
    for (const key of section.basic_properties ?? []) {
      if (!important.includes(key) && !basic.includes(key)) basic.push(key);
    }
  }
  return [...important, ...basic];
}

/** Near-zero values are placeholders for "scales off a hero stat"; show the resolved number instead. */
function resolveAbilityValue(p: ItemProperty, heroStats: Record<string, number>): string {
  const v = Number(p.value);
  const scale = p.scale_function;
  if (!isNaN(v) && Math.abs(v) < 0.05 && scale?.stat_scale != null && scale.specific_stat_scale_type) {
    const base = heroStats[scale.specific_stat_scale_type];
    if (base != null) return String(Math.round(base * scale.stat_scale));
  }
  return formatValue(p);
}

function upgradeLine(
  pu: { name: string; bonus: string | number; upgrade_type?: string; scale_stat_filter?: string },
  propLabels: Record<string, string>,
): string {
  const label = propLabels[pu.name] ?? splitCamelCase(pu.name);
  if (pu.upgrade_type === "EAddToScale") {
    const stat = pu.scale_stat_filter ? (SCALE_STAT_LABELS[pu.scale_stat_filter] ?? pu.scale_stat_filter) : "Spirit";
    return `Increased ${label} ${stat} Scaling by ×${pu.bonus}`;
  }
  const prefix = typeof pu.bonus === "number" && pu.bonus > 0 ? "+" : "";
  return `${prefix}${pu.bonus} ${label}`;
}

function sectionText(sections: TooltipSection[], ...types: string[]): string | undefined {
  for (const type of types) {
    const text = sections.find((s) => s.section_type === type)?.section_attributes?.[0]?.loc_string ?? "";
    if (text) return plainText(text) || undefined;
  }
  return undefined;
}

function formatValue(prop: ItemProperty): string {
  const v = typeof prop.value === "number"
    ? Number.isInteger(prop.value) ? String(prop.value) : prop.value.toFixed(2)
    : prop.value;
  // Some values already carry their unit ("10m" with postfix "m"); don't add it twice.
  const postfix = prop.postfix && !String(v).endsWith(prop.postfix) ? prop.postfix : "";
  return decodeEntities(`${v}${postfix}`);
}

function isSlotAccent(slot: string): slot is "weapon" | "vitality" | "spirit" {
  return slot === "weapon" || slot === "vitality" || slot === "spirit";
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function splitCamelCase(s: string): string {
  return s.replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").replace(/([a-z])([A-Z])/g, "$1 $2");
}

/**
 * API rich text → plain text. Inline icons (`<svg>`, `<img>`, `<Panel>`) sit between
 * words, so they become a space; `<br>` becomes a newline, so paragraphs ("\n\n")
 * and bonus lists ("\n") survive. Highlight spans vanish without a space so
 * "-<span>5</span>s" stays "-5s".
 */
function plainText(html: string): string {
  const text = html
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<(img|Panel)\b[^>]*>/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/<\/?br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(text)
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? m;
  });
}
