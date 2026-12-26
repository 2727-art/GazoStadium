// Private emulator site. Run with node tools/shino-private/server.mjs.
import { randomBytes } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const host = '127.0.0.1';
const port = 43731;
const origin = `http://${host}:${port}`;
const game = resolve(import.meta.dirname, '../..');
const web = join(game, 'shino');
const prefix = '/shino/';
const cookie = `shinoPreview=${randomBytes(32).toString('hex')}`;
const core = 'live2dcubismcore.min.js';

// Only browser files used by the landing and battle screens. In particular,
// never expose functions/, project config, the prototype server or its tools.
const gameFiles = new Set(`
  favicon.ico favicon.svg landing-base.css landing-font.css domain-move.css
  chat-persona.css styles.css player-safety.css strategy.css velvet.css velvet-battle.css
  app.js audio.js domain-move.js feature-loader.js landing-hero.mjs landing-presence.mjs
  quest/river-event.mjs quest/assets/town/smithy.png finish-roleplay.mjs battle-presence-stats.mjs battle-fx.js
  achievements.js anju-pay-format.mjs auth-session-core.mjs auth-session.js
  firebase-app-check.js firebase-client.js firebase-config.js firebase-database-client.mjs
  firebase-functions-session.mjs firebase-services.js firebase-session-services.mjs
  ai-text-training-cosmetics.js chat-cosmetics.js chat-persona.mjs engawa-image-transfer.mjs
  normal-dm-gaze.mjs normal-dm-thread.mjs online-deck.mjs online-image-transfer.mjs
  online-p2p-hardening.mjs online-room-lifecycle.mjs online-session-guard.mjs
  online-solo-idle-guard.mjs online.js player-safety.js player-titles.js post-match-tip.js
  shop-products.mjs stamps.js strategy-chat.mjs strategy-deck-storage.mjs strategy-dm-gaze.mjs
  strategy-dm-thread.mjs strategy-hariai-core.mjs strategy-idle-guard.mjs
  strategy-review-asset-transfer.mjs strategy-video-transfer.mjs strategy-voice-transfer.mjs
  strategy.js tribute-deco.mjs
`.trim().split(/\s+/));
const roomFiles = new Set([
  'index.html', 'room.js', 'room.css', 'integration.js', 'integration.css',
  'stage.js', 'rig.js', 'performance.js', 'quota.js', core,
]);
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.moc3': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4',
};
const roomDestinations = {
  '.html': ['iframe', 'empty'], '.js': ['script'], '.css': ['style'],
  '.json': ['empty'], '.moc3': ['empty'], '.png': ['image', 'empty'],
  '.jpg': ['image'], '.mp4': ['video'],
};

function policy(nonce, room) {
  return [
    "default-src 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'self'",
    room ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
    "frame-src 'self'", `script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'`,
    "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", "font-src 'self'",
    "media-src 'self' blob: data:", "worker-src 'self' blob:",
    "connect-src 'self' blob: data: http://127.0.0.1:9099 http://127.0.0.1:5001 " +
      "http://127.0.0.1:8080 http://127.0.0.1:9000 ws://127.0.0.1:9000",
  ].join('; ');
}

// CSP connect-src does not cover STUN/TURN or clicks leaving the site.
// Keep WebRTC host candidates available for two local browser sessions.
function localOnly() {
  if (window.RTCPeerConnection) {
    window.RTCPeerConnection = class extends window.RTCPeerConnection {
      constructor(config) { super({ ...config, iceServers: [] }); }
      setConfiguration(config) { super.setConfiguration({ ...config, iceServers: [] }); }
    };
  }
  const guard = (event) => {
    const link = event.target.closest?.('a[href]');
    if (link && link.origin !== location.origin && !link.href.startsWith('blob:')) event.preventDefault();
  };
  for (const type of ['click', 'auxclick']) document.addEventListener(type, guard, true);
}

async function serve(req, res) {
  const reject = (code = 404) => res.writeHead(code).end();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (req.headers.host !== `${host}:${port}` || !/^\/(?!\/)/.test(req.url)) return reject(403);
  if (req.method !== 'GET' && req.method !== 'HEAD') return reject(405);
  const url = new URL(req.url, origin);
  if (url.origin !== origin || url.pathname !== req.url.split('?')[0]) return reject();
  const { pathname, searchParams } = url;
  const landing = pathname === '/' || pathname === '/index.html';
  const room = pathname.startsWith(prefix);
  const file = landing ? 'index.html' : room ? pathname.slice(prefix.length) || 'index.html' : pathname.slice(1);
  const ext = extname(file);
  const nonce = randomBytes(16).toString('base64');
  res.setHeader('Content-Security-Policy', policy(nonce, room));

  let base = game;
  if (landing) {
    if (!searchParams.has('firebaseEmulators')) {
      searchParams.delete('shinoPreview');
      searchParams.set('firebaseEmulators', '1');
      return res.writeHead(302, { Location: pathname + url.search }).end();
    }
  } else if (room) {
    if (req.headers['sec-fetch-site'] !== 'same-origin'
        || !req.headers.cookie?.split(/;\s*/).includes(cookie)
        || !roomDestinations[ext]?.includes(req.headers['sec-fetch-dest'])) return reject(403);
    if (!roomFiles.has(file) && !/^assets\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:json|moc3|png|jpg|mp4)$/.test(file)) return reject();
    if (file === core && !process.env.LOCALAPPDATA) return reject();
    base = file === core ? join(process.env.LOCALAPPDATA, 'ShinoRoom', 'cubism') : web;
  } else if (!gameFiles.has(file)
      && !/^assets\/firebase\/[\w-]+\.js$/.test(file)
      && !/^assets\/(?:[\w-]+\/)*[\w.-]+\.(?:png|webp|woff2)$/.test(file)) return reject();

  const path = join(base, file);
  if (await realpath(path) !== path || !path.startsWith(base + sep)) return reject();
  let data = await readFile(path);
  if (landing) {
    const preview = searchParams.has('shinoPreview');
    if (preview) res.setHeader('Set-Cookie', `${cookie}; Path=${prefix}; HttpOnly; SameSite=Strict`);
    const marker = preview ? '<meta name="shino-private" content="demo-gazostadium">' : '';
    data = Buffer.from(data.toString('utf8')
      .replace('<head>', `<head>${marker}<script nonce="${nonce}">(${localOnly})();</script>`)
      .replace('<script data-domain-bootstrap>', `<script data-domain-bootstrap nonce="${nonce}">`)
      .replace(/data-src="https:\/\/fonts\.googleapis\.com\/[^"]+"/g, 'data-src="landing-font.css"'));
  }
  res.writeHead(200, { 'Content-Type': mime[ext], 'Content-Length': data.length });
  res.end(data);
}

createServer((req, res) => {
  serve(req, res).catch(() => res.writeHead(404).end());
}).listen(port, host, () => console.log(`${origin}/?firebaseEmulators&shinoPreview`));
