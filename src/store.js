const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// Clés et script sont gardés hors du dépôt, sur le volume Railway.
const dir = () =>
  process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '..', 'data');
const file = () => path.join(dir(), 'store.json');

// Sans volume, Railway efface les fichiers à chaque déploiement : on refuse d'écrire.
const persistent = () =>
  !process.env.RAILWAY_ENVIRONMENT || Boolean(process.env.RAILWAY_VOLUME_MOUNT_PATH);

function load() {
  try {
    return JSON.parse(fs.readFileSync(file(), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { script: null, keys: {} };
    throw error;
  }
}

function save(data) {
  if (!persistent()) throw new Error('Aucun volume Railway : les clés seraient perdues.');
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(`${file()}.tmp`, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(`${file()}.tmp`, file());
}

function change(fn) {
  const data = load();
  const result = fn(data);
  save(data);
  return result;
}

const newKey = () => `YY-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
// Une clé n'ouvre que son type ; les clés créées avant le Farm n'en ont pas et sont PvP.
const typeOf = (entry) => entry.product ?? 'pvp';
const keyOf = (data, userId, product = 'pvp') =>
  Object.entries(data.keys).find(
    ([, k]) => k.userId === userId && !k.revoked && typeOf(k) === product);

const createKey = (userId = null, product = 'pvp') =>
  change((data) => {
    const key = newKey();
    data.keys[key] = { product, userId, hwid: null, createdAt: Date.now(), lastReset: 0, executions: 0 };
    return key;
  });

const userKey = (userId, product) => keyOf(load(), userId, product)?.[0] ?? null;
const userInfo = (userId, product) => keyOf(load(), userId, product)?.[1] ?? null;
const keyType = (key) => {
  const { keys } = load();
  return Object.hasOwn(keys, key) ? typeOf(keys[key]) : null;
};

// La clé d'un membre : celle qu'il a déjà, sinon une nouvelle.
const ensureKey = (userId, product) => userKey(userId, product) ?? createKey(userId, product);

const redeem = (key, userId) =>
  change((data) => {
    const entry = Object.hasOwn(data.keys, key) ? data.keys[key] : null;
    if (!entry || entry.revoked) return 'invalid';
    if (entry.userId === userId) return 'already';
    if (entry.userId) return 'taken';
    if (keyOf(data, userId, typeOf(entry))) return 'haskey';
    entry.userId = userId;
    return 'ok';
  });

const DAY = 24 * 60 * 60 * 1000;
const resetHwid = (userId, product, now = Date.now()) =>
  change((data) => {
    const entry = keyOf(data, userId, product)?.[1];
    if (!entry) return { status: 'nokey' };
    if (now - entry.lastReset < DAY) return { status: 'wait', until: entry.lastReset + DAY };
    entry.hwid = null;
    entry.lastReset = now;
    return { status: 'ok' };
  });

const revoke = (userId) =>
  change((data) => {
    const owned = Object.values(data.keys).filter((k) => k.userId === userId && !k.revoked);
    for (const entry of owned) entry.revoked = true;
    return owned.length;
  });

// Le PvP reste rangé sous `script`.
const field = (product) => (product === 'farm' ? 'farm' : 'script');

// Lie la clé à la première machine qui l'utilise, puis rend le script.
function verify(key, hwid, product = 'pvp') {
  const data = load();
  const entry = Object.hasOwn(data.keys, key) ? data.keys[key] : null;
  if (!entry || entry.revoked) return { error: 'Clé invalide' };
  if (!entry.userId) return { error: 'Active ta clé sur le Discord YY HUB' };
  if (typeOf(entry) !== product) return { error: 'Cette clé n’est pas pour ce script' };
  if (!hwid) return { error: 'HWID manquant' };
  if (entry.hwid && entry.hwid !== hwid) return { error: 'HWID différent : fais un reset HWID' };
  const script = data[field(product)];
  if (!script) return { error: 'Script indisponible' };
  entry.hwid = hwid;
  entry.executions += 1;
  save(data);
  return { script };
}

const setScript = (script, product) => change((data) => { data[field(product)] = script; });
const hasScript = (product) => Boolean(load()[field(product)]);

module.exports = {
  persistent, createKey, userKey, userInfo, ensureKey, keyType, redeem, resetHwid, revoke, verify,
  setScript, hasScript,
};
