# 2D Casual Browser Football Game — Design & Implementation Plan

---

## Overview

A casual, fun, top-down 2D football game that renders on a laptop browser. Two teams of 3 players each (2 field players + 1 GK per side). One human controls one field player at a time per team, with control transferring automatically on pass. Phones on the same WiFi network connect as wireless controllers — they show only a joystick and buttons, no game rendering.

---

## Architecture

```
Laptop (Server + Game Host)
├── Phaser 3 game renders full-screen on laptop browser
├── Node.js + Express + Socket.io server
├── Serves controller page to phones on local network
└── Displays QR code for phones to connect

Phone (Remote Controller Only)
├── Scans QR code → opens controller page in mobile browser
├── Shows virtual joystick + 4 buttons (no game rendering)
└── Streams input events to laptop over WebSocket
```

Both devices must be on the same WiFi network.

---

## Tech Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Game framework | Phaser 3 | Battle-tested 2D game framework, great arcade physics |
| Language | TypeScript | Type safety across game + server |
| Bundler | Vite | Fast dev server, easy HMR |
| Server | Node.js + Express | Lightweight, same language as client |
| Real-time comms | Socket.io | WebSocket with automatic fallback |
| QR code | `qrcode` npm package | Display join URL as QR on lobby screen |
| Controller UI | Vanilla HTML/CSS/JS | Lightweight, no framework overhead on phone |
| Virtual joystick | `nipplejs` | Battle-tested touch joystick library |

---

## Game Modes

| Mode | Team A | Team B |
|------|--------|--------|
| Phone vs AI | Phone controller | Bot |
| Phone vs Phone | Phone (Team A) | Phone (Team B) |
| Keyboard vs AI | Laptop keyboard | Bot |
| Keyboard vs Phone | Laptop keyboard | Phone controller |

Mode is determined by lobby role assignment, not a separate menu picker.

---

## Lobby & Role Assignment

### Flow

1. Laptop starts server (`npm run dev`)
2. Laptop browser shows lobby screen with QR code
3. Phones scan QR → open `http://192.168.x.x:3000/controller` in mobile browser
4. Each connected phone appears in the lobby list on the laptop
5. Laptop operator assigns each phone to Team A or Team B via dropdown
6. Keyboard player toggle available per team (`Team A uses keyboard`)
7. **Start Match** activates once a valid configuration is set

### Laptop Lobby Screen

```
┌─────────────────────────────────────────┐
│           WAITING FOR PLAYERS           │
│                                         │
│   [QR CODE]    Scan to join:            │
│                192.168.x.x:3000         │
│                                         │
│   Connected devices:                    │
│   📱 iPhone (Srikanth)   [ Team A ▼ ]  │
│   📱 Pixel  (Guest)      [ Team B ▼ ]  │
│                                         │
│   Team A: Human (phone) + AI teammates  │
│   Team B: Human (phone) + AI teammates  │
│                                         │
│        [ START MATCH ]                  │
└─────────────────────────────────────────┘
```

### Phone Screen (before assignment)

```
┌─────────────────┐
│   Connected!    │
│                 │
│  Waiting for    │
│  host to assign │
│  your role...   │
│                 │
│  Device: iPhone │
└─────────────────┘
```

Phone screen transitions automatically to controller UI once the laptop assigns a role. No action required on the phone.

### Valid Configurations

| Configuration | Valid |
|---------------|-------|
| 1 phone (Team A) vs AI | Yes |
| 2 phones (Team A vs Team B) | Yes |
| Keyboard (Team A) vs phone (Team B) | Yes |
| Keyboard vs AI (no phones) | Yes |
| 2 phones on the same team | No — one human per team in v1 |

Start Match button is disabled with an inline hint if configuration is invalid.

---

## Pitch & Camera

- Fixed camera — full pitch visible at all times, no scrolling
- Top-down view with a slight 15° angle for visual depth
- Logical pitch size: 800×500px, scales to fill laptop browser window
- Standard football markings: center circle, halfway line, penalty boxes, goal areas, corner arcs
- Goals on left and right endlines
- Ball contained by wall colliders on all four sides
- Out-of-play events handled by set pieces (see Set Pieces section)

---

## Team & Player Structure

Each team has exactly 3 entities:

```
Team
├── Goalkeeper (GK)      — always AI, never user-switchable
├── Field Player A       — user-controllable
└── Field Player B       — user-controllable
```

The human controls one field player at a time. The other field player is controlled by AI. Switching is manual (Switch button) or automatic on pass.

### Default Starting Positions (top-down, Team A attacking right)

```
         ══════[GOAL]══════              ══════[GOAL]══════
               [ GK ]                         [ GK ]

         [DEF-A]  [DEF-A]               [DEF-B]  [DEF-B]

                [ATT-A]                        [ATT-B]

                        ────── midfield ──────
```

Roles are soft — they set starting position and AI tendency only. Players can roam freely.

---

## Player Mechanics

### Movement

