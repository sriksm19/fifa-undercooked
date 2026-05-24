import Phaser from 'phaser';
import { Ball } from '../objects/Ball';
import { Player } from '../objects/Player';
import { Goalkeeper } from '../objects/Goalkeeper';
import { InputManager } from '../input/InputManager';
import { PossessionSystem } from '../systems/PossessionSystem';
import { PowerBar } from '../ui/PowerBar';
import { HUD } from '../ui/HUD';
import { FieldAI } from '../ai/FieldAI';
import { SocketManager } from '../net/SocketManager';
import {
  PITCH, GOAL_H, GOAL_DEPTH,
  COLOR_TEAM_A, COLOR_TEAM_B,
  KICK_SPEED_MIN, KICK_SPEED_MAX, BALL_BOUNCE,
} from '../constants';

const PASS_SPEED    = 520;
const TACKLE_RANGE  = 46;
const AI_KICK_SPEED = 480;
const MATCH_SECS    = 180; // 3 minutes
const EXTRA_SECS    = 60;

type MatchState = 'kickoff' | 'playing' | 'setpiece' | 'finished';

// Default starting positions
const START = {
  a1: { x: PITCH.cx - 80,  y: PITCH.cy },
  a2: { x: PITCH.cx - 220, y: PITCH.cy - 90 },
  b1: { x: PITCH.cx + 80,  y: PITCH.cy },
  b2: { x: PITCH.cx + 220, y: PITCH.cy + 90 },
};

export class MatchScene extends Phaser.Scene {
  // Team A (human, attacks right)
  private teamA: Player[] = [];
  private gkA!: Goalkeeper;
  private controlled!: Player;

  // Team B (AI, attacks left)
  private teamB: Player[] = [];
  private gkB!: Goalkeeper;
  private aiControllers: FieldAI[] = [];

  private ball!: Ball;
  private possession!: PossessionSystem;
  private powerBar!: PowerBar;
  private hud!: HUD;
  private input!: InputManager;
  private socketManager!: SocketManager;

  // Match state
  private matchState: MatchState = 'kickoff';
  private scoreA = 0;
  private scoreB = 0;
  private matchTimeRemaining = MATCH_SECS;
  private isExtraTime = false;
  private lastTouchedTeam: 'A' | 'B' = 'A';

  // Input tracking
  private isCharging = false;
  private chargeStart = 0;
  private prevButtons = { pass: false, shoot: false, tackle: false, switch: false };

  constructor() { super('MatchScene'); }

  // ── Create ──────────────────────────────────────────────────────────────────

