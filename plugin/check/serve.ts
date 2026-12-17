import { createReadStream, existsSync, realpathSync, statSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

export interface Served {
  origin: string;
  close: () => Promise<void>;
}

/**
 * Read-only file server for the seconds a check takes. Loopback only, GET/HEAD only, the Host
 * header must be its own (a web page elsewhere cannot reach it by rebinding a name), paths are
 * confined to the output folder and dotfiles are never served.
 */
export function serve(dir: string): Promise<Served> {
  // Real paths, so a symlink inside the folder cannot point the server at a file outside it.
  const root = realpathSync(path.resolve(dir));
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const { port } = server.address() as AddressInfo;
      const refuse = (status: number) => res.writeHead(status).end();
      if (req.headers.host !== `127.0.0.1:${port}`) return refuse(403);
      if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(405);
      let pathname: string;
      try {
        pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
      } catch {
        return refuse(400);
      }
      // Both slashes: Windows reads %5C in a path as a folder separator.
      if (pathname.split(/[\\/]/).some((part) => part.startsWith('.'))) return refuse(404);
      let file = path.resolve(root, `.${path.sep}${pathname}`);
      if (file !== root && !file.startsWith(root + path.sep)) return refuse(403);
      if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
      // Single-page apps answer every route with the same document.
      if (!existsSync(file)) {
        if (path.extname(pathname)) return refuse(404);
        file = path.join(root, 'index.html');
        if (!existsSync(file)) return refuse(404);
      }
      try {
        file = realpathSync(file);
      } catch {
        return refuse(404);
      }
      if (!file.startsWith(root + path.sep)) return refuse(403);
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        origin: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}
