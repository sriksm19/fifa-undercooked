import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  root: 'game',
  base: command === 'build' ? '/game/' : '/',
  build: {
    outDir: '../dist/game',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
      },
    },
  },
}));
