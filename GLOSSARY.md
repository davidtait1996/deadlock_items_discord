# Deadlock Item Lookup

A Discord bot that answers `/item` and `/ability` with a picture of the requested Deadlock Item or Ability, built from deadlock-api data.

## Game data

**Item**:
Something a player buys in the shop with souls; belongs to one slot (weapon, vitality or spirit) and one tier.
_Avoid_: shop item, upgrade (the API's `type: "upgrade"`)

**Ability**:
A power owned by a Hero, unlocked and improved with ability points rather than souls.
_Avoid_: skill, spell, signature

**Hero**:
A playable character; owns Abilities and has starting stats that some Ability values scale from.
_Avoid_: character, champion

**Innate Bonus**:
A stat an Item grants just by being owned, such as +8% Bullet Resist.
_Avoid_: base stat, passive stat

**Effect**:
Something an Item does beyond its Innate Bonuses: a passive that triggers on its own, or an active the player casts. An Item can have several, each with its own text, numbers and cooldown.
_Avoid_: section, ability (an Ability belongs to a Hero)

**Effect Paragraph**:
One paragraph of an Effect's text, together with the numbers the game shows under it. An Effect has one or more, in tooltip order.
_Avoid_: block, attribute (the API's `section_attributes`)

**Highlight**:
A headline number of an Effect Paragraph, such as Damage 75; the game shows these above the paragraph's other stats.
_Avoid_: important property (the API's `important_properties`)

**Status**:
A condition an Effect puts on its target or the owner, such as Silenced or Invisible. It has a name but no number.
_Avoid_: status effect, debuff (an Effect is the Item's own passive or active)

**Released Hero**:
A Hero players can actually pick. deadlock-api also lists unreleased and test heroes; the bot ignores them and the Abilities only they own.
_Avoid_: active hero, live hero

**Roster-wide Ability**:
An Ability every Released Hero has (Mantle, Dash, Jump, Slide, Parry, Knocked off Zipline). It belongs to no single Hero.
_Avoid_: generic ability, shared ability

**Scaling**:
How much a stat grows with another stat (spirit power, light melee, ...), shown as a multiplier such as "✕0.60 spirit".
_Avoid_: ratio, coefficient

**Upgrade Tier**:
One of an Ability's three improvements, costing 1, 2 and 5 ability points.
_Avoid_: level, rank

## Lookup

**Catalog**:
The searchable set of Items, Abilities and Released Heroes the bot currently knows, refreshed from deadlock-api. Each Hero's basic melee attack is left out: it has nothing worth showing.
_Avoid_: cache, index, database

**Suggestion**:
One autocomplete choice: the label a user sees and the key that identifies exactly one Item or Ability.
_Avoid_: option, result

**Hero Browsing**:
Typing the start of a Released Hero's name in `/ability` to list that Hero's Abilities instead of searching by Ability name.

## Presentation

**Card**:
The finished, display-ready description of one Item or Ability: exactly what the bot shows, in plain text, independent of how it is drawn.
_Avoid_: embed, tooltip, view model

**Item Card**:
A Card for an Item: name, tier, slot, cost, Innate Bonuses and every Effect.

**Ability Card**:
A Card for an Ability: name, owning Hero, description, stats with Scaling, and Upgrade Tiers.

**Accent**:
The colour family a Card is drawn in, named by meaning (weapon, vitality, spirit, ability, neutral) rather than by colour value.
_Avoid_: theme, colour
