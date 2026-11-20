import {
  ApplicationIntegrationType,
  AttachmentBuilder,
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  InteractionContextType,
  SlashCommandBuilder,
} from "discord.js";
import { searchAbilities, searchHeroes, getAbilitiesByHero, getAbilityByName, getHeroById } from "../lib/itemCache.js";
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
  const query = interaction.options.getFocused();

  const heroMatch = query.length >= 2 ? searchHeroes(query, 1)[0] : null;
  const isHeroQuery = heroMatch?.name.toLowerCase().startsWith(query.toLowerCase()) ?? false;

  if (isHeroQuery) {
    const heroAbilities = getAbilitiesByHero(heroMatch!.id);
    await interaction.respond(
      heroAbilities.slice(0, 25).map((a) => ({ name: `${heroMatch!.name} • ${a.name}`, value: a.name }))
    );
    return;
  }

  const results = searchAbilities(query, 25);
  await interaction.respond(results.map((a) => ({ name: a.name, value: a.name })));
}

export async function execute(interaction: ChatInputCommandInteraction): Promise<void> {
  const name = interaction.options.getString("name", true);
  const ability = getAbilityByName(name);

  if (!ability) {
    await interaction.reply({
      content: `No ability found matching **${name}**. Try using the autocomplete suggestions.`,
      ephemeral: true,
    });
    return;
  }

  const guild = interaction.guildId ? `guild:${interaction.guildId}` : "DM";
  console.log(`[ability] ${interaction.user.tag} (${interaction.user.id}) requested "${ability.name}" [${guild}]`);

  await interaction.deferReply();

  const heroId = ability.hero ?? ability.heroes?.[0];
  const card = describeAbility(ability, heroId != null ? getHeroById(heroId) : undefined);
  try {
    const attachment = new AttachmentBuilder(await renderCardPng(card), { name: "card.png" });
    await interaction.editReply({ files: [attachment] });
  } catch (err) {
    console.error("[card] Render failed, falling back to embed:", err);
    await interaction.editReply({ embeds: [cardEmbed(card)] });
  }
}
