import { describe, expect, it } from "vitest";
import { describeAbility, describeItem } from "../src/card/card.js";
import { cardEmbed } from "../src/card/embedAdapter.js";
import { abilities, heroFor, items } from "./fixtures.js";

describe("cardEmbed", () => {
  it("shows the same content as the item card", () => {
    const card = describeItem(items["Capacitor"]);
    const embed = cardEmbed(card).toJSON();
    expect(embed.title).toBe("Capacitor");
    expect(embed.color).toBe(0xe8a838);
    expect(embed.thumbnail?.url).toBe(card.imageUrl);
    expect(embed.fields?.map((f) => f.name)).toEqual(["Category", "Cost", "Type", "Passive", "Active", "Stats"]);
    expect(embed.fields?.at(-1)?.value.split("\n")).toHaveLength(card.stats.length);
  });

  it("renders an ability with its hero, scaling and upgrade costs", () => {
    const ability = abilities["Exploding Uppercut"];
    const embed = cardEmbed(describeAbility(ability, heroFor(ability))).toJSON();
    expect(embed.author?.name).toBe("Bebop");
    expect(embed.color).toBe(0xbc8ee8);
    const fields = Object.fromEntries((embed.fields ?? []).map((f) => [f.name, f.value]));
    expect(fields.Stats).toContain("**Uppercut Damage:** 63 (✕1.00 light melee)");
    expect(fields.Upgrades.split("\n").map((l) => l.slice(0, 6))).toEqual(["**◆1:*", "**◆2:*", "**◆5:*"]);
  });

  it("keeps every field within Discord's 1024-character limit", () => {
    const card = describeItem(items["Capacitor"]);
    const embed = cardEmbed({ ...card, passive: "x".repeat(5000) }).toJSON();
    expect(embed.fields?.every((f) => f.value.length <= 1024)).toBe(true);
  });
});
