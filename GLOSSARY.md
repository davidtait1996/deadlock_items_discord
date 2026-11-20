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

**Scaling**:
How much a stat grows with another stat (spirit power, light melee, ...), shown as a multiplier such as "✕0.60 spirit".
_Avoid_: ratio, coefficient

**Upgrade Tier**:
One of an Ability's three improvements, costing 1, 2 and 5 ability points.
_Avoid_: level, rank

## Presentation

**Card**:
The finished, display-ready description of one Item or Ability: exactly what the bot shows, in plain text, independent of how it is drawn.
_Avoid_: embed, tooltip, view model

**Item Card**:
A Card for an Item: name, tier, slot, cost, passive/active text and stats.

**Ability Card**:
A Card for an Ability: name, owning Hero, description, stats with Scaling, and Upgrade Tiers.

**Accent**:
The colour family a Card is drawn in, named by meaning (weapon, vitality, spirit, ability, neutral) rather than by colour value.
_Avoid_: theme, colour
