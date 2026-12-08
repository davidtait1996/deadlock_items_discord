const ASSETS_BASE = "https://api.deadlock-api.com/v1/assets";

export interface ScaleFunction {
  class_name: string;
  stat_scale?: number;
  specific_stat_scale_type?: string;
}

export interface HeroStartingStat {
  value: number;
  display_stat_name: string;
}

export interface HeroItems {
  signature1?: string;
  signature2?: string;
  signature3?: string;
  signature4?: string;
}

export interface HeroImages {
  icon_image_small?: string;
  icon_image_small_webp?: string;
  minimap_image?: string;
  minimap_image_webp?: string;
}

export interface DeadlockHero {
  id: number;
  class_name: string;
  name: string;
  /** Released heroes are player_selectable and not disabled. */
  player_selectable?: boolean;
  disabled?: boolean;
  starting_stats?: Record<string, HeroStartingStat>;
  items?: HeroItems;
  images?: HeroImages;
}

export interface ItemProperty {
  value: number | string;
  label?: string;
  /** "{s:sign}" (show + on positive values), "+" or "-". */
  prefix?: string;
  postfix?: string;
  /** When the bonus applies, e.g. "against NPCs", "within Range". */
  conditional?: string;
  /** The property is hidden in-game while its value equals this. */
  disable_value?: number | string;
  icon?: string;
  css_class?: string;
  scale_function?: ScaleFunction;
}

export interface PropertyUpgrade {
  name: string;
  bonus: string | number;
  upgrade_type?: string;
  scale_stat_filter?: string;
}

export interface ItemUpgrade {
  property_upgrades?: PropertyUpgrade[];
}

export interface ItemDescription {
  desc?: string;
  active?: string;
  t1_desc?: string;
  t2_desc?: string;
  t3_desc?: string;
}

export interface TooltipPropertyRef {
  important_property?: string;
}

export interface TooltipPropertiesBlock {
  properties?: TooltipPropertyRef[];
}

export interface TooltipInfoSection {
  loc_string?: string;
  properties_block?: TooltipPropertiesBlock[];
  basic_properties?: string[];
}

export interface TooltipDetails {
  info_sections?: TooltipInfoSection[];
}

export interface TooltipSectionAttribute {
  loc_string?: string;
  properties?: string[];
  important_properties?: string[];
  elevated_properties?: string[];
  /** Status effects the attribute applies ("Silenced"), drawn as icons in-game. */
  important_properties_with_icon?: { name: string; icon?: string; localized_name?: string }[];
}

export interface TooltipSection {
  section_type: "innate" | "passive" | "active" | string;
  section_attributes: TooltipSectionAttribute[];
}

export interface DeadlockItem {
  id: number;
  class_name: string;
  name: string;
  image: string;
  image_webp: string;
  shop_image?: string;
  shop_image_webp?: string;
  type: "weapon" | "ability" | "upgrade" | string;
  /** For abilities: "signature", "ultimate", "innate", "melee", ... */
  ability_type?: string;
  item_slot_type?: "weapon" | "vitality" | "spirit" | string;
  item_tier?: number;
  cost?: number;
  description?: ItemDescription;
  is_active_item?: boolean;
  shopable?: boolean;
  hero?: number;
  heroes?: number[];
  properties?: Record<string, ItemProperty>;
  upgrades?: ItemUpgrade[];
  tooltip_sections?: TooltipSection[];
  tooltip_details?: TooltipDetails;
}

export async function fetchAllItems(): Promise<DeadlockItem[]> {
  const res = await fetch(`${ASSETS_BASE}/items`);
  if (!res.ok) throw new Error(`Failed to fetch items: ${res.status} ${res.url}`);
  return res.json();
}

export async function fetchAllHeroes(): Promise<DeadlockHero[]> {
  const res = await fetch(`${ASSETS_BASE}/heroes`);
  if (!res.ok) throw new Error(`Failed to fetch heroes: ${res.status} ${res.url}`);
  return res.json();
}
