const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { publicUrl, loaderLua } = require('./loader');
const store = require('./store');

const send = (res, status, type, body) => {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
  res.end(body);
};

// Une erreur est renvoyée comme Lua (statut 200) pour s'afficher chez le client.
const luaWarn = (message) => `warn(${JSON.stringify(`YY HUB : ${message}`)})`;

// Sert le site (index.html), le loader et la vérification des clés.
function startWeb(port = process.env.PORT || 8080) {
  const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'));
  return http
    .createServer((req, res) => {
      try {
        const { pathname, searchParams } = new URL(req.url, 'http://localhost');
        if (pathname === '/' || pathname === '/index.html') return send(res, 200, 'text/html', page);
        const product = searchParams.get('script') === 'farm' ? 'farm' : 'pvp';
        if (pathname === '/loader') {
          const url = publicUrl() ?? `http://${req.headers.host}`;
          return send(res, 200, 'text/plain', loaderLua(url, product));
        }
        if (pathname === '/verify') {
          const result = store.verify(searchParams.get('key') ?? '', searchParams.get('hwid') ?? '', product);
          return send(res, 200, 'text/plain', result.script ?? luaWarn(result.error));
        }
        send(res, 404, 'text/plain', 'Not found');
      } catch (error) {
        console.error(`Erreur web : ${error.message}`);
        send(res, 500, 'text/plain', luaWarn('erreur du serveur'));
      }
    })
    .listen(port, '0.0.0.0', () => console.log(`Site web à l'écoute sur le port ${port}`));
}

module.exports = { startWeb };
