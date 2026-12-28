const { Client, Events, GatewayIntentBits, MessageFlags } = require('discord.js');
const commands = require('./commands');
const { handleInteraction } = require('./tickets');
const { startWeb } = require('./web');

startWeb();

const { DISCORD_TOKEN, GUILD_ID, STAFF_ROLE_ID } = process.env;

async function registerCommands(guild) {
  if (GUILD_ID && guild.id !== GUILD_ID) return;
  try {
    await guild.commands.set(commands);
    console.log(`Commandes enregistrées sur « ${guild.name} »`);
  } catch (error) {
    console.error(`Enregistrement des commandes impossible sur « ${guild.name} » : ${error.message}`);
  }
}

if (!DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN manquant : le bot Discord n’est pas démarré.');
} else {
  if (!STAFF_ROLE_ID)
    console.warn('STAFF_ROLE_ID manquant : seuls les administrateurs gèrent les tickets.');

  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, async () => {
    console.log(`Bot connecté : ${client.user.tag}`);
    if (GUILD_ID && !client.guilds.cache.has(GUILD_ID))
      console.error('Le bot n’est pas présent sur le serveur GUILD_ID : invite-le.');
    await Promise.all(client.guilds.cache.map(registerCommands));
  });
  client.on(Events.GuildCreate, registerCommands);
  client.on(Events.Error, (error) => console.error('Erreur Discord :', error.message));

  client.on(Events.InteractionCreate, async (interaction) => {
    if (GUILD_ID && interaction.guildId !== GUILD_ID) return;
    try {
      await handleInteraction(interaction);
    } catch (error) {
      // Seuls le code et le message : les options (dont les clés) restent hors des logs.
      console.error(`Erreur d'interaction (${error.code ?? '?'}) : ${error.message}`);
      const reply = {
        content: '❌ Une erreur est survenue. Vérifie les permissions du bot.',
        flags: MessageFlags.Ephemeral,
      };
      const send = interaction.deferred || interaction.replied ? 'followUp' : 'reply';
      await interaction[send]?.(reply).catch(() => {});
    }
  });

  client.login(DISCORD_TOKEN).catch((error) => {
    console.error(`Connexion Discord impossible : ${error.message}`);
    process.exit(1);
  });
  process.on('SIGTERM', () => client.destroy().finally(() => process.exit(0)));
}
