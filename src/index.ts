import "dotenv/config";
import {
  Client,
  GatewayIntentBits,
  Interaction,
  Events,
} from "discord.js";
import { startCatalogRefresh } from "./catalog/live.js";
import { closeBrowser } from "./card/pngAdapter.js";
import * as itemCommand from "./commands/item.js";
import * as abilityCommand from "./commands/ability.js";

const token = process.env.DISCORD_TOKEN;
if (!token) throw new Error("Missing DISCORD_TOKEN in environment");

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  console.log(`[bot] Logged in as ${c.user.tag}`);
  await startCatalogRefresh();
});

client.on(Events.InteractionCreate, async (interaction: Interaction) => {
  if (interaction.isAutocomplete()) {
    if (interaction.commandName === "item") {
      await itemCommand.autocomplete(interaction).catch(console.error);
    } else if (interaction.commandName === "ability") {
      await abilityCommand.autocomplete(interaction).catch(console.error);
    }
    return;
  }

  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === "item") {
      await itemCommand.execute(interaction).catch(console.error);
    } else if (interaction.commandName === "ability") {
      await abilityCommand.execute(interaction).catch(console.error);
    }
  }
});

process.once("SIGINT", async () => {
  await closeBrowser();
  client.destroy();
  process.exit(0);
});

client.login(token);
