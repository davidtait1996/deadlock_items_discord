import { EmbedBuilder } from "discord.js";
import type { DeadlockItem, ItemProperty } from "./api.js";

const SLOT_COLORS: Record<string, number> = {
  weapon: 0xe8a838,
  vitality: 0x86c921,
  spirit: 0x9f6aff,
};

const IGNORED_PROPERTIES = new Set(["model_scale"]);

function formatProperty(prop: ItemProperty): string {
  const value = typeof prop.value === "number"
    ? Number.isInteger(prop.value) ? String(prop.value) : prop.value.toFixed(2)
    : prop.value;
  return `${value}${prop.postfix ?? ""}`;
}

function labelFor(key: string, prop: ItemProperty): string {
  return prop.label ?? key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function stripHtml(text: string): string {
  return text
    .replace(/<svg[\s\S]*?<\/svg>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(text: string, max = 1024): string {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

export function buildItemEmbed(item: DeadlockItem): EmbedBuilder {
  const slot = item.item_slot_type ?? "";
  const color = SLOT_COLORS[slot] ?? 0x8855cc;

  const embed = new EmbedBuilder()
    .setTitle(item.name)
    .setColor(color)
    .setThumbnail(item.shop_image_webp ?? item.shop_image ?? null)
    .setImage(item.shop_image_webp ?? item.shop_image ?? null);

  // Category, tier, cost inline row
  if (slot) {
    embed.addFields({ name: "Category", value: capitalize(slot), inline: true });
  }
  if (item.item_tier != null) {
    embed.addFields({ name: "Tier", value: String(item.item_tier), inline: true });
  }
  if (item.cost != null) {
    embed.addFields({ name: "Cost", value: `${item.cost.toLocaleString()} souls`, inline: true });
  }

  // Active/passive label
  if (item.is_active_item != null) {
    embed.addFields({ name: "Activation", value: item.is_active_item ? "Active" : "Passive", inline: true });
  }

  // Description
  const desc = item.description?.desc ?? item.description?.active;
  if (desc) {
    embed.addFields({ name: "Description", value: truncate(stripHtml(desc)), inline: false });
  }

  // Stats
  if (item.properties && Object.keys(item.properties).length > 0) {
    const propLines = Object.entries(item.properties)
      .filter(([key, prop]) => {
        const v = Number(prop.value);
        return !IGNORED_PROPERTIES.has(key) && v !== 0 && v !== -1;
      })
      .slice(0, 10)
      .map(([key, prop]) => `**${labelFor(key, prop)}:** ${formatProperty(prop)}`);

    if (propLines.length > 0) {
      embed.addFields({ name: "Stats", value: propLines.join("\n"), inline: false });
    }
  }

  // Upgrades
  if (item.upgrades && item.upgrades.length > 0) {
    const upgradeLines = item.upgrades.map((upgrade, i) => {
      const stats = (upgrade.property_upgrades ?? [])
        .map((u) => `+${u.bonus} ${u.name.replace(/([A-Z])/g, " $1").trim()}`)
        .join(", ");
      return `**Tier ${i + 1}:** ${stats || "No stats"}`;
    });
    embed.addFields({ name: "Upgrades", value: upgradeLines.join("\n"), inline: false });
  }

  embed.setFooter({ text: `Tier ${item.item_tier ?? "?"} • ${item.class_name}` });

  return embed;
}
