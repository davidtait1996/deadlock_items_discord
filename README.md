# Deadlock Item Lookup

A Discord bot that answers `/item` and `/ability` with a card for any [Deadlock](https://store.steampowered.com/app/1422450/Deadlock/) shop item or hero ability. It looks like the in-game tooltip, and the data comes live from [deadlock-api](https://deadlock-api.com).

<p>
  <img src="docs/images/item-card.png" alt="Item card for Mystic Conduit: tier, cost, and both of its passive effects with their numbers and cooldown" width="320">
  &nbsp;
  <img src="docs/images/ability-card.png" alt="Ability card for Holliday's Powder Keg: description, stats with spirit scaling, and upgrade tiers" width="320">
</p>

## Features

- **Fuzzy autocomplete** for every shop item and every ability of a hero you can actually pick. Unreleased and test heroes are filtered out.
- **Hero browsing:** in `/ability`, type the start of a hero's name (`abr`) to list that hero's whole kit.
- **Ability cards with real numbers:**
  - hero-scaled values are worked out from the hero's starting stats
  - spirit scaling is shown next to each stat ("✕0.53 spirit")
  - all three upgrade tiers are listed
- **Always answers:** cards are drawn as PNGs with headless Chromium. If drawing fails, the bot replies with a plain Discord embed instead.
- **Stays current:** the data refreshes every hour. If deadlock-api is unreachable, the bot keeps the last good copy.
- **Works anywhere:** install the bot in a server, or add it to your account to use the commands in DMs and group chats.

## Running it

You need **Node 24**, plus a Discord application with a bot user ([Developer Portal](https://discord.com/developers/applications)).

```bash
npm install
```

```bash
cp .env.example .env
```

Fill in `.env`:

| Variable | Needed for | Where to find it |
|---|---|---|
| `DISCORD_TOKEN` | running the bot, registering commands | Bot → Reset Token |
| `DISCORD_CLIENT_ID` | registering commands | General Information → Application ID |
| `DISCORD_GUILD_ID` | *optional:* register in one server instantly | Right-click the server → Copy Server ID (needs Developer Mode) |

Register the slash commands. Rerun this whenever a command's options change:

```bash
npm run deploy-commands
```

Start the bot. `dev` restarts automatically when you edit files:

```bash
npm run dev
```

For production, build and run the compiled output:

```bash
npm run build && npm start
```

> Only run one instance per token. When two copies are running, both receive every interaction, and the slower one fails with `Unknown interaction (10062)`.

## How it works

```mermaid
flowchart LR
  API[(deadlock-api)] -- hourly --> Live[catalog/live.ts]
  Live --> Catalog["Catalog<br/>search · lookup"]
  Discord((Discord)) -- autocomplete / command --> Cmd[commands/*]
  Cmd --> Catalog
  Cmd --> Card["Card<br/>describeItem · describeAbility"]
  Card --> PNG[PNG adapter<br/>Puppeteer]
  Card -. on failure .-> Embed[Embed adapter]
  PNG --> Discord
  Embed --> Discord
```

The code is built from two pure modules, plus thin layers that do the I/O:

- **Catalog** ([`src/catalog/catalog.ts`](src/catalog/catalog.ts)):
  - `buildCatalog(items, heroes)` decides what is searchable, how results are ranked, and what each Suggestion is labelled.
  - Every Suggestion carries a unique key, so two abilities with the same name can't be mixed up.
  - [`live.ts`](src/catalog/live.ts) holds the current Catalog and refreshes it every hour.
- **Card** ([`src/card/card.ts`](src/card/card.ts)):
  - `describeItem` / `describeAbility` turn raw API data into exactly what the bot will show, as plain text.
  - This covers cleaning the API's HTML-ish text, formatting numbers, resolving scaling, and splitting upgrade tiers into lines.
  - Two adapters draw a Card: [`pngAdapter.ts`](src/card/pngAdapter.ts) renders HTML to an image, and [`embedAdapter.ts`](src/card/embedAdapter.ts) builds a Discord embed.

Domain terms (Item, Ability, Released Hero, Roster-wide Ability, Card, …) are defined in [`GLOSSARY.md`](GLOSSARY.md).

## Tests

```bash
npm test
```

The tests use [Vitest](https://vitest.dev) and never touch the network or a browser:

- **Card tests** run against real deadlock-api records saved as fixtures.
- **Search-ranking tests:** the original search implementation was run over a full API snapshot and its results were recorded. The Catalog is checked against those results, so refactors can't quietly change what users see in autocomplete.
- **Refresh test:** uses fake timers to check that a failed hourly refresh keeps the previous Catalog.

GitHub Actions runs the typecheck and the tests on every push to `main` and on every pull request.

## Credits

All game data and images come from [deadlock-api](https://deadlock-api.com). Deadlock is a trademark of Valve Corporation; this project is not affiliated with Valve.
