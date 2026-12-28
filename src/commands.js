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

const typeOption = (o) =>
  o.setName('type').setDescription('PvP (par défaut) ou Farm')
    .addChoices({ name: 'PvP', value: 'pvp' }, { name: 'Farm', value: 'farm' });

module.exports = [
  command('panel', 'Publier le panel YY HUB dans ce salon')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(typeOption),
  command('deliver-key', 'Envoyer le script et sa clé à un membre (staff)')
    .addUserOption((o) => o.setName('membre').setDescription('Destinataire').setRequired(true))
    .addStringOption(typeOption),
  command('genkey', 'Créer des clés à vendre (staff)')
    .addIntegerOption((o) =>
      o.setName('nombre').setDescription('Combien (1 à 20)').setMinValue(1).setMaxValue(20))
    .addStringOption(typeOption),
  command('revoke', 'Révoquer la clé d’un membre (staff)')
    .addUserOption((o) => o.setName('membre').setDescription('Membre').setRequired(true)),
  command('setscript', 'Ajouter ou remplacer le script')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addAttachmentOption((o) =>
      o.setName('fichier').setDescription('Fichier .lua').setRequired(true))
    .addStringOption(typeOption),
  command('close', 'Fermer ce ticket'),
].map((c) => c.toJSON());
