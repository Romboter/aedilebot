import { readFileSync } from "node:fs";
import path from "node:path";
import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { defaultDataDir } from "../data/loader.js";
import type { SlashCommand } from "../gateway/command.js";

const THUMBNAIL_URL =
  "https://media.discordapp.net/attachments/884587111624368158/1077553561010982922/g839.png?width=570&height=498";
const EMBED_COLOR = 0x992d22;

// data/version.json ({"bot": "0.8.68", "game": "U68"}) is bumped with each game update; read per call so a data swap shows up.
function versionLine(): string {
  const v = JSON.parse(readFileSync(path.join(defaultDataDir(), "version.json"), "utf8")) as { bot: string; game: string };
  return `${v.bot} (Up to date with foxhole ${v.game})`;
}

export const help: SlashCommand = {
  data: new SlashCommandBuilder().setName("help").setDescription("Provides you with this message! How neat is that?") as SlashCommandBuilder,

  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setTitle("__**Help and Commands**__")
      .setDescription("Welcome to the help section. Here you will be provided with a description of how the bot works and its commands.\n")
      .setColor(EMBED_COLOR)
      .setTimestamp()
      .setThumbnail(THUMBNAIL_URL)
      .addFields(
        { name: "Version", value: versionLine(), inline: false },
        { name: "/help", value: "Provides you with this message! How neat is that?", inline: false },
        {
          name: "/statsheet [entity]",
          value: "Provides you with a statistics sheet of any entity in the calculator",
          inline: false,
        },
        {
          name: "/kill [target] [weapon]",
          value: "Fulfills the same purpose as the prompt below with the help of autocomplete.",
          inline: false,
        },
        {
          name: "/disable [target] [weapon]",
          value: "How many hits of a weapon it takes to disable a vehicle.",
          inline: false,
        },
        {
          name: "/dehusk [target] [weapon]",
          value: "How many hits of a weapon it takes to dehusk a husk.",
          inline: false,
        },
        {
          name: "/custom_kill [target] [weapon1] [num1] [weapon2]",
          value: "Hits to kill a target when weapon1 has already landed num1 hits and weapon2 finishes the job.",
          inline: false,
        },
        {
          name: "/how [query]",
          value: "Same as the prompt below without typing \"how\", e.g. ``/how many mammons to kill a ghouse``.",
          inline: false,
        },
        {
          name: "/bunker_kill",
          value:
            "Specify the bunker island you want to kill with detailed parameters. (If a modification is not an option, it means it has the same stat as a blank bunker such as engine room)",
          inline: false,
        },
        {
          name: "**Damage Calculator Prompt** (also via /how)",
          value:
            "``How much|many [weapon] to destroy|kill|disable [target]``\nHere are some examples to try:\n\nHow much 150mm to kill Patridia?\nHow many satchels to kill t3 bunker core husk?\nHow many 68mm to disable HTD?\nHow many satchels to kill Victa?\nHow much 40mm to destroy bt pad?",
          inline: false,
        },
      )
      .setFooter({ text: "Good luck on the front!", iconURL: THUMBNAIL_URL });

    await interaction.reply({ embeds: [embed] });
  },
};
