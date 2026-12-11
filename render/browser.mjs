// Shared plumbing for everything that needs a real canvas: a tiny local web
// server plus a headless Chrome that is ALWAYS shut down afterwards.
// Zero npm dependencies: Node built-ins and the Chrome already on this machine.

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
};

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

export function findChrome() {
  for (const p of CHROME_CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error('No Chrome-family browser found. Set CHROME_PATH to one.');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Runs one page to completion.
//   page      path under the repo root, e.g. 'render/page.html'
//   params    query-string values for the page
//   handlers  { '/frame': async (body, url) => {...}, ... } for POSTs from the page
// Resolves with the JSON the page posts to /done. Rejects if the page posts to
// /error, goes quiet for idleMs, or Chrome dies. Always cleans up.
export async function runPage({ page, params = {}, handlers = {}, idleMs = 90000, quiet = false }) {
  let chrome = null;
  let profile = null;
  let server = null;
  let idleTimer = null;
  let settled = false;

  const cleanup = () => {
    clearTimeout(idleTimer);
    if (chrome && chrome.exitCode === null) {
      try {
        chrome.kill('SIGKILL');
      } catch {}
    }
    if (server) {
      try {
        server.close();
        server.closeAllConnections?.();
      } catch {}
    }
    if (profile) {
      try {
        fs.rmSync(profile, { recursive: true, force: true });
      } catch {}
    }
  };
  const onSignal = () => {
    cleanup();
    process.exit(130);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  process.once('exit', cleanup);

  try {
    return await new Promise((resolve, reject) => {
      const finish = (fn, v) => {
        if (settled) return;
        settled = true;
        fn(v);
      };
      const bump = () => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(
          () => finish(reject, new Error(`page went quiet for ${idleMs / 1000}s`)),
          idleMs
        );
      };

      server = http.createServer(async (req, res) => {
        try {
          const url = new URL(req.url, 'http://x');
          if (req.method === 'POST') {
            bump();
            const body = await readBody(req);
            if (url.pathname === '/done') {
              res.writeHead(200).end('ok');
              return finish(resolve, body.length ? JSON.parse(body.toString()) : {});
            }
            if (url.pathname === '/error') {
              res.writeHead(200).end('ok');
              return finish(reject, new Error('page error: ' + body.toString()));
            }
            if (url.pathname === '/log') {
              if (!quiet) console.log('[page]', body.toString());
              return res.writeHead(200).end('ok');
            }
            const h = handlers[url.pathname];
            if (!h) return res.writeHead(404).end('no handler');
            await h(body, url);
            return res.writeHead(200).end('ok');
          }
          // static files, repo root only
          let rel = decodeURIComponent(url.pathname);
          if (rel.endsWith('/')) rel += 'index.html';
          const file = path.resolve(ROOT, '.' + rel);
          if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
            return res.writeHead(404).end('not found');
          }
          res.writeHead(200, {
            'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
            'Cache-Control': 'no-store',
          });
          fs.createReadStream(file).pipe(res);
        } catch (e) {
          try {
            res.writeHead(500).end(String(e));
          } catch {}
          finish(reject, e);
        }
      });

      server.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        const qs = new URLSearchParams(params).toString();
        const url = `http://127.0.0.1:${port}/${page}${qs ? '?' + qs : ''}`;
        profile = fs.mkdtempSync(path.join(os.tmpdir(), 'whats-outside-chrome-'));
        const args = [
          '--headless=new',
          '--remote-debugging-pipe',
          `--user-data-dir=${profile}`,
          '--no-first-run',
          '--no-default-browser-check',
          '--disable-extensions',
          '--disable-component-update',
          '--disable-background-networking',
          '--disable-sync',
          '--disable-background-timer-throttling',
          '--disable-renderer-backgrounding',
          '--disable-backgrounding-occluded-windows',
          '--force-color-profile=srgb',
          '--mute-audio',
          '--hide-scrollbars',
          '--window-size=1080,1920',
          url,
        ];
        chrome = spawn(findChrome(), args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
        let stderr = '';
        chrome.stderr.on('data', (d) => {
          stderr = (stderr + d.toString()).slice(-4000);
        });
        chrome.on('error', (e) => finish(reject, e));
        chrome.on('exit', (code) =>
          finish(reject, new Error(`Chrome exited early (code ${code}). ${stderr.slice(-800)}`))
        );
        bump();
      });
    });
  } finally {
    cleanup();
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    process.removeListener('exit', cleanup);
  }
}
