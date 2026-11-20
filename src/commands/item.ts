import {
  ApplicationIntegrationType,
  AttachmentBuilder,
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  InteractionContextType,
  SlashCommandBuilder,
} from "discord.js";
import { catalog } from "../catalog/live.js";
import { describeItem } from "../card/card.js";
import { renderCardPng } from "../card/pngAdapter.js";
import { cardEmbed } from "../card/embedAdapter.js";

export const data = new SlashCommandBuilder()
  .setName("item")
  .setDescription("Look up a Deadlock item")
  .setIntegrationTypes([ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall])
  .setContexts([InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel])
  .addStringOption((option) =>
    option
      .setName("name")
      .setDescription("Item name to search for")
      .setRequired(true)
      .setAutocomplete(true)
  );

export async function autocomplete(interaction: AutocompleteInteraction): Promise<void> {
  const suggestions = catalog().suggestItems(interaction.options.getFocused());
  await interaction.respond(suggestions.map((s) => ({ name: s.label, value: s.key })));
}

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  // A picked suggestion sends its key; a typed value is matched by exact name.
  const input = interaction.options.getString("name", true);
  const item = catalog().findItem(input);

  if (!item) {
    await interaction.reply({
      content: `No item found matching **${input}**. Try using the autocomplete suggestions.`,
      ephemeral: true,
    });
    return;
  }

  const guild = interaction.guildId ? `guild:${interaction.guildId}` : "DM";
  console.log(`[item] ${interaction.user.tag} (${interaction.user.id}) requested "${item.name}" [${guild}]`);

  await interaction.deferReply();

  const card = describeItem(item);
  try {
    const attachment = new AttachmentBuilder(await renderCardPng(card), { name: "card.png" });
    await interaction.editReply({ files: [attachment] });
  } catch (err) {
    console.error("[card] Render failed, falling back to embed:", err);
    await interaction.editReply({ embeds: [cardEmbed(card)] });
  }
}
