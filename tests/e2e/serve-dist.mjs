// Serves the production build (dist/) on localhost with the rules from dist/_headers, so the e2e
// production checks see headers set by the same rules Cloudflare reads. Test use only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const root = join(import.meta.dirname, '..', '..', 'dist');
const port = Number(process.argv[2] ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/** Parses Cloudflare's _headers format: a path pattern line, then indented "Name: value" lines. */
function parseHeaders(text) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) rules.push({ pattern: line.trim(), headers: {} });
    else if (rules.length) {
      const i = line.indexOf(':');
      rules[rules.length - 1].headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  return rules;
}

const matches = (pattern, path) =>
  pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : pattern === path;

const rules = parseHeaders(await readFile(join(root, '_headers'), 'utf8'));

/**
 * Sets the headers of every rule that matches the path. This local server sends the _headers
 * rules on every response, 404s included, so the 404 test checks the rules themselves.
 * What is known about Cloudflare's own 404s is in docs/spec/deployment.md, Security headers.
 */
function applyHeaders(res, path) {
  for (const rule of rules)
    if (matches(rule.pattern, path))
      for (const [k, v] of Object.entries(rule.headers)) res.setHeader(k, v);
}

createServer(async (req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path));
  // Never serve anything outside dist, and never the _headers file itself (Cloudflare doesn't).
  if (!file.startsWith(root + sep) || file.endsWith(`${sep}_headers`)) {
    applyHeaders(res, path);
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file);
    applyHeaders(res, path);
    res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    res.writeHead(200).end(body);
  } catch {
    applyHeaders(res, path);
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1');
