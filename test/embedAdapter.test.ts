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
    expect(embed.fields?.map((f) => f.name)).toEqual(["Category", "Cost", "Stats", "Passive", "Active · 40s cooldown"]);
    expect(embed.fields?.[2].value).toBe("**+5%** Fire Rate");
    expect(embed.fields?.[3].value).toContain("**Shock Damage:** 37 (✕0.19 spirit)");
  });

  it("gives each of an item's effects its own field", () => {
    const embed = cardEmbed(describeItem(items["Mystic Conduit"])).toJSON();
    expect(embed.fields?.map((f) => f.name)).toEqual(["Category", "Cost", "Passive", "Passive · 25s cooldown"]);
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
    const long = { kind: "passive" as const, blocks: [{ text: "x".repeat(5000), highlights: [], statuses: [], stats: [] }] };
    const embed = cardEmbed({ ...card, effects: [long] }).toJSON();
    expect(embed.fields?.every((f) => f.value.length <= 1024)).toBe(true);
  });
});
