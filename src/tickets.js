const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits: P,
} = require('discord.js');
const { NAMES, keyButton, redeemSubmit, setScriptCommand, scriptMessage, notReady } = require('./keys');
const store = require('./store');

const COLOR = 0x9333ea;
const CATEGORY_NAME = 'Tickets YY HUB';
const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral });

// Le propriétaire du ticket est mémorisé dans le sujet du salon : aucun stockage
// externe, les tickets survivent aux redémarrages.
const ownerId = (channel) => channel?.topic?.match(/^ticket:(\d+)$/)?.[1] ?? null;
const isClosed = (channel, userId) =>
  channel.permissionOverwrites.cache.get(userId)?.deny.has(P.ViewChannel) ?? false;

function isStaff(member) {
  if (member.permissions.has(P.Administrator) || member.permissions.has(P.ManageGuild)) return true;
  const role = process.env.STAFF_ROLE_ID;
  return Boolean(role) && member.roles.cache.has(role);
}

const button = (id, label, emoji, style) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style);
const row = (...buttons) => new ActionRowBuilder().addComponents(...buttons);

const ticketButtons = (claimed = false) =>
  row(
    button('ticket:claim', 'Prendre en charge', '🙋', ButtonStyle.Primary).setDisabled(claimed),
    button('ticket:close', 'Fermer', '🔒', ButtonStyle.Secondary),
  );

function panelMessage(product = 'pvp') {
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`💜 YY HUB — Panel ${NAMES[product]}`)
    .setDescription(
      '🔑 **Activer ma clé** : lie ta clé à ton compte\n' +
        '📜 **Obtenir le script** : ton script avec ta clé\n' +
        '👤 **Obtenir le rôle** : rôle client\n' +
        '⚙️ **Reset HWID** : changer d’appareil (1 fois par 24 h)\n' +
        '📊 **Mes stats** : état de ta clé\n' +
        '🎫 **Ouvrir un ticket** : achat et support',
    )
    .setFooter({ text: 'YY HUB • Scripts Premium' });
  return {
    embeds: [embed],
    components: [
      row(
        button('key:enter', 'Activer ma clé', '🔑', ButtonStyle.Success),
        button(`key:script:${product}`, 'Obtenir le script', '📜', ButtonStyle.Primary),
        button('key:role', 'Obtenir le rôle', '👤', ButtonStyle.Primary),
      ),
      row(
        button(`key:reset:${product}`, 'Reset HWID', '⚙️', ButtonStyle.Secondary),
        button(`key:stats:${product}`, 'Mes stats', '📊', ButtonStyle.Secondary),
        button('ticket:open', 'Ouvrir un ticket', '🎫', ButtonStyle.Secondary),
      ),
    ],
  };
}

async function ticketCategory(guild) {
  const configured = process.env.TICKET_CATEGORY_ID;
  const channels = await guild.channels.fetch();
  const existing =
    (configured && channels.get(configured)) ||
    channels.find((c) => c?.type === ChannelType.GuildCategory && c.name === CATEGORY_NAME);
  if (existing) return existing;
  return guild.channels.create({
    name: CATEGORY_NAME,
    type: ChannelType.GuildCategory,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      // Sans cela le bot ne verrait pas sa propre catégorie.
      { id: guild.members.me.id, allow: [P.ViewChannel, P.ManageChannels] },
    ],
  });
}

const opening = new Set();

async function openTicket(interaction) {
  const { guild, user } = interaction;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const key = `${guild.id}:${user.id}`;
  if (opening.has(key)) return interaction.editReply('Ton ticket est en cours de création.');
  opening.add(key);
  try {
    const channels = await guild.channels.fetch();
    const current = channels.find((c) => ownerId(c) === user.id && !isClosed(c, user.id));
    if (current) return interaction.editReply(`Tu as déjà un ticket ouvert : ${current}`);

    const access = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];
    const overwrites = [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      { id: user.id, allow: access },
      { id: guild.members.me.id, allow: [...access, P.ManageChannels] },
    ];
    const staffRole = process.env.STAFF_ROLE_ID && guild.roles.cache.get(process.env.STAFF_ROLE_ID);
    if (staffRole) overwrites.push({ id: staffRole.id, allow: access });

    const channel = await guild.channels.create({
      name: `ticket-${user.username}`.slice(0, 100),
      type: ChannelType.GuildText,
      parent: (await ticketCategory(guild)).id,
      topic: `ticket:${user.id}`,
      permissionOverwrites: overwrites,
    });
    await channel.send({
      content: `${user}${staffRole ? ` ${staffRole}` : ''}`,
      allowedMentions: { users: [user.id], roles: staffRole ? [staffRole.id] : [] },
      embeds: [
        new EmbedBuilder()
          .setColor(COLOR)
          .setTitle('🎫 Ticket YY HUB')
          .setDescription('Explique ta demande, un membre du staff va te répondre.'),
      ],
      components: [ticketButtons()],
    });
    await interaction.editReply(`Ton ticket est prêt : ${channel}`);
  } finally {
    opening.delete(key);
  }
}

