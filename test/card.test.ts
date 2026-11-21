import { describe, expect, it } from "vitest";
import { describeAbility, describeItem } from "../src/card/card.js";
import { abilities, heroFor, items } from "./fixtures.js";

const ability = (name: string) => describeAbility(abilities[name], heroFor(abilities[name]));

describe("describeItem", () => {
  it("builds the header and facts for a shop item", () => {
    const card = describeItem(items["Capacitor"]);
    expect(card).toMatchObject({
      kind: "item",
      name: "Capacitor",
      accent: "weapon",
      tierLabel: "Tier 4",
      facts: [
        { label: "Category", value: "Weapon" },
        { label: "Cost", value: "6,400 souls" },
        { label: "Type", value: "Active" },
      ],
    });
    expect(card.imageUrl).toMatch(/capacitor\.webp$/);
  });

  it("carries both passive and active text as plain text", () => {
    const card = describeItem(items["Capacitor"]);
    expect(card.passive).toMatch(/^Your bullets have a chance to shock/);
    expect(card.active).toMatch(/^Launch a projectile/);
    expect(card.passive).not.toMatch(/[<>]/);
  });

  it("omits the section an item does not have", () => {
    expect(describeItem(items["Tesla Bullets"]).active).toBeUndefined();
    expect(describeItem(items["Silence Wave"]).passive).toBeUndefined();
  });

  it("maps each slot to its accent", () => {
    expect(describeItem(items["Silence Wave"]).accent).toBe("spirit");
    expect(describeItem(items["Melee Lifesteal"]).accent).toBe("vitality");
    expect(describeItem({ ...items["Capacitor"], item_slot_type: undefined }).accent).toBe("neutral");
  });

  it("keeps at most 8 labelled, non-zero stats with formatted values", () => {
    const { stats } = describeItem(items["Capacitor"]);
    expect(stats).toHaveLength(8);
    expect(stats[0]).toEqual({ label: "Cooldown", value: "40s" });
    expect(stats).toContainEqual({ label: "Proc Chance", value: "20%" });
    // The API sends "10m" with postfix "m"; the unit appears once.
    expect(stats).toContainEqual({ label: "Jump Radius", value: "10m" });
    expect(stats.every((s) => s.value !== "0" && s.value !== "-1")).toBe(true);
  });

  it("decodes HTML entities in labels", () => {
    const item = items["Melee Lifesteal"];
    const card = describeItem({
      ...item,
      properties: { Lifesteal: { value: 10, label: "Bullet &amp; Spirit Lifesteal", postfix: "%" } },
    });
    expect(card.stats).toEqual([{ label: "Bullet & Spirit Lifesteal", value: "10%" }]);
  });
});

describe("describeAbility", () => {
  it("takes the header from the ability and its hero", () => {
    const card = ability("Exploding Uppercut");
    expect(card).toMatchObject({ kind: "ability", accent: "ability", name: "Exploding Uppercut", heroName: "Bebop" });
    expect(card.heroIconUrl).toMatch(/bebop_sm\.webp$/);
    expect(card.description).toMatch(/^Deal melee damage to nearby enemies/);
  });

  it("resolves hero-scaled stats from the hero's starting stats", () => {
    const uppercut = ability("Exploding Uppercut").stats[0];
    expect(uppercut).toEqual({ label: "Uppercut Damage", value: "63", scaling: "✕1.00 light melee", tone: "weapon" });
  });

  it("drops hero-scaled stats when the hero is unknown", () => {
    const card = describeAbility(abilities["Exploding Uppercut"], undefined);
    expect(card.heroName).toBeUndefined();
    expect(card.stats.map((s) => s.label)).not.toContain("Uppercut Damage");
  });

  it("orders stats by the tooltip and labels spirit scaling", () => {
    const { stats } = ability("Powder Keg");
    expect(stats.map((s) => s.label)).toEqual(["Impact Damage", "Damage Per Second", "Burn Duration", "Arm Time"]);
    expect(stats[0]).toMatchObject({ value: "40", scaling: "✕0.53 spirit", tone: "ability" });
    expect(stats[2].scaling).toBeUndefined();
  });

  it("prices upgrade tiers 1 / 2 / 5", () => {
    expect(ability("Siphon Life").upgrades.map((u) => u.cost)).toEqual([1, 2, 5]);
    expect(ability("Siphon Life").upgrades[0].lines).toEqual(["-20 Cooldown"]);
  });

  it("prefers the written tier description over generated lines", () => {
    expect(ability("Exploding Uppercut").upgrades[1].lines).toEqual([
      "On Hero Hit: Gain fast spin-up time, 2x weapon range and +30% weapon damage for 9s",
    ]);
  });

  it("generates scaling upgrade lines when a tier has no written description", () => {
    const keg = abilities["Powder Keg"];
    const card = describeAbility({ ...keg, description: { ...keg.description, t3_desc: undefined } }, heroFor(keg));
    expect(card.upgrades[2].lines).toContain("Increased Impact Damage Spirit Scaling by ×0.25");
  });

  it("keeps words apart where the game inlines an icon", () => {
    expect(ability("Flying Slash").description).toBe(
      "Throw a grappling hook to reel yourself towards an enemy, dealing melee damage and slowing the target when you arrive.",
    );
    const bola = { ...abilities["Dash"], description: { desc: 'the bola <Panel class="AbilityPropertyIcon prop_move_speed"> <span class="highlight">Slows</span> and' } };
    expect(describeAbility(bola, undefined).description).toBe("the bola Slows and");
  });

  it("keeps the game's line and paragraph breaks", () => {
    expect(ability("Powder Keg").description).toBe(
      "Throw a barrel that explodes after a delay, dealing spirit damage, setting enemies on fire and applying knockup.\n\n" +
        "The barrel can be detonated early by being shot, melee'd, or detonated by another barrel.\n\n" +
        "The burn stacks, so overlapping barrels burn for their combined damage.\n" +
        "Can be Alt-Cast to place the barrel in front of Holliday.",
    );
  });

  it("splits a written tier description into one upgrade line per bonus", () => {
    expect(ability("Powder Keg").upgrades[2].lines).toEqual([
      "+40 Impact Damage",
      "+13.3333 Burn Damage per Second",
      "-5s Charge Time",
      "Improved Spirit Scaling",
    ]);
    expect(ability("Flying Slash").upgrades[2].lines).toEqual(["Alt-Cast to Grapple allies", "+8m Cast Range", "Gains 1 extra charge"]);
  });

  it("handles a heroless, roster-wide ability with no tooltip details or upgrades", () => {
    const card = describeAbility(abilities["Dash"], undefined);
    expect(card).toMatchObject({ name: "Dash", upgrades: [] });
    expect(card.heroName).toBeUndefined();
    expect(card.heroIconUrl).toBeUndefined();
    expect(card.imageUrl).toBeUndefined();
    expect(card.stats).toEqual([{ label: "Duration", value: "0.6s", tone: "ability" }]);
  });
});
