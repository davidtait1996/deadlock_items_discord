import { EmbedBuilder } from "discord.js";
import type { AbilityCard, Accent, Card, ItemCard } from "./card.js";

const ACCENT_COLOR: Record<Accent, number> = {
  weapon: 0xe8a838,
  vitality: 0x86c921,
  spirit: 0x9f6aff,
  neutral: 0x8855cc,
  ability: 0xbc8ee8,
};

// Discord rejects embed field values over 1024 characters.
const FIELD_MAX = 1024;

/** Renders a Card as a Discord embed: the fallback when the PNG render fails. */
export function cardEmbed(card: Card): EmbedBuilder {
  return card.kind === "item" ? itemEmbed(card) : abilityEmbed(card);
}

function itemEmbed(card: ItemCard): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(card.name)
    .setColor(ACCENT_COLOR[card.accent])
    .setThumbnail(card.imageUrl ?? null);

  if (card.tierLabel) embed.setFooter({ text: card.tierLabel });
  for (const fact of card.facts) {
    embed.addFields({ name: fact.label, value: fact.value, inline: true });
  }
  if (card.passive) embed.addFields({ name: "Passive", value: truncate(card.passive) });
  if (card.active) embed.addFields({ name: "Active", value: truncate(card.active) });
  if (card.stats.length) {
    embed.addFields({ name: "Stats", value: truncate(card.stats.map((s) => `**${s.label}:** ${s.value}`).join("\n")) });
  }
  return embed;
}

function abilityEmbed(card: AbilityCard): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(card.name)
    .setColor(ACCENT_COLOR[card.accent])
    .setThumbnail(card.imageUrl ?? null);

  if (card.heroName) embed.setAuthor({ name: card.heroName, iconURL: card.heroIconUrl });
  if (card.description) embed.setDescription(truncate(card.description, 4096));
  if (card.stats.length) {
    const lines = card.stats.map((s) => `**${s.label}:** ${s.value}${s.scaling ? ` (${s.scaling})` : ""}`);
    embed.addFields({ name: "Stats", value: truncate(lines.join("\n")) });
  }
  if (card.upgrades.length) {
    const lines = card.upgrades.map((u) => `**◆${u.cost}:** ${u.lines.join(" · ") || "—"}`);
    embed.addFields({ name: "Upgrades", value: truncate(lines.join("\n")) });
  }
  return embed;
}

function truncate(text: string, max = FIELD_MAX): string {
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}