- 8-directional movement via virtual joystick or WASD/Arrow keys
- Single movement speed — no sprint, no stamina bar
- Player facing direction updates continuously based on movement direction
- When in possession and stationary, player auto-faces toward opponent's goal

### Ball Possession

- Possession radius: ~28px
- Ball attaches to the foot of the first player who moves into possession radius
- Ball travels slightly ahead of the player's feet while dribbling
- Only one player can possess at a time
- Possession transfers on a successful tackle or interception

### Passing

- **Tap Pass button**: ball fires toward the nearest open teammate
- Auto-aimed — no need to manually face the target teammate
- Pass speed: medium, reaches teammate in approximately 0.6 seconds
- Recipient auto-steps slightly toward ball path to receive

**Control transfer on pass (FIFA-style):**
- Control transfers immediately to the receiving teammate the moment Pass is tapped — before the ball arrives
- You can reposition the receiver during ball travel to set up the receipt
- On ball arrival, possession attaches to receiver and you continue normally
- If the pass is intercepted mid-air, control stays with the original passer
- Manual Switch button still works anytime to transfer to the other field player instead of the pass receiver

### Shooting

- **Hold Shoot button**: power bar fills over 1 second, displayed above the player
- **Release**: ball fires in the direction the player is currently facing at release moment
- Power determines shot speed:
  - 0–33%: slow shot, easily saved by GK
  - 33–66%: medium shot, GK saves with good positioning
  - 67–100%: fast shot, beats GK unless positioned perfectly or ball aimed at corners
- Shot direction is purely based on player facing direction — no curve or finesse in v1

### Tackling

- **Tap Tackle button** when near an opponent in possession
- Within tackle range (~40px): ball pops loose at a random angle, neither player owns it for 0.3 seconds
- Outside tackle range: player lunges ~50px forward in facing direction, 0.5 second recovery window before next tackle attempt
- No fouls, no cards — all tackles resolve cleanly

### Player Switching

- **Switch button / Tab key**: transfers control to the other field player immediately
- Previously controlled player becomes AI — holds position, makes basic runs
- Auto-pass transfer (on pass) takes priority: switching on pass goes to the receiver, not the other field player
- Visual indicator: glowing circle in team color under the currently controlled player
- Auto-switch prompt: if controlled player is >300px from ball and the other field player is significantly closer, Switch button flashes as a suggestion — never forces the switch

---

## AI Behavior

### AI Field Players

Applies to: your non-controlled teammate, and all opponent field players when playing vs AI.

Three states, re-evaluated every 500ms:

**Chase** — when ball is loose and this player is the closest to it
- Move directly toward the ball

**Attack** — when own team has possession and this player is not the possessor
- Make a run into open space toward opponent's goal
- If the possessor is facing this player (within ±30°), hold position and wait for the pass

**Defend** — when opponents have possession
- Move to position between the ball and own goal
- Attempt tackle if within 40px of the ball carrier

AI teammates do not independently initiate shooting or passing. Only the user-controlled player executes those actions.

**Opponent AI (vs AI mode only):**
- Same 3-state logic
- Shooting: when inside penalty area with possession → auto-charge for 0.8s then shoot
- Passing: when pressured (defender within 60px) → auto-pass to nearest open teammate

### AI Goalkeeper

**Positioning (constant):**
- Slides left/right along goal line tracking the ball's horizontal (X) position
- Stays within goalpost bounds at all times unless entering 1v1 rush mode

**Saving:**
- When a shot is fired (shoot event), GK calculates ball trajectory
- If trajectory intersects goal area → GK dives to intercept point
- Save success rates:
  - Slow shot (0–33% power): always saved
  - Medium shot (33–66% power): 75% saved
  - Fast shot (67–100% power): 40% saved — player must aim corners to beat consistently
- After dive: GK locked for 1.2 seconds (dive recovery animation)
- Rebounds: if ball contacts GK but is not caught, it bounces loose in front of goal

**1v1 Rush:**
- Triggered when: attacker enters penalty box with possession AND no defenders are nearby
- GK charges out up to 80px off the goal line
- Creates a larger effective save zone but exposes corners of the goal

**Distribution after save:**
- Nearest open teammate → short throw
- No teammate nearby → long kick upfield

---

## Set Pieces

### Kick-Off
- Occurs at match start and after every goal
- Ball placed at center spot
- Both teams reset to default starting positions
- Team with possession gets 3 seconds of uncontested play before opponents can press

### Throw-In
- Ball crosses sideline → brief game pause
- Team that did not last touch the ball gets possession
- Ball spawns at the out-of-bounds point, nearest player auto-receives, play resumes immediately

### Goal Kick
- Ball crosses endline, last touched by attacking team
- GK receives ball at edge of goal area, auto-kicks to nearest open teammate

### Corner Kick
- Ball crosses endline, last touched by defending team
- Ball placed at nearest corner arc
- Nearest attacker auto-kicks to a weighted random position inside the penalty area
- Both teams contest the loose ball

---

## Match Structure

