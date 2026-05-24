import express from 'express';
import { createServer as createHttpServer } from 'http';
import { createServer as createHttpsServer } from 'https';
import { existsSync, readFileSync } from 'fs';
import { Server } from 'socket.io';
import QRCode from 'qrcode';
import { networkInterfaces } from 'os';
import { join } from 'path';

const ROOT = process.cwd();
const PORT = 3000;
const VITE_PORT = 5173;
const IS_DEV = process.argv.some(arg => arg.includes('tsx'));

function getLocalIP(): string {
  const nets = networkInterfaces();
  for (const interfaces of Object.values(nets)) {
    if (!interfaces) continue;
    for (const net of interfaces) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return 'localhost';
}

// ── Server setup ──────────────────────────────────────────────────────────────

const app = express();

const certFile = join(ROOT, 'certs/cert.pem');
const keyFile  = join(ROOT, 'certs/key.pem');
const USE_HTTPS = IS_DEV && existsSync(certFile) && existsSync(keyFile);
const SCHEME    = USE_HTTPS ? 'https' : 'http';

const httpServer = USE_HTTPS
  ? createHttpsServer({ cert: readFileSync(certFile), key: readFileSync(keyFile) }, app)
  : createHttpServer(app);

const io = new Server(httpServer);

// Explicit routes first — before static, so they always win
app.get('/', (_req, res) =>
  res.sendFile(join(ROOT, 'public/lobby.html'))
);
app.get(['/controller', '/controller/'], (_req, res) =>
  res.sendFile(join(ROOT, 'public/controller.html'))
);
app.get('/env.js', (_req, res) => {
  res.type('application/javascript');
  res.send(`window.__IS_DEV__=${IS_DEV};window.__VITE_PORT__=${VITE_PORT};`);
});

// Prod: serve built Vite game from dist/game/
if (!IS_DEV) {
  app.use('/game', express.static(join(ROOT, 'dist/game')));
  app.get('/game', (_req, res) =>
    res.sendFile(join(ROOT, 'dist/game/index.html'))
  );
}

app.use(express.static(join(ROOT, 'public')));
app.use(
  '/libs/nipplejs',
  express.static(join(ROOT, 'node_modules/nipplejs/dist'))
);

// ── State ─────────────────────────────────────────────────────────────────────

interface Device {
  id: string;
  name: string;
  team: 'A' | 'B' | null;
}

const devices = new Map<string, Device>();
let keyboardA = false;
let keyboardB = false;
const lobbyClients = new Set<string>();
let gameSocketId: string | null = null; // the Phaser game client

function lobbyState() {
  return {
    devices: Array.from(devices.values()),
    keyboardA,
    keyboardB,
  };
}

function broadcastLobby() {
  io.emit('lobbyState', lobbyState());
}

function validateConfig(): string | null {
  const teamAPhone = Array.from(devices.values()).find((d) => d.team === 'A');
  const teamBPhone = Array.from(devices.values()).find((d) => d.team === 'B');
  const hasA = teamAPhone || keyboardA;
  const hasB = teamBPhone || keyboardB;

  // Check one human per team
  if (teamAPhone && keyboardA) return 'Team A has both a phone and keyboard assigned.';
  if (teamBPhone && keyboardB) return 'Team B has both a phone and keyboard assigned.';

  // Need at least Team A human (Team B can be AI)
  if (!hasA) return 'Team A needs at least one player (phone or keyboard).';

  // Unused: hasB — Team B can be pure AI
  void hasB;

  return null;
}

// ── Socket.io ─────────────────────────────────────────────────────────────────

io.on('connection', async (socket) => {
  console.log(`[connect] ${socket.id}`);

  socket.on('joinLobby', async (data: { name?: string; isLobby?: boolean; isGame?: boolean }) => {
    if (data.isGame) {
      gameSocketId = socket.id;
      console.log(`[game] Phaser client connected: ${socket.id}`);
      return;
    }

    if (data.isLobby) {
      lobbyClients.add(socket.id);
      const localIP = getLocalIP();
      const controllerURL = process.env.PUBLIC_URL
        ? `${process.env.PUBLIC_URL}/controller/`
        : IS_DEV
          ? `https://${localIP}:${VITE_PORT}/controller/`
          : `${SCHEME}://${localIP}:${PORT}/controller/`;
      const qrDataURL = await QRCode.toDataURL(controllerURL, { width: 200 });
      socket.emit('init', { qrDataURL, controllerURL });
      socket.emit('lobbyState', lobbyState());
      return;
    }

    // Phone joining
    const name = (data.name || 'Phone').trim().slice(0, 20);
    devices.set(socket.id, { id: socket.id, name, team: null });
    console.log(`[join] ${name} (${socket.id})`);
    broadcastLobby();
  });

  socket.on(
    'assignTeam',
    (data: { socketId: string; team: 'A' | 'B' | null }) => {
      const device = devices.get(data.socketId);
      if (!device) return;
      device.team = data.team;
      broadcastLobby();

      if (data.team) {
        io.to(data.socketId).emit('roleAssigned', { team: data.team });
      } else {
        io.to(data.socketId).emit('roleUnassigned');
      }
    }
  );

  socket.on('setKeyboard', (data: { team: 'A' | 'B'; enabled: boolean }) => {
    if (data.team === 'A') keyboardA = data.enabled;
    else keyboardB = data.enabled;
    broadcastLobby();
  });

  socket.on('startMatch', () => {
    const error = validateConfig();
    if (error) {
      socket.emit('configError', error);
      return;
    }

    const teamAPhone = Array.from(devices.values()).find((d) => d.team === 'A');
    const teamBPhone = Array.from(devices.values()).find((d) => d.team === 'B');

    const config = {
      teamA: { socketId: teamAPhone?.id ?? null, keyboard: keyboardA },
      teamB: { socketId: teamBPhone?.id ?? null, keyboard: keyboardB, ai: !teamBPhone && !keyboardB },
    };

    console.log('[match] Starting:', JSON.stringify(config));
    io.emit('matchStarted', config);
  });

  socket.on('input', (data: unknown) => {
    if (!gameSocketId) return;
    // Find which team this phone belongs to and forward to game
    const device = devices.get(socket.id);
    if (!device?.team) return;
    io.to(gameSocketId).emit('controllerInput', { team: device.team, ...(data as object) });
  });

  socket.on('disconnect', () => {
    devices.delete(socket.id);
    lobbyClients.delete(socket.id);
    if (gameSocketId === socket.id) gameSocketId = null;
    console.log(`[disconnect] ${socket.id}`);
    broadcastLobby();
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────

httpServer.listen(PORT, '0.0.0.0', () => {
  const localIP = getLocalIP();
  console.log(`\nServer running`);
  const displayPort = IS_DEV ? VITE_PORT : PORT;
  console.log(`  Laptop (game):   ${SCHEME}://localhost:${IS_DEV ? VITE_PORT : PORT}`);
  console.log(`  Phone (ctrl):    ${SCHEME}://${localIP}:${displayPort}/controller/\n`);
  if (USE_HTTPS) console.log('  HTTPS enabled via mkcert certs\n');
});
