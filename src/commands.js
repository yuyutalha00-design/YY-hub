const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
} = require('discord.js');

const command = (name, description) =>
  new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setContexts(InteractionContextType.Guild);

module.exports = [
  command('panel', 'Publier le panel YY HUB dans ce salon')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  command('deliver-key', 'Envoyer une clé à un membre (staff)')
    .addUserOption((o) => o.setName('membre').setDescription('Destinataire').setRequired(true))
    .addStringOption((o) =>
      o.setName('cle').setDescription('La clé à envoyer').setRequired(true).setMaxLength(1000)),
  command('close', 'Fermer ce ticket'),
].map((c) => c.toJSON());
