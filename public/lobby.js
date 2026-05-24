const socket = io();

const qrImg = document.getElementById('qrImg');
const qrUrl = document.getElementById('qrUrl');
const startBtn = document.getElementById('startBtn');
const errorMsg = document.getElementById('errorMsg');
const matchStarted = document.getElementById('matchStarted');
const keyboardACheck = document.getElementById('keyboardA');
const keyboardBCheck = document.getElementById('keyboardB');

socket.emit('joinLobby', { isLobby: true });

// ── Init ──────────────────────────────────────────────────────────────────────

socket.on('init', ({ qrDataURL, controllerURL }) => {
  qrImg.src = qrDataURL;
  qrUrl.textContent = controllerURL;
});

// ── Lobby state ───────────────────────────────────────────────────────────────

socket.on('lobbyState', ({ devices, keyboardA, keyboardB }) => {
  keyboardACheck.checked = keyboardA;
  keyboardBCheck.checked = keyboardB;

  const teamA = devices.filter((d) => d.team === 'A');
  const teamB = devices.filter((d) => d.team === 'B');
  const unassigned = devices.filter((d) => d.team === null);

  renderDevices('teamA-devices', teamA, 'No phones assigned yet.');
  renderDevices('teamB-devices', teamB, 'No phones assigned — will be AI.');
  renderDevices('unassigned-devices', unassigned, 'Waiting for phones to connect...');

  validateAndToggleStart(devices, keyboardA, keyboardB);
});

function renderDevices(containerId, devices, emptyHint) {
  const container = document.getElementById(containerId);
  if (devices.length === 0) {
    container.innerHTML = `<div class="empty-hint">${emptyHint}</div>`;
    return;
  }

  container.innerHTML = devices
    .map(
      (d) => `
      <div class="device-row">
        <div class="device-name">
          <span class="dot"></span>
          <span>${escapeHtml(d.name)}</span>
        </div>
        <select onchange="assignTeam('${d.id}', this.value)">
          <option value=""   ${d.team === null ? 'selected' : ''}>Unassigned</option>
          <option value="A"  ${d.team === 'A'  ? 'selected' : ''}>Team A</option>
          <option value="B"  ${d.team === 'B'  ? 'selected' : ''}>Team B</option>
        </select>
      </div>
    `
    )
    .join('');
}

function validateAndToggleStart(devices, keyboardA, keyboardB) {
  const hasA =
    devices.some((d) => d.team === 'A') || keyboardA;
  const twoPhonesSameTeam =
    devices.filter((d) => d.team === 'A').length > 1 ||
    devices.filter((d) => d.team === 'B').length > 1;
  const phoneAndKeyboardA =
    devices.some((d) => d.team === 'A') && keyboardA;
  const phoneAndKeyboardB =
    devices.some((d) => d.team === 'B') && keyboardB;

  let error = '';
  if (!hasA) error = 'Team A needs at least one player (phone or keyboard).';
  else if (phoneAndKeyboardA) error = 'Team A: assign phone OR keyboard, not both.';
  else if (phoneAndKeyboardB) error = 'Team B: assign phone OR keyboard, not both.';
  else if (twoPhonesSameTeam) error = 'Only one phone per team in this version.';

  errorMsg.textContent = error;
  startBtn.disabled = !!error;
}

// ── Actions ───────────────────────────────────────────────────────────────────

function assignTeam(socketId, team) {
  socket.emit('assignTeam', { socketId, team: team || null });
}

keyboardACheck.addEventListener('change', () => {
  socket.emit('setKeyboard', { team: 'A', enabled: keyboardACheck.checked });
});

keyboardBCheck.addEventListener('change', () => {
  socket.emit('setKeyboard', { team: 'B', enabled: keyboardBCheck.checked });
});

startBtn.addEventListener('click', () => {
  socket.emit('startMatch');
});

// ── Match started ─────────────────────────────────────────────────────────────

socket.on('matchStarted', (config) => {
  console.log('Match config:', config);
  const configParam = encodeURIComponent(JSON.stringify(config));
  const proto = window.location.protocol;
  const gameURL = window.__IS_DEV__
    ? `${proto}//${window.location.hostname}:${window.__VITE_PORT__}?matchConfig=${configParam}`
    : `/game?matchConfig=${configParam}`;
  window.location.href = gameURL;
});

socket.on('configError', (msg) => {
  errorMsg.textContent = msg;
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// expose for inline onchange handlers
window.assignTeam = assignTeam;