  create() {
    this.physics.world.setBounds(0, 0, 1000, 620);
    this.drawPitch();

    this.ball = new Ball(this, PITCH.cx, PITCH.cy);

    // Team A
    const a1 = new Player(this, START.a1.x, START.a1.y, COLOR_TEAM_A);
    const a2 = new Player(this, START.a2.x, START.a2.y, COLOR_TEAM_A);
    this.teamA = [a1, a2];
    this.gkA  = new Goalkeeper(this, 'left');

    this.controlled = a1;
    a1.setControlled(true);

    // Team B
    const b1 = new Player(this, START.b1.x, START.b1.y, COLOR_TEAM_B);
    const b2 = new Player(this, START.b2.x, START.b2.y, COLOR_TEAM_B);
    this.teamB = [b1, b2];
    this.gkB  = new Goalkeeper(this, 'right');

    this.aiControllers = this.teamB.map(
      (p, i) => new FieldAI(p, 'left', this.teamB.filter((_, j) => j !== i), this.teamA)
    );

    this.possession = new PossessionSystem();
    this.powerBar   = new PowerBar(this);
    this.hud        = new HUD(this);
    this.input      = new InputManager(this);

    this.physics.add.collider(this.ball.sprite, this.gkA.sprite, () => this.onGKCollide('left'));
    this.physics.add.collider(this.ball.sprite, this.gkB.sprite, () => this.onGKCollide('right'));

    // Socket.io — receive phone controller input
    this.socketManager = new SocketManager(this.input);

    // ESC → pause menu
    this.input.keyboard!.on('keydown-ESC', () => {
      if (this.matchState === 'finished') return;
      this.scene.pause('MatchScene');
      this.scene.launch('PauseScene');
    });

    // Start with a kick-off
    this.startKickoff('A');
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  shutdown() {
    this.socketManager?.destroy();
  }

  // ── Update ──────────────────────────────────────────────────────────────────

  update(time: number, delta: number) {
    // Always update GKs and players (physics still needs to run)
    const allFieldB = this.teamB.map(p => ({ x: p.x, y: p.y }));
    const allFieldA = this.teamA.map(p => ({ x: p.x, y: p.y }));
    this.gkA.update(delta, this.ball, allFieldB);
    this.gkB.update(delta, this.ball, allFieldA);
    this.possession.update(this.ball);
    [...this.teamA, ...this.teamB].forEach(p => p.update(delta));

    if (this.matchState !== 'playing') return;

    // ── Timer ──────────────────────────────────────────────────────────────────
    this.matchTimeRemaining -= delta / 1000;
    if (this.matchTimeRemaining <= 0) {
      this.handleTimeUp(time);
      return;
    }
    this.hud.setTimer(Math.max(0, this.matchTimeRemaining));

    // ── Ball boundary ──────────────────────────────────────────────────────────
    this.handleBallBounds(time);
    if (this.matchState !== 'playing') return;

    const state   = this.input.getState();
    const { buttons } = state;

    const passJustPressed   = !this.prevButtons.pass   && buttons.pass;
    const shootJustReleased =  this.prevButtons.shoot  && !buttons.shoot;
    const tackleJustPressed = !this.prevButtons.tackle && buttons.tackle;
    const switchJustPressed = !this.prevButtons.switch && buttons.switch;

    const cp      = this.controlled;
    const hasBall = this.possession.owner === cp;

    // ── Movement ───────────────────────────────────────────────────────────────
    cp.move(state.movement);
    if (hasBall && state.movement.x === 0 && state.movement.y === 0) {
      cp.faceToward(PITCH.x + PITCH.w + GOAL_DEPTH, PITCH.cy);
    }

    // ── Shoot ──────────────────────────────────────────────────────────────────
    if (buttons.shoot && hasBall && !this.isCharging) {
      this.isCharging = true;
      this.chargeStart = time;
    }
    if (this.isCharging) {
      const power = Math.min(1, (time - this.chargeStart) / 1000);
      this.powerBar.draw(cp.x, cp.y, power, true);
      if (shootJustReleased) {
        this.isCharging = false;
        this.powerBar.draw(0, 0, 0, false);
        if (hasBall) {
          this.possession.release(this.ball, time);
          const speed = KICK_SPEED_MIN + power * (KICK_SPEED_MAX - KICK_SPEED_MIN);
          this.ball.applyKick(cp.facingAngle, speed);
          this.lastTouchedTeam = 'A';
          this.reactGKs();
        }
      }
    } else if (!buttons.shoot) {
      this.powerBar.draw(0, 0, 0, false);
    }

    // ── Pass ───────────────────────────────────────────────────────────────────
    if (passJustPressed && hasBall) {
      const teammate = this.nearestTeammate(cp, this.teamA);
      if (teammate) {
        this.possession.release(this.ball, time);
        const angle = Math.atan2(teammate.y - cp.y, teammate.x - cp.x);
        this.ball.applyKick(angle, PASS_SPEED);
        this.lastTouchedTeam = 'A';
        this.transferControl(teammate);
      }
    }

    // ── Switch ─────────────────────────────────────────────────────────────────
    if (switchJustPressed) {
      const other = this.teamA.find(p => p !== cp);
      if (other) this.transferControl(other);
    }

    // ── Tackle ─────────────────────────────────────────────────────────────────
    if (tackleJustPressed && !cp.isLunging) {
      const ballOwner = this.possession.owner;
      if (ballOwner && ballOwner !== cp) {
        const dist = Phaser.Math.Distance.Between(cp.x, cp.y, ballOwner.x, ballOwner.y);
        if (dist <= TACKLE_RANGE) {
          const pop = Math.atan2(ballOwner.y - cp.y, ballOwner.x - cp.x) + (Math.random() - 0.5) * 1.2;
          this.possession.steal(this.ball, pop, 240, time);
        } else {
          cp.startLunge();
        }
      } else {
        cp.startLunge();
      }
    }

    // ── AI field players ───────────────────────────────────────────────────────
    this.aiControllers.forEach(ai =>
      ai.update(delta, time, this.ball, this.possession,
        (p) => this.aiShoot(p, time),
        (p) => this.aiPass(p, time),
      )
    );

    // ── Loose ball pickup ──────────────────────────────────────────────────────
    if (!this.possession.owner) {
      this.possession.tryPickup(this.ball, [...this.teamA, ...this.teamB], time);
      if (this.possession.owner) {
        this.lastTouchedTeam = this.teamA.includes(this.possession.owner) ? 'A' : 'B';
        // Auto-switch to Team A player who picked up the ball
        if (this.teamA.includes(this.possession.owner) && this.possession.owner !== cp) {
          this.transferControl(this.possession.owner);
        }
      }
    }

    this.prevButtons = { ...buttons };
  }

  // ── Ball boundary logic ──────────────────────────────────────────────────────

  private handleBallBounds(time: number) {
    const { x, y, w, h, cy } = PITCH;
    const goalTop = cy - GOAL_H / 2;
    const goalBot = cy + GOAL_H / 2;
    const body = this.ball.sprite.body as Phaser.Physics.Arcade.Body;

    // Sideline bounce (top / bottom)
    if (this.ball.y < y + 2 && body.velocity.y < 0) {
      this.ball.sprite.setY(y + 5);
      body.setVelocityY(Math.abs(body.velocity.y) * BALL_BOUNCE);
    } else if (this.ball.y > y + h - 2 && body.velocity.y > 0) {
      this.ball.sprite.setY(y + h - 5);
      body.setVelocityY(-Math.abs(body.velocity.y) * BALL_BOUNCE);
    }

    // Left endline
    if (this.ball.x < x - 4) {
      if (this.ball.y >= goalTop && this.ball.y <= goalBot) {
        this.onGoal('B', time);
      } else {
        const attacking = this.lastTouchedTeam === 'B'; // B attacks left
        attacking ? this.onCorner('B', 'left') : this.onGoalKick('A', time);
      }
      return;
    }

    // Right endline
    if (this.ball.x > x + w + 4) {
      if (this.ball.y >= goalTop && this.ball.y <= goalBot) {
        this.onGoal('A', time);
      } else {
        const attacking = this.lastTouchedTeam === 'A'; // A attacks right
        attacking ? this.onCorner('A', 'right') : this.onGoalKick('B', time);
      }
      return;
    }

    // Safety net: ball escaped the visible area
    if (this.ball.x < -50 || this.ball.x > 1050 || this.ball.y < -50 || this.ball.y > 670) {
      this.ball.sprite.setPosition(PITCH.cx, PITCH.cy);
      body.setVelocity(0, 0);
    }
  }

  // ── Match events ─────────────────────────────────────────────────────────────

  private onGoal(scoringTeam: 'A' | 'B', time: number) {
    if (this.matchState !== 'playing') return;
    this.matchState = 'setpiece';

    this.possession.release(this.ball, time);
    this.freezeAll();

    if (scoringTeam === 'A') this.scoreA++;
    else this.scoreB++;
    this.hud.setScore(this.scoreA, this.scoreB);
    this.hud.showMsg('⚽  GOAL!');
    this.cameras.main.flash(400, 255, 230, 50);

    this.time.delayedCall(2400, () => {
      this.hud.hideMsg();
      const concedingTeam = scoringTeam === 'A' ? 'B' : 'A';
      this.startKickoff(concedingTeam);
    });
  }

  private onCorner(attackingTeam: 'A' | 'B', side: 'left' | 'right') {
    if (this.matchState !== 'playing') return;
    this.matchState = 'setpiece';

    this.possession.release(this.ball, 0);
    this.freezeAll();
    this.hud.showMsg('Corner Kick');

    // Place ball at appropriate corner
    const cornerX = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
    const cornerY = this.ball.y < PITCH.cy ? PITCH.y + 4 : PITCH.y + PITCH.h - 4;
    this.ball.sprite.setPosition(cornerX, cornerY);
    (this.ball.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);

    this.time.delayedCall(1400, () => {
      this.hud.hideMsg();
      // Auto-kick into penalty area
      const targetX = side === 'left' ? PITCH.x + 100 : PITCH.x + PITCH.w - 100;
      const targetY = PITCH.cy + (Math.random() - 0.5) * 180;
      const angle = Math.atan2(targetY - cornerY, targetX - cornerX);
      this.ball.applyKick(angle, 380);
      this.lastTouchedTeam = attackingTeam;
      this.matchState = 'playing';
    });
  }

  private onGoalKick(team: 'A' | 'B', _time: number) {
    if (this.matchState !== 'playing') return;
    this.matchState = 'setpiece';

    this.freezeAll();
    this.hud.showMsg('Goal Kick');

    const gk = team === 'A' ? this.gkA : this.gkB;
    const players = team === 'A' ? this.teamA : this.teamB;

    // Place ball at goal area edge
    const ballX = team === 'A' ? PITCH.x + 52 : PITCH.x + PITCH.w - 52;
    this.ball.sprite.setPosition(ballX, PITCH.cy);
    (this.ball.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);

    this.time.delayedCall(1200, () => {
      this.hud.hideMsg();
      gk.distribute(players.map(p => ({ sprite: p.sprite })), this.ball);
      this.lastTouchedTeam = team;
      this.matchState = 'playing';
    });
  }

  private startKickoff(kickingTeam: 'A' | 'B') {
    this.matchState = 'setpiece';
    this.resetPositions();
    this.possession.release(this.ball, 0);
    this.ball.sprite.setPosition(PITCH.cx, PITCH.cy);
    (this.ball.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    this.lastTouchedTeam = kickingTeam;

    const msg = this.isExtraTime ? 'Extra Time!' : 'Kick Off';
    this.hud.showMsg(msg);

    this.time.delayedCall(1800, () => {
      this.hud.hideMsg();
      this.matchState = 'playing';
    });
  }

  private handleTimeUp(time: number) {
    this.matchTimeRemaining = 0;
    this.hud.setTimer(0);

    if (this.scoreA === this.scoreB && !this.isExtraTime) {
      // Extra time
      this.isExtraTime = true;
      this.matchTimeRemaining = EXTRA_SECS;
      this.matchState = 'setpiece';
      this.freezeAll();
      this.hud.showMsg('Extra Time!');
      this.time.delayedCall(2000, () => {
        this.hud.hideMsg();
        this.matchState = 'playing';
      });
    } else {
      this.endMatch();
    }
  }

  private endMatch() {
    this.matchState = 'finished';
    this.freezeAll();

    let msg: string;
    if (this.scoreA > this.scoreB)      msg = 'TEAM A WINS! 🏆';
    else if (this.scoreB > this.scoreA) msg = 'TEAM B WINS! 🏆';
    else                                 msg = "IT'S A DRAW!";

    this.hud.showMsg(msg);

    // Restart option after 5s
    this.time.delayedCall(5000, () => {
      this.hud.hideMsg();
      this.showRestartPrompt();
    });
  }

  private showRestartPrompt() {
    const scene = this;
    const text = this.add.text(500, 340, 'Press ENTER to play again', {
      fontSize: '20px', fontFamily: 'monospace', color: '#ffffff',
    }).setOrigin(0.5).setDepth(50);

    this.input.keyboard.once('keydown-ENTER', () => {
      text.destroy();
      this.scoreA = 0;
      this.scoreB = 0;
      this.matchTimeRemaining = MATCH_SECS;
      this.isExtraTime = false;
      this.hud.setScore(0, 0);
      this.hud.setTimer(MATCH_SECS);
      this.startKickoff('A');
    });
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private aiShoot(player: Player, time: number) {
    if (this.possession.owner !== player) return;
    this.possession.release(this.ball, time);
    this.ball.applyKick(player.facingAngle, AI_KICK_SPEED);
    this.lastTouchedTeam = 'B';
    this.reactGKs();
  }

  private aiPass(player: Player, time: number) {
    if (this.possession.owner !== player) return;
    const teammate = this.nearestTeammate(player, this.teamB);
    if (!teammate) return;
    this.possession.release(this.ball, time);
    const angle = Math.atan2(teammate.y - player.y, teammate.x - player.x);
    this.ball.applyKick(angle, PASS_SPEED);
    this.lastTouchedTeam = 'B';
  }

  private onGKCollide(side: 'left' | 'right') {
    const gk = side === 'left' ? this.gkA : this.gkB;
    const players = side === 'left'
      ? this.teamA.map(p => ({ sprite: p.sprite }))
      : this.teamB.map(p => ({ sprite: p.sprite }));
    this.time.delayedCall(80, () => {
      if (!this.possession.owner) gk.distribute(players, this.ball);
    });
  }

  private reactGKs() {
    this.gkA.reactToShot(this.ball);
    this.gkB.reactToShot(this.ball);
  }

  private freezeAll() {
    [...this.teamA, ...this.teamB].forEach(p => p.sprite.setVelocity(0, 0));
    this.gkA.sprite.setVelocity(0, 0);
    this.gkB.sprite.setVelocity(0, 0);
    this.ball.sprite.setVelocity(0, 0);
    this.isCharging = false;
    this.powerBar.draw(0, 0, 0, false);
  }

  private resetPositions() {
    this.teamA[0].sprite.setPosition(START.a1.x, START.a1.y);
    this.teamA[1].sprite.setPosition(START.a2.x, START.a2.y);
    this.teamB[0].sprite.setPosition(START.b1.x, START.b1.y);
    this.teamB[1].sprite.setPosition(START.b2.x, START.b2.y);
    this.gkA.sprite.setPosition(PITCH.x + 18, PITCH.cy);
    this.gkB.sprite.setPosition(PITCH.x + PITCH.w - 18, PITCH.cy);
    [...this.teamA, ...this.teamB].forEach(p => p.sprite.setVelocity(0, 0));

    // Reset control to a1
    this.controlled.setControlled(false);
    this.controlled = this.teamA[0];
    this.controlled.setControlled(true);
  }

  private transferControl(next: Player) {
    this.controlled.setControlled(false);
    this.controlled = next;
    next.setControlled(true);
    this.isCharging = false;
    this.powerBar.draw(0, 0, 0, false);
  }

  private nearestTeammate(player: Player, team: Player[]): Player | null {
    let nearest: Player | null = null;
    let minDist = Infinity;
    for (const t of team) {
      if (t === player) continue;
      const d = Phaser.Math.Distance.Between(player.x, player.y, t.x, t.y);
      if (d < minDist) { minDist = d; nearest = t; }
    }
    return nearest;
  }

  // ── Pitch drawing ─────────────────────────────────────────────────────────────

  private drawPitch() {
    const gfx = this.add.graphics();
    const { x, y, w, h, cx, cy } = PITCH;

    gfx.fillStyle(0x2a5a2a);
    gfx.fillRect(0, 0, 1000, 620);

    const sw = w / 10;
    for (let i = 0; i < 10; i++) {
      gfx.fillStyle(i % 2 === 0 ? 0x2d7a3a : 0x2a7035);
      gfx.fillRect(x + i * sw, y, sw, h);
    }

    gfx.lineStyle(2, 0xffffff, 0.9);
    gfx.strokeRect(x, y, w, h);
    gfx.beginPath(); gfx.moveTo(cx, y); gfx.lineTo(cx, y + h); gfx.strokePath();
    gfx.strokeCircle(cx, cy, 70);
    gfx.fillStyle(0xffffff, 0.9);
    gfx.fillCircle(cx, cy, 4);
    gfx.fillCircle(x + 95, cy, 3);
    gfx.fillCircle(x + w - 95, cy, 3);

    const pbW = 110, pbH = 240, gaW = 50, gaH = 140, cr = 16;
    gfx.strokeRect(x,           cy - pbH/2, pbW, pbH);
    gfx.strokeRect(x + w - pbW, cy - pbH/2, pbW, pbH);
    gfx.strokeRect(x,           cy - gaH/2, gaW, gaH);
    gfx.strokeRect(x + w - gaW, cy - gaH/2, gaW, gaH);

    gfx.beginPath(); gfx.arc(x,   y,   cr, 0,          Math.PI/2);   gfx.strokePath();
    gfx.beginPath(); gfx.arc(x+w, y,   cr, Math.PI/2,  Math.PI);     gfx.strokePath();
    gfx.beginPath(); gfx.arc(x+w, y+h, cr, Math.PI,    3*Math.PI/2); gfx.strokePath();
    gfx.beginPath(); gfx.arc(x,   y+h, cr, 3*Math.PI/2,2*Math.PI);   gfx.strokePath();

    for (const [gx, dir] of [[x, -1], [x+w, 1]] as [number,number][]) {
      gfx.fillStyle(0xffffff, 0.12);
      gfx.fillRect(gx + (dir < 0 ? -GOAL_DEPTH : 0), cy - GOAL_H/2, GOAL_DEPTH, GOAL_H);
      gfx.lineStyle(3, 0xffffff, 1);
      gfx.beginPath();
      gfx.moveTo(gx, cy - GOAL_H/2);
      gfx.lineTo(gx + dir*GOAL_DEPTH, cy - GOAL_H/2);
      gfx.lineTo(gx + dir*GOAL_DEPTH, cy + GOAL_H/2);
      gfx.lineTo(gx, cy + GOAL_H/2);
      gfx.strokePath();
    }

    gfx.setDepth(0);
  }
}
