import "dotenv/config";
import { REST, Routes } from "discord.js";
import * as itemCommand from "./commands/item.js";
import * as abilityCommand from "./commands/ability.js";

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
const guildId = process.env.DISCORD_GUILD_ID;

if (!token) throw new Error("Missing DISCORD_TOKEN in environment");
if (!clientId) throw new Error("Missing DISCORD_CLIENT_ID in environment");

const commands = [itemCommand.data.toJSON(), abilityCommand.data.toJSON()];

const rest = new REST().setToken(token);

(async () => {
  const route = guildId
    ? Routes.applicationGuildCommands(clientId, guildId)
    : Routes.applicationCommands(clientId);

  const scope = guildId ? `guild ${guildId}` : "global";
  console.log(`Registering ${commands.length} slash command(s) (${scope})...`);
  await rest.put(route, { body: commands });
  console.log("Done.");
})();
