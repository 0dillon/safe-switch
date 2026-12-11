// Tiny static server for local preview: `node landing/serve.js` then open http://localhost:4173
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const FILES = { "/": "index.html", "/styles.css": "styles.css", "/main.js": "main.js", "/grass.js": "grass.js" };
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };

http
  .createServer((req, res) => {
    const file = FILES[req.url.split("?")[0]];
    if (!file) return res.writeHead(404).end("Not found");
    res.writeHead(200, { "Content-Type": `${TYPES[path.extname(file)]}; charset=utf-8`, "Cache-Control": "no-store" });
    fs.createReadStream(path.join(__dirname, file)).pipe(res);
  })
  .listen(4173, "127.0.0.1", () => console.log("Landing page: http://localhost:4173"));
