const {
  ActionRowBuilder,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits: P,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const { publicUrl, snippet } = require('./loader');
const store = require('./store');

const COLOR = 0x9333ea;
const BUYER_ROLE = 'Client YY HUB';
const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral });
const NAMES = { pvp: 'PvP', farm: 'Farm' };
const NO_KEY = 'Tu n’as pas encore de clé pour ce script. Clique sur « Activer ma clé » ou ouvre un ticket.';

// Ce qui empêche de livrer un script utilisable, ou null.
function notReady(product = 'pvp') {
  if (!store.persistent()) return 'Le stockage des clés n’est pas encore configuré.';
  if (!publicUrl()) return 'L’adresse publique du serveur n’est pas encore configurée.';
  if (!store.hasScript(product))
    return `Aucun script ${NAMES[product]} n’a encore été ajouté (/setscript).`;
  return null;
}

// Le message ne contient que le script : sur mobile, « Copier le texte » (appui long)
// copie exactement ce qu'il faut. Un bloc de code dans un embed ne se copie pas.
const scriptMessage = (key, product = 'pvp', flags = 0) => ({
  content: snippet(key, product),
  flags: flags | MessageFlags.SuppressEmbeds,
});

function redeemModal() {
  const input = new TextInputBuilder()
    .setCustomId('key')
    .setLabel('Ta clé')
    .setPlaceholder('YY-…')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(64);
  return new ModalBuilder()
    .setCustomId('key:redeem')
    .setTitle('Activer ma clé YY HUB')
    .addComponents(new ActionRowBuilder().addComponents(input));
}

async function giveRole(interaction) {
  const { guild, member, user } = interaction;
  if (!Object.keys(NAMES).some((p) => store.userKey(user.id, p)))
    return interaction.reply(ephemeral(NO_KEY));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const roles = await guild.roles.fetch();
  const role =
    roles.find((r) => r.name === BUYER_ROLE) ??
    (await guild.roles.create({ name: BUYER_ROLE, color: COLOR, permissions: [] }));
  await member.roles.add(role);
  return interaction.editReply(`✅ Rôle ${role} ajouté.`);
}

async function keyButton(interaction, action, product = 'pvp') {
  const { user } = interaction;
  if (action === 'enter') return interaction.showModal(redeemModal());
  if (action === 'role') return giveRole(interaction);
  if (action === 'script') {
    const key = store.userKey(user.id, product);
    if (!key) return interaction.reply(ephemeral(NO_KEY));
    const problem = notReady(product);
    if (problem) return interaction.reply(ephemeral(problem));
    return interaction.reply(scriptMessage(key, product, MessageFlags.Ephemeral));
  }
  if (action === 'reset') {
    if (!store.userKey(user.id, product)) return interaction.reply(ephemeral(NO_KEY));
    const { status, until } = store.resetHwid(user.id, product);
    if (status === 'wait')
      return interaction.reply(ephemeral(`Prochain reset possible <t:${Math.ceil(until / 1000)}:R>.`));
    return interaction.reply(ephemeral('✅ HWID réinitialisé. Relance le script sur ton appareil.'));
  }
  if (action === 'stats') {
    const info = store.userInfo(user.id, product);
    if (!info) return interaction.reply(ephemeral(NO_KEY));
    return interaction.reply(
      ephemeral(
        `📊 **Tes stats ${NAMES[product]}**\nClé : \`${store.userKey(user.id, product).slice(0, 7)}…\`\n` +
          `Créée : <t:${Math.floor(info.createdAt / 1000)}:D>\n` +
          `Exécutions : ${info.executions}\n` +
          `Appareil : ${info.hwid ? 'lié 🔒' : 'pas encore lié'}`,
      ),
    );
  }
}

async function redeemSubmit(interaction) {
  if (!store.persistent()) return interaction.reply(ephemeral(notReady()));
  const key = interaction.fields.getTextInputValue('key').trim().toUpperCase();
  const type = store.keyType(key);
  const messages = {
    ok: `✅ Clé ${NAMES[type]} activée. Clique sur « Obtenir le script » du panel ${NAMES[type]}.`,
    already: 'Cette clé est déjà activée sur ton compte.',
    taken: '❌ Cette clé est déjà utilisée.',
    haskey: `❌ Tu as déjà une clé ${NAMES[type]} active.`,
    invalid: '❌ Clé invalide.',
  };
  return interaction.reply(ephemeral(messages[store.redeem(key, interaction.user.id)]));
}

async function setScriptCommand(interaction) {
  if (!interaction.member.permissions.has(P.ManageGuild))
    return interaction.reply(ephemeral('Il faut la permission « Gérer le serveur ».'));
  if (!store.persistent()) return interaction.reply(ephemeral(notReady()));
  const file = interaction.options.getAttachment('fichier', true);
  if (!/\.(lua|luau|txt)$/i.test(file.name) || file.size > 2_000_000)
    return interaction.reply(ephemeral('Envoie un fichier .lua, .luau ou .txt de 2 Mo maximum.'));
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const response = await fetch(file.url);
  if (!response.ok) throw new Error(`Téléchargement du script impossible (${response.status})`);
  const product = interaction.options.getString?.('type') ?? 'pvp';
  store.setScript(await response.text(), product);
  return interaction.editReply(`✅ Script ${NAMES[product]} enregistré (${file.name}).`);
}

module.exports = { NAMES, keyButton, redeemSubmit, setScriptCommand, scriptMessage, notReady };
