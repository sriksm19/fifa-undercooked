import { defineConfig } from 'vite';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

const certFile = resolve(__dirname, 'certs/cert.pem');
const keyFile  = resolve(__dirname, 'certs/key.pem');
const hasCerts = existsSync(certFile) && existsSync(keyFile);

export default defineConfig(({ command }) => ({
  root: 'game',
  base: command === 'build' ? '/game/' : '/',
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
        secure: false, // local cert — skip verification on proxy hop
      },
    },
  },
}));
