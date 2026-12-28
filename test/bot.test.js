const test = require('node:test');
const assert = require('node:assert');
const { Collection, PermissionFlagsBits: P, ChannelType } = require('discord.js');
const commands = require('../src/commands');
const { handleInteraction, panelMessage, ownerId } = require('../src/tickets');
const { startWeb } = require('../src/web');

process.env.STAFF_ROLE_ID = '900';
const member = (staff) => ({
  permissions: { has: () => false },
  roles: { cache: new Map(staff ? [['900', {}]] : []) },
});

function fakeGuild() {
  const channels = new Collection();
  let next = 1;
  return {
    channels: {
      cache: channels,
      fetch: async () => channels,
      create: async (options) => {
        const overwrites = new Map(
          options.permissionOverwrites.map((o) => [o.id, { deny: { has: (f) => !!o.deny?.includes(f) } }]),
        );
        const channel = {
          ...options,
          id: String(next++),
          sent: [],
          send: async (m) => channel.sent.push(m),
          permissionOverwrites: {
            cache: overwrites,
            edit: async (id, p) =>
              overwrites.set(id, { deny: { has: (f) => f === P.ViewChannel && p.ViewChannel === false } }),
          },
        };
        channels.set(channel.id, channel);
        return channel;
      },
    },
    roles: { everyone: { id: '1' }, cache: new Map([['900', { id: '900' }]]) },
    members: { me: { id: '2' } },
    id: '10',
  };
}

function interaction(extra) {
  const out = [];
  const say = async (m) => out.push(m);
  return {
    out,
    inCachedGuild: () => true,
    isChatInputCommand: () => !!extra.commandName,
    isButton: () => !!extra.customId,
    reply: say,
    editReply: say,
    followUp: say,
    update: say,
    deferReply: async () => {},
    deferUpdate: async () => {},
    ...extra,
  };
}

test('commandes et panel valides', () => {
  assert.deepStrictEqual(commands.map((c) => c.name), ['panel', 'deliver-key', 'close']);
  assert.strictEqual(panelMessage().components[0].toJSON().components[0].custom_id, 'ticket:open');
});

test('ouvrir, refuser un doublon, fermer, rouvrir', async () => {
  const guild = fakeGuild();
  const user = { id: '42', username: 'client' };
  const base = { guild, user, member: member(false) };
  await handleInteraction(interaction({ ...base, customId: 'ticket:open' }));
  const ticket = guild.channels.cache.find((c) => c.type === ChannelType.GuildText);
  assert.strictEqual(ownerId(ticket), '42');

  const again = interaction({ ...base, customId: 'ticket:open' });
  await handleInteraction(again);
  assert.match(again.out[0], /déjà un ticket/);

  await handleInteraction(interaction({ ...base, channel: ticket, commandName: 'close' }));
  assert.ok(ticket.permissionOverwrites.cache.get('42').deny.has(P.ViewChannel));

  const forbidden = interaction({ ...base, channel: ticket, customId: 'ticket:delete' });
  await handleInteraction(forbidden);
  assert.match(forbidden.out[0].content, /réservée au staff/);

  await handleInteraction(
    interaction({ ...base, member: member(true), channel: ticket, customId: 'ticket:reopen' }),
  );
  assert.ok(!ticket.permissionOverwrites.cache.get('42').deny.has(P.ViewChannel));
});

test('deliver-key : staff seulement, repli si MP fermés', async () => {
  const target = { id: '42', send: async () => { throw Object.assign(new Error('closed'), { code: 50007 }); } };
  const options = { getUser: () => target, getString: () => 'ABC-123' };
  const denied = interaction({ commandName: 'deliver-key', member: member(false), options });
  await handleInteraction(denied);
  assert.match(denied.out[0].content, /réservée au staff/);

  const elsewhere = interaction({ commandName: 'deliver-key', member: member(true), options, channel: {} });
  await handleInteraction(elsewhere);
  assert.match(elsewhere.out[0], /messages privés fermés/);
});

test('le site reste servi', async () => {
  const server = startWeb(0);
  await new Promise((r) => server.once('listening', r));
  const res = await fetch(`http://127.0.0.1:${server.address().port}/`);
  assert.strictEqual(res.status, 200);
  assert.match(await res.text(), /YY HUB/);
  server.close();
});
