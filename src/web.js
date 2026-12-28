const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

// Continue de servir le site existant (index.html).
function startWeb(port = process.env.PORT || 8080) {
  const page = fs.readFileSync(path.join(__dirname, '..', 'index.html'));
  return http
    .createServer((req, res) => {
      const url = req.url.split('?')[0];
      if (url === '/' || url === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(page);
      }
      res.writeHead(404).end('Not found');
    })
    .listen(port, '0.0.0.0', () => console.log(`Site web à l'écoute sur le port ${port}`));
}

module.exports = { startWeb };
