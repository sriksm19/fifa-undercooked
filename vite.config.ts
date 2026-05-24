import { defineConfig, Plugin } from 'vite';
import { existsSync, readFileSync, statSync } from 'fs';
import { resolve, extname } from 'path';
import basicSsl from '@vitejs/plugin-basic-ssl';

const certFile = resolve(__dirname, 'certs/cert.pem');
const keyFile  = resolve(__dirname, 'certs/key.pem');
const hasCerts = existsSync(certFile) && existsSync(keyFile);

const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js':   'application/javascript',
  '.css':  'text/css',
  '.png':  'image/png',
  '.svg':  'image/svg+xml',
};

function devLobbyPlugin(): Plugin {
  const publicDir = resolve(__dirname, 'public');
  const nippleDir = resolve(__dirname, 'node_modules/nipplejs/dist');

  return {
    name: 'dev-lobby',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url   = req.url ?? '/';
        const path  = url.split('?')[0];
        const query = url.includes('?') ? url.slice(url.indexOf('?')) : '';

        if (path === '/') {
          if (!query.includes('matchConfig')) {
            res.setHeader('Content-Type', 'text/html');
            res.end(readFileSync(resolve(publicDir, 'lobby.html')));
            return;
          }
          return next(); // matchConfig present → Vite serves game/index.html
        }

        if (path === '/controller' || path === '/controller/') {
          res.setHeader('Content-Type', 'text/html');
          res.end(readFileSync(resolve(publicDir, 'controller.html')));
          return;
        }

        if (path === '/env.js') {
          res.setHeader('Content-Type', 'application/javascript');
          res.end(`window.__IS_DEV__=true;window.__VITE_PORT__=5173;`);
          return;
        }

        if (path.startsWith('/libs/nipplejs/')) {
          const file = resolve(nippleDir, path.slice('/libs/nipplejs/'.length));
          if (existsSync(file) && statSync(file).isFile()) {
            res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
            res.end(readFileSync(file));
            return;
          }
        }

        const file = resolve(publicDir, path.slice(1));
        if (existsSync(file) && statSync(file).isFile()) {
          res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
          res.end(readFileSync(file));
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig(({ command }) => ({
  root: 'game',
  base: command === 'build' ? '/game/' : '/',
  plugins: command === 'build' ? [] : [
    devLobbyPlugin(),
    // basicSsl provides HTTPS when no mkcert certs exist; mkcert (server.https) takes precedence
    ...(!hasCerts ? [basicSsl()] : []),
  ],
  build: {
    outDir: '../dist/game',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    https: hasCerts
      ? { cert: readFileSync(certFile), key: readFileSync(keyFile) }
      : undefined,
    proxy: {
      '/socket.io': {
        target: hasCerts ? 'https://localhost:3000' : 'http://localhost:3000',
        ws: true,
        secure: false,
      },
    },
  },
}));