async function closeTicket(interaction) {
  const { channel, member, user } = interaction;
  const owner = ownerId(channel);
  if (!owner) return interaction.reply(ephemeral('Ce salon n’est pas un ticket.'));
  if (user.id !== owner && !isStaff(member))
    return interaction.reply(ephemeral('Seuls l’auteur du ticket et le staff peuvent le fermer.'));
  if (isClosed(channel, owner)) return interaction.reply(ephemeral('Ce ticket est déjà fermé.'));

  await interaction.deferReply();
  await channel.permissionOverwrites.edit(owner, { ViewChannel: false, SendMessages: false });
  await interaction.editReply({
    content: `🔒 Ticket fermé par ${user}.`,
    components: [
      row(
        button('ticket:reopen', 'Rouvrir', '🔓', ButtonStyle.Success),
        button('ticket:delete', 'Supprimer', '🗑️', ButtonStyle.Danger),
      ),
    ],
  });
}

// Actions réservées aux modérateurs.
async function manageTicket(interaction, action) {
  const { channel, member, user } = interaction;
  const owner = ownerId(channel);
  if (!owner) return interaction.reply(ephemeral('Ce salon n’est pas un ticket.'));
  if (!isStaff(member)) return interaction.reply(ephemeral('Action réservée au staff.'));

  if (action === 'claim') {
    await interaction.update({ components: [ticketButtons(true)] });
    return interaction.followUp(`🙋 ${user} prend ce ticket en charge.`);
  }
  if (action === 'reopen') {
    await interaction.deferUpdate();
    await channel.permissionOverwrites.edit(owner, { ViewChannel: true, SendMessages: true });
    await interaction.editReply({ components: [] });
    return channel.send({ content: `🔓 Ticket rouvert par ${user}.`, components: [ticketButtons()] });
  }
  if (action === 'delete') {
    await interaction.reply('🗑️ Suppression du ticket…');
    return channel.delete(`Ticket supprimé par ${user.tag}`);
  }
}

// La clé n'est jamais écrite dans les logs.
async function deliverKey(interaction) {
  if (!isStaff(interaction.member))
    return interaction.reply(ephemeral('Commande réservée au staff.'));

  const target = interaction.options.getUser('membre', true);
  if (target.bot) return interaction.reply(ephemeral('Impossible d’envoyer une clé à un bot.'));
  const product = interaction.options.getString?.('type') ?? 'pvp';
  const problem = notReady(product);
  if (problem) return interaction.reply(ephemeral(problem));
  const message = scriptMessage(store.ensureKey(target.id, product), product);

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    await target.send(message);
    return interaction.editReply(`✅ Script et clé envoyés en message privé à ${target}.`);
  } catch (error) {
    if (error.code !== 50007) throw error; // 50007 : messages privés fermés
  }
  const { channel } = interaction;
  if (ownerId(channel) === target.id && !isClosed(channel, target.id)) {
    // La mention part à part pour ne pas être copiée avec le script.
    await channel.send(`${target} voici ton script (appui long → Copier le texte) :`);
    await channel.send(message);
    return interaction.editReply('✅ Messages privés fermés : script et clé envoyés dans ce ticket.');
  }
  return interaction.editReply(
    `❌ ${target} a ses messages privés fermés. Relance la commande dans son ticket.`,
  );
}

async function genKey(interaction) {
  if (!isStaff(interaction.member))
    return interaction.reply(ephemeral('Commande réservée au staff.'));
  if (!store.persistent()) return interaction.reply(ephemeral(notReady()));
  const count = interaction.options.getInteger('nombre') ?? 1;
  const product = interaction.options.getString?.('type') ?? 'pvp';
  const keys = Array.from({ length: count }, () => store.createKey(null, product));
  return interaction.reply(ephemeral(`🔑 Clés ${NAMES[product]} à vendre :\n\`\`\`\n${keys.join('\n')}\n\`\`\``));
}

async function revokeKey(interaction) {
  if (!isStaff(interaction.member))
    return interaction.reply(ephemeral('Commande réservée au staff.'));
  if (!store.persistent()) return interaction.reply(ephemeral(notReady()));
  const target = interaction.options.getUser('membre', true);
  const count = store.revoke(target.id);
  return interaction.reply(ephemeral(`🚫 ${count} clé(s) révoquée(s) pour ${target}.`));
}

async function handleInteraction(interaction) {
  if (!interaction.inCachedGuild()) return;

  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === 'setscript') return setScriptCommand(interaction);
    if (interaction.commandName === 'genkey') return genKey(interaction);
    if (interaction.commandName === 'revoke') return revokeKey(interaction);
    if (interaction.commandName === 'close') return closeTicket(interaction);
    if (interaction.commandName === 'deliver-key') return deliverKey(interaction);
    if (interaction.commandName === 'panel') {
      if (!interaction.member.permissions.has(P.ManageGuild))
        return interaction.reply(ephemeral('Il faut la permission « Gérer le serveur ».'));
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const product = interaction.options.getString?.('type') ?? 'pvp';
      await interaction.channel.send(panelMessage(product));
      return interaction.editReply(`✅ Panel ${NAMES[product]} publié.`);
    }
  }

  if (interaction.isModalSubmit?.() && interaction.customId === 'key:redeem')
    return redeemSubmit(interaction);

  if (interaction.isButton()) {
    const [scope, action, product] = interaction.customId.split(':');
    if (scope === 'key') return keyButton(interaction, action, product);
    if (scope !== 'ticket') return;
    if (action === 'open') return openTicket(interaction);
    if (action === 'close') return closeTicket(interaction);
    return manageTicket(interaction, action);
  }
}

module.exports = { handleInteraction, panelMessage, isStaff, ownerId };
