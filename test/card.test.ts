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
      ],
    });
    expect(card.imageUrl).toMatch(/capacitor\.webp$/);
  });

  it("lists every effect in tooltip order, as plain text", () => {
    const card = describeItem(items["Capacitor"]);
    expect(card.effects.map((e) => e.kind)).toEqual(["passive", "active"]);
    expect(card.effects[0].blocks[0].text).toMatch(/^Your bullets have a chance to shock/);
    expect(card.effects[1].blocks[0].text).toMatch(/^Launch a projectile/);
    expect(card.effects.flatMap((e) => e.blocks.map((b) => b.text)).join("")).not.toMatch(/[<>]/);
  });

  it("keeps an item's second passive (Mystic Conduit)", () => {
    const [aura, heal] = describeItem(items["Mystic Conduit"]).effects;
    expect(aura.kind).toBe("passive");
    expect(aura.cooldown).toBeUndefined();
    expect(aura.blocks[0].highlights).toEqual([
      { label: "Ability Range", value: "+40%" },
      { label: "Ability Cooldown Reduction", value: "+40%" },
    ]);
    expect(heal).toMatchObject({ kind: "passive", cooldown: "25s" });
    expect(heal.blocks[0].text).toMatch(/^Dealing significant Damage/);
    expect(heal.blocks[0].highlights.map((s) => s.label)).toEqual(["Heal Amount", "Heal Radius"]);
  });

  it("keeps each paragraph of one effect with its own numbers (Shadow Weave)", () => {
    const [stealth] = describeItem(items["Shadow Weave"]).effects;
    expect(stealth.blocks).toHaveLength(2);
    expect(stealth.blocks[0].statuses).toEqual(["Invisible"]);
    expect(stealth.blocks[1].highlights.map((s) => s.label)).toEqual(["Ambush Weapon Damage", "Ambush Spirit Power"]);
  });

  it("moves an effect's cooldown into its header and shows spirit scaling", () => {
    const [active] = describeItem(items["Silence Wave"]).effects;
    expect(active.cooldown).toBe("42s");
    expect(active.blocks[0].stats.map((s) => s.label)).not.toContain("Cooldown");
    expect(active.blocks[0].statuses).toEqual(["Silenced"]);
    expect(active.blocks[0].highlights[0]).toEqual({ label: "Damage", value: "75", scaling: "✕0.70 spirit" });
  });

  it("treats an untyped tooltip section as a passive (Berserker)", () => {
    expect(describeItem(items["Berserker"]).effects.map((e) => e.kind)).toEqual(["passive"]);
  });

  it("signs innate bonuses and names when a conditional bonus applies", () => {
    expect(describeItem(items["Shadow Weave"]).innate[0]).toEqual({ label: "Out of Combat Regen", value: "+5" });
    const [closeRange] = describeItem(items["Close Quarters"]).effects[0].blocks[0].highlights;
    expect(closeRange).toEqual({ label: "Weapon Damage within Range", value: "+20%" });
  });

  it("maps each slot to its accent", () => {
    expect(describeItem(items["Silence Wave"]).accent).toBe("spirit");
    expect(describeItem(items["Melee Lifesteal"]).accent).toBe("vitality");
    expect(describeItem({ ...items["Capacitor"], item_slot_type: undefined }).accent).toBe("neutral");
  });

  it("keeps only labelled, visible stats with formatted values", () => {
    const [passive] = describeItem(items["Capacitor"]).effects;
    const all = [...passive.blocks[0].highlights, ...passive.blocks[0].stats];
    expect(all).toContainEqual({ label: "Proc Chance", value: "20%" });
    // The API sends "10m" with postfix "m"; the unit appears once.
    expect(all).toContainEqual({ label: "Jump Radius", value: "10m" });
    expect(all.every((s) => s.value !== "0" && s.value !== "-1")).toBe(true);
  });

  const innateOnly = (properties: NonNullable<(typeof items)[string]["properties"]>) =>
    describeItem({
      ...items["Melee Lifesteal"],
      properties,
      tooltip_sections: [{ section_type: "innate", section_attributes: [{ properties: Object.keys(properties) }] }],
    }).innate;

  it("hides the -1 sentinel and each property's own disabled value", () => {
    expect(
      innateOnly({
        Unset: { value: -1, label: "Unset" },
        Disabled: { value: 3, label: "Disabled", disable_value: 3 },
        Enabled: { value: 4, label: "Enabled", disable_value: 3 },
      }),
    ).toEqual([{ label: "Enabled", value: "4" }]);
  });

  it("signs innate bonuses with a minus prefix", () => {
    expect(innateOnly({ Slow: { value: 15, label: "Move Speed", postfix: "%", prefix: "-" } })).toEqual([
      { label: "Move Speed", value: "-15%" },
    ]);
  });

  it("pulls an active's cooldown into its header (Colossus)", () => {
    const card = describeItem(items["Colossus"]);
    expect(card.innate.length).toBeGreaterThan(0);
    expect(card.innate.every((s) => /^[+-]/.test(s.value))).toBe(true);
    const [active] = card.effects;
    expect(active.kind).toBe("active");
    expect(active.cooldown).toBeDefined();
    expect(active.blocks.flatMap((b) => [...b.highlights, ...b.stats]).map((s) => s.label)).not.toContain("Cooldown");
  });

  it("decodes HTML entities in labels", () => {
    const card = describeItem({
      ...items["Melee Lifesteal"],
      properties: { Lifesteal: { value: 10, label: "Bullet &amp; Spirit Lifesteal", postfix: "%" } },
      tooltip_sections: [{ section_type: "innate", section_attributes: [{ properties: ["Lifesteal"] }] }],
    });
    expect(card.innate).toEqual([{ label: "Bullet & Spirit Lifesteal", value: "10%" }]);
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

  it("shows boon scaling as a per-boon bonus", () => {
    const boon = {
      ...abilities["Dash"],
      properties: {
        Bonus: { value: 10, label: "Bonus Damage", scale_function: { stat_scale: 2, specific_stat_scale_type: "ELevelUpBoons" } },
      },
    };
    expect(describeAbility(boon, undefined).stats).toEqual([
      { label: "Bonus Damage", value: "10", scaling: "+2 per boon", tone: "ability" },
    ]);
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
