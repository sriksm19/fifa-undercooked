const socket = io();

// ── Screens ───────────────────────────────────────────────────────────────────

const joinScreen      = document.getElementById('joinScreen');
const waitingScreen   = document.getElementById('waitingScreen');
const controllerScreen = document.getElementById('controllerScreen');
const nameInput       = document.getElementById('nameInput');
const joinBtn         = document.getElementById('joinBtn');
const deviceNameEl    = document.getElementById('deviceName');
const teamBadge       = document.getElementById('teamBadge');

function showScreen(id) {
  [joinScreen, waitingScreen, controllerScreen].forEach((s) =>
    s.classList.toggle('hidden', s.id !== id)
  );
}

// ── Join flow ─────────────────────────────────────────────────────────────────

joinBtn.addEventListener('click', join);
nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

function join() {
  const name = nameInput.value.trim() || 'Phone';
  socket.emit('joinLobby', { name });
  deviceNameEl.textContent = name;
  showScreen('waitingScreen');
}

// ── Role assigned ─────────────────────────────────────────────────────────────

socket.on('roleAssigned', ({ team }) => {
  teamBadge.textContent = `Team ${team}`;
  teamBadge.className = `team-badge ${team}`;
  showScreen('controllerScreen');
  initController();
});

socket.on('roleUnassigned', () => {
  showScreen('waitingScreen');
});

// ── Input state ───────────────────────────────────────────────────────────────

const state = {
  joystick: { angle: 0, force: 0 },
  buttons: { pass: false, shoot: false, tackle: false, switch: false },
};

let inputDirty = false;

function markDirty() { inputDirty = true; }

// Emit at 60fps, but only when state changed
setInterval(() => {
  if (!inputDirty) return;
  socket.emit('input', {
    joystick: { ...state.joystick },
    buttons: { ...state.buttons },
  });
  inputDirty = false;
}, 1000 / 60);

// ── Controller init ───────────────────────────────────────────────────────────

let controllerReady = false;

function initController() {
  if (controllerReady) return;
  controllerReady = true;

  initJoystick();
  initButtons();
  initUtilButtons();
}

function initUtilButtons() {
  document.getElementById('btnPause').addEventListener('click', () => {
    socket.emit('input', { pause: true });
  });

  const btnFS = document.getElementById('btnFullscreen');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.navigator.standalone === true;

  function toggleFullscreen() {
    if (isIOS && !isStandalone) {
      showToast('iOS tip: Safari → Share ⎙ → "Add to Home Screen" → open from there for fullscreen');
      return;
    }
    const el = document.documentElement;
    const isFS = document.fullscreenElement || document.webkitFullscreenElement;
    if (!isFS) {
      (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el).catch(() => {});
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document).catch(() => {});
    }
  }
  btnFS.addEventListener('touchend', (e) => { e.preventDefault(); toggleFullscreen(); }, { passive: false });
  btnFS.addEventListener('click', toggleFullscreen);
}

// Joystick via nipplejs
function initJoystick() {
  const zone = document.getElementById('joystickZone');
  const joystick = nipplejs.create({
    zone,
    mode: 'static',
    position: { left: '50%', top: '50%' },
    color: '#69f0ae',
    size: 120,
  });

  joystick.on('move', (_evt, data) => {
    state.joystick.angle = data.angle?.degree ?? 0;
    state.joystick.force = Math.min(data.force ?? 0, 1);
    markDirty();
  });

  joystick.on('end', () => {
    state.joystick.angle = 0;
    state.joystick.force = 0;
    markDirty();
  });
}

// Buttons — touchstart/touchend for hold detection (Shoot)
function initButtons() {
  bindButton('btnPass',   'pass',   false);
  bindButton('btnShoot',  'shoot',  true);   // hold-sensitive
  bindButton('btnTackle', 'tackle', false);
  bindButton('btnSwitch', 'switch', false);
}

function showToast(msg) {
  const t = document.createElement('div');
  t.textContent = msg;
  t.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.85);color:#fff;padding:10px 18px;border-radius:12px;font-size:0.8rem;text-align:center;max-width:80vw;z-index:999;pointer-events:none';
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

function bindButton(id, key, holdSensitive) {
  const el = document.getElementById(id);

  const press = () => {
    state.buttons[key] = true;
    el.classList.add('pressed');
    markDirty();
  };

  const release = () => {
    state.buttons[key] = false;
    el.classList.remove('pressed');
    markDirty();
  };

  el.addEventListener('touchstart', (e) => { e.preventDefault(); press(); }, { passive: false });
  el.addEventListener('touchend',   (e) => { e.preventDefault(); release(); }, { passive: false });
  el.addEventListener('touchcancel',(e) => { e.preventDefault(); release(); }, { passive: false });

  if (!holdSensitive) {
    // Tap buttons auto-release after 80ms so server sees a clean press+release
    el.addEventListener('touchstart', () => setTimeout(release, 80), { passive: true });
  }
}
