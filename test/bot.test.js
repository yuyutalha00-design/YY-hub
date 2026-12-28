const test = require('node:test');
const assert = require('node:assert');
const { Collection, PermissionFlagsBits: P, ChannelType } = require('discord.js');
const commands = require('../src/commands');
const { handleInteraction, panelMessage, ownerId } = require('../src/tickets');
const { startWeb } = require('../src/web');

process.env.STAFF_ROLE_ID = '900';
process.env.DATA_DIR = require('node:fs').mkdtempSync(require('node:os').tmpdir() + '/yy-');
process.env.RAILWAY_PUBLIC_DOMAIN = 'yy.example';
delete process.env.RAILWAY_ENVIRONMENT;
const store = require('../src/store');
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
  assert.deepStrictEqual(commands.map((c) => c.name), ['panel', 'deliver-key', 'genkey', 'revoke', 'setscript', 'close']);
  const ids = panelMessage().components.flatMap((r) => r.toJSON().components.map((c) => c.custom_id));
  assert.deepStrictEqual(ids, ['key:enter', 'key:script:pvp', 'key:role', 'key:reset:pvp', 'key:stats:pvp', 'ticket:open']);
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
  store.setScript('print("ok")');
  const options = { getUser: () => target };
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

test('clé liée au compte, à un appareil et au script', async () => {
  store.setScript('print("secret")');
  const key = store.createKey();
  assert.match(store.verify(key, 'pc1').error, /Active/);
  assert.strictEqual(store.redeem(key, '7'), 'ok');
  assert.strictEqual(store.redeem(key, '8'), 'taken');

  const server = startWeb(0);
  await new Promise((r) => server.once('listening', r));
  const get = async (path) => (await fetch(`http://127.0.0.1:${server.address().port}${path}`)).text();
  assert.match(await get('/loader'), /https:\/\/yy\.example\/verify/);
  assert.strictEqual(await get(`/verify?key=${key}&hwid=pc1`), 'print("secret")');
  assert.doesNotMatch(await get(`/verify?key=${key}&hwid=pc2`), /secret/);
  assert.doesNotMatch(await get('/verify?key=faux&hwid=pc1'), /secret/);
  assert.doesNotMatch(await get('/store.json'), /secret/);

  assert.strictEqual(store.resetHwid('7').status, 'ok');
  assert.strictEqual(store.resetHwid('7').status, 'wait');
  assert.strictEqual(await get(`/verify?key=${key}&hwid=pc2`), 'print("secret")');
  store.revoke('7');
  assert.doesNotMatch(await get(`/verify?key=${key}&hwid=pc2`), /secret/);
  server.close();
});

test('sans volume sur Railway, aucune clé n’est créée', () => {
  process.env.RAILWAY_ENVIRONMENT = 'production';
  assert.throws(() => store.createKey(), /volume/);
  delete process.env.RAILWAY_ENVIRONMENT;
});

test('panel Farm : son propre script et ses propres clés', async () => {
  store.setScript('print("pvp")');
  const key = store.createKey('farmer', 'farm');
  const pvpKey = store.createKey('farmer');
  const server = startWeb(0);
  await new Promise((r) => server.once('listening', r));
  const get = async (path) => (await fetch(`http://127.0.0.1:${server.address().port}${path}`)).text();
  assert.match(await get(`/verify?key=${key}&hwid=pc&script=farm`), /indisponible/);
  store.setScript('print("farm")', 'farm');
  assert.strictEqual(await get(`/verify?key=${key}&hwid=pc&script=farm`), 'print("farm")');
  assert.strictEqual(await get(`/verify?key=${pvpKey}&hwid=pc`), 'print("pvp")');
  assert.doesNotMatch(await get(`/verify?key=${pvpKey}&hwid=pc&script=farm`), /print/);
  assert.doesNotMatch(await get(`/verify?key=${key}&hwid=pc`), /print/);
  assert.match(await get('/loader?script=farm'), /"&script=farm"\)/);
  server.close();

  const click = interaction({ customId: 'key:script:farm', user: { id: 'farmer' } });
  await handleInteraction(click);
  assert.match(click.out[0].embeds[0].data.description, /loader\?script=farm/);

  const gen = interaction({
    commandName: 'genkey',
    member: member(true),
    options: { getString: () => 'farm', getInteger: () => 1 },
  });
  await handleInteraction(gen);
  assert.strictEqual(store.keyType(gen.out[0].content.match(/YY-[0-9A-F]+/)[0]), 'farm');
});
