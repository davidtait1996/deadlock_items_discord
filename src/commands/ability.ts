import {
  ApplicationIntegrationType,
  AttachmentBuilder,
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  InteractionContextType,
  SlashCommandBuilder,
} from "discord.js";
import { catalog } from "../catalog/live.js";
import { describeAbility } from "../card/card.js";
import { renderCardPng } from "../card/pngAdapter.js";
import { cardEmbed } from "../card/embedAdapter.js";

export const data = new SlashCommandBuilder()
  .setName("ability")
  .setDescription("Look up a Deadlock hero ability")
  .setIntegrationTypes([ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall])
  .setContexts([InteractionContextType.Guild, InteractionContextType.BotDM, InteractionContextType.PrivateChannel])
  .addStringOption((option) =>
    option
      .setName("name")
      .setDescription("Ability name, or type a hero name to browse their abilities")
      .setRequired(true)
      .setAutocomplete(true)
  );

export async function autocomplete(interaction: AutocompleteInteraction): Promise<void> {
  const suggestions = catalog().suggestAbilities(interaction.options.getFocused());
  await interaction.respond(suggestions.map((s) => ({ name: s.label, value: s.key })));
}

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  // A picked suggestion sends its key; a typed value is matched by exact name.
  const input = interaction.options.getString("name", true);
  const current = catalog();
  const ability = current.findAbility(input);

  if (!ability) {
    await interaction.reply({
      content: `No ability found matching **${input}**. Try using the autocomplete suggestions.`,
      ephemeral: true,
    });
    return;
  }

  const guild = interaction.guildId ? `guild:${interaction.guildId}` : "DM";
  console.log(`[ability] ${interaction.user.tag} (${interaction.user.id}) requested "${ability.name}" [${guild}]`);

  await interaction.deferReply();

  const card = describeAbility(ability, current.heroOf(ability));
  try {
    const attachment = new AttachmentBuilder(await renderCardPng(card), { name: "card.png" });
    await interaction.editReply({ files: [attachment] });
  } catch (err) {
    console.error("[card] Render failed, falling back to embed:", err);
    await interaction.editReply({ embeds: [cardEmbed(card)] });
  }
}