| Setting | Value |
|---------|-------|
| Match duration | 3 minutes |
| Win condition | More goals when time expires |
| Draw resolution | 1-minute sudden death extra time, first goal wins |
| Scoreboard | Top-center of screen, updates live |
| Timer | Countdown shown top-center beside score |

### Post-Match Screen
- Final score
- Winner announcement
- "Play Again" button (same configuration)
- "Back to Lobby" button (returns to lobby for role reassignment)

---

## Phone Controller UI

Full-screen mobile page, landscape orientation recommended.

```
┌─────────────────────────────────────────┐
│                                         │
│                                         │
│   ◉                      [A]  [B]      │
│  joystick                               │
│  (8-dir)                [C]  [D]       │
│                                         │
└─────────────────────────────────────────┘
```

| Control | Action |
|---------|--------|
| Left joystick | 8-directional movement |
| Button A | Pass |
| Button B | Shoot (hold to charge, release to fire) |
| Button C | Tackle |
| Button D | Switch player |

Buttons are large, touch-friendly (min 60×60px). Visual feedback (highlight) on press.

---

## Controls Reference

| Action | Keyboard | Phone |
|--------|----------|-------|
| Move | WASD or Arrow keys | Left virtual joystick |
| Pass | F | Button A |
| Shoot (hold + release) | Space | Button B |
| Tackle | G | Button C |
| Switch player | Tab | Button D |

---

## Input Packet Format (Phone → Laptop)

Sent via Socket.io on every input change, capped at ~60 events/sec:

```json
{
  "playerId": "teamA",
  "joystick": {
    "angle": 45,
    "force": 0.8
  },
  "buttons": {
    "pass": false,
    "shoot": true,
    "tackle": false,
    "switch": false
  }
}
```

Input abstraction layer on the laptop maps both keyboard events and Socket.io packets into the same internal player controller object. Game logic reads only from this abstraction — it has no knowledge of input source.

---

## HUD (During Match)

- **Score + timer**: top-center
- **Power bar**: appears above player only while Shoot is held, disappears on release
- **Controlled player indicator**: glowing circle in team color beneath active player
- **Switch prompt**: Switch button / Tab flashes when auto-switch is suggested
- **No stamina bar** — single speed, no stamina system

---

## Development Phases

### Phase 1 — Server + Connection Infrastructure
- Node.js + Express + Socket.io server setup
- Controller HTML page with nipplejs joystick and 4 buttons
- QR code generation pointing to local network IP
- WebSocket handshake: phone identifies as Team A or Team B
- Lobby screen on laptop: connected devices list, role assignment dropdowns, Start Match button
- Phone transitions to controller UI on role assignment
- Input packets flowing to laptop, logged to console for verification

### Phase 2 — Core Game Engine
- Phaser 3 + Vite + TypeScript project scaffold
- Pitch rendering: grass surface, all standard markings, goals
- Ball entity with arcade physics: friction, bounce off walls and goalposts
- Single keyboard-controlled player for testing
- Input abstraction layer: keyboard and Socket.io both write to same controller object

### Phase 3 — Player Interactions
- Ball possession system (possession radius, attachment, transfer)
- Pass mechanic: auto-aim to nearest teammate, ball travel, control transfer on pass
- Interception: control stays with passer if pass is cut off
- Shoot mechanic: hold to charge, power bar, release to fire
- Tackle mechanic: range check, ball pop loose, lunge recovery

### Phase 4 — Teams & AI
- Full 3v3 structure: 2 field players + 1 GK per team
- Player switching: manual (Switch button) and automatic (on pass)
- Controlled player indicator (glowing ring)
- AI field player state machine: chase, attack, defend
- AI goalkeeper: positioning, trajectory calculation, dive, 1v1 rush, distribution
- Opponent AI: shooting and passing logic

### Phase 5 — Match Logic
- Score tracking and live scoreboard
- 3-minute countdown timer
- Kick-off sequence (reset positions, uncontested possession window)
- Throw-in, goal kick, corner kick resolution
- Match end detection
- Draw → sudden death extra time
- Post-match result screen

### Phase 6 — Polish
- Player animations: idle, run, kick, tackle, dive (GK)
- Goal celebration: screen flash, screen shake, brief pause
- Ball trail effect
- Sound effects: kick thud, whistle (kick-off, full time), crowd roar, goal horn
- Mobile controller layout tuning (button sizing, joystick dead zone)
- Responsive pitch scaling for different laptop screen sizes

---

## Core Design Principles

1. **Instant to pick up** — no tutorial needed, all mechanics feel natural within 10 seconds of playing
2. **Forgiving physics** — ball and players behave predictably with no frustrating jank or edge cases
3. **Passing creates flow** — FIFA-style auto control transfer on pass makes play feel connected and rhythmic
4. **AI is competitive but not cheap** — AI challenges without feeling unfair or reading player input perfectly
5. **Every mechanic earns its place** — if it doesn't add fun in casual 3v3 play, it is cut
6. **Phone is just a controller** — all game logic and rendering lives on the laptop; phone only sends input
