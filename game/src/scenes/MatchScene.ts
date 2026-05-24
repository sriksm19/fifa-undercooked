import Phaser from 'phaser';
import { Ball } from '../objects/Ball';
import { Player } from '../objects/Player';
import { Goalkeeper } from '../objects/Goalkeeper';
import { InputManager } from '../input/InputManager';
import { PossessionSystem } from '../systems/PossessionSystem';
import { PowerBar } from '../ui/PowerBar';
import { FieldAI } from '../ai/FieldAI';
import {
  PITCH, GOAL_H, GOAL_DEPTH,
  COLOR_TEAM_A, COLOR_TEAM_B,
  KICK_SPEED_MIN, KICK_SPEED_MAX,
} from '../constants';

const PASS_SPEED   = 520;
const TACKLE_RANGE = 46;
const AI_KICK_SPEED = 480;

export class MatchScene extends Phaser.Scene {
  // Team A (human)
  private teamA: Player[] = [];
  private gkA!: Goalkeeper;
  private controlled!: Player;

  // Team B (AI)
  private teamB: Player[] = [];
  private gkB!: Goalkeeper;
  private aiControllers: FieldAI[] = [];

  private ball!: Ball;
  private possession!: PossessionSystem;
  private powerBar!: PowerBar;
  private input!: InputManager;

  private isCharging = false;
  private chargeStart = 0;
  private prevButtons = { pass: false, shoot: false, tackle: false, switch: false };

  constructor() { super('MatchScene'); }

  // ── Create ───────────────────────────────────────────────────────────────────

  create() {
    this.physics.world.setBounds(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    this.drawPitch();

    this.ball = new Ball(this, PITCH.cx, PITCH.cy);

    // ── Team A (human, attacks right) ─────────────────────────────────────────
    const a1 = new Player(this, PITCH.cx - 60,  PITCH.cy,       COLOR_TEAM_A);
    const a2 = new Player(this, PITCH.cx - 160, PITCH.cy - 100, COLOR_TEAM_A);
    this.teamA = [a1, a2];
    this.gkA  = new Goalkeeper(this, 'left');

    this.controlled = a1;
    a1.setControlled(true);

    // ── Team B (AI, attacks left) ──────────────────────────────────────────────
    const b1 = new Player(this, PITCH.cx + 60,  PITCH.cy,       COLOR_TEAM_B);
    const b2 = new Player(this, PITCH.cx + 160, PITCH.cy + 100, COLOR_TEAM_B);
    this.teamB = [b1, b2];
    this.gkB  = new Goalkeeper(this, 'right');

    // Wire AI controllers for Team B
    this.aiControllers = this.teamB.map(
      (p, i) => new FieldAI(
        p,
        'left',
        this.teamB.filter((_, j) => j !== i),
        this.teamA,
      )
    );

    this.possession = new PossessionSystem();
    this.powerBar   = new PowerBar(this);
    this.input      = new InputManager(this);

    // GK bodies don't move from collisions with ball
    this.physics.add.collider(this.ball.sprite, this.gkA.sprite, () => this.onGKCollide('left'));
    this.physics.add.collider(this.ball.sprite, this.gkB.sprite, () => this.onGKCollide('right'));
  }

  // ── Update ───────────────────────────────────────────────────────────────────

  update(time: number, delta: number) {
    const state   = this.input.getState();
    const { buttons } = state;

    const passJustPressed   = !this.prevButtons.pass   && buttons.pass;
    const shootJustReleased =  this.prevButtons.shoot  && !buttons.shoot;
    const tackleJustPressed = !this.prevButtons.tackle && buttons.tackle;
    const switchJustPressed = !this.prevButtons.switch && buttons.switch;

    const cp      = this.controlled;
    const hasBall = this.possession.owner === cp;

    // ── Human player movement ─────────────────────────────────────────────────
    cp.move(state.movement);
    if (hasBall && state.movement.x === 0 && state.movement.y === 0) {
      cp.faceToward(PITCH.x + PITCH.w + GOAL_DEPTH, PITCH.cy);
    }

    // ── Shoot ─────────────────────────────────────────────────────────────────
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
          this.fireShot(cp, power, time);
        }
      }
    } else if (!buttons.shoot) {
      this.powerBar.draw(0, 0, 0, false);
    }

    // ── Pass ──────────────────────────────────────────────────────────────────
    if (passJustPressed && hasBall) {
      const teammate = this.nearestTeammate(cp, this.teamA);
      if (teammate) {
        this.possession.release(this.ball, time);
        const angle = Math.atan2(teammate.y - cp.y, teammate.x - cp.x);
        this.ball.applyKick(angle, PASS_SPEED);
        this.transferControl(teammate);
      }
    }

    // ── Switch ────────────────────────────────────────────────────────────────
    if (switchJustPressed) {
      const other = this.teamA.find(p => p !== cp);
      if (other) this.transferControl(other);
    }

    // ── Tackle ────────────────────────────────────────────────────────────────
    if (tackleJustPressed && !cp.isLunging) {
      const ballOwner = this.possession.owner;
      if (ballOwner && ballOwner !== cp) {
        const dist = Phaser.Math.Distance.Between(cp.x, cp.y, ballOwner.x, ballOwner.y);
        if (dist <= TACKLE_RANGE) {
          const popAngle = Math.atan2(ballOwner.y - cp.y, ballOwner.x - cp.x)
            + (Math.random() - 0.5) * 1.2;
          this.possession.steal(this.ball, popAngle, 240, time);
        } else {
          cp.startLunge();
        }
      } else {
        cp.startLunge();
      }
    }

    // ── AI field players (Team B) ─────────────────────────────────────────────
    this.aiControllers.forEach(ai =>
      ai.update(delta, time, this.ball, this.possession,
        (p) => this.aiShoot(p, time),
        (p) => this.aiPass(p, time),
      )
    );

    // ── Loose ball pickup ─────────────────────────────────────────────────────
    if (!this.possession.owner) {
      const allPlayers = [...this.teamA, ...this.teamB];
      this.possession.tryPickup(this.ball, allPlayers, time);

      // Auto-switch if Team B picks up — no switch needed (they're AI)
      // Auto-switch if Team A non-controlled picks up → transfer to them
      if (this.possession.owner && this.teamA.includes(this.possession.owner) && this.possession.owner !== cp) {
        this.transferControl(this.possession.owner);
      }
    }

    // ── GK updates ────────────────────────────────────────────────────────────
    const allFieldA = this.teamA.map(p => ({ x: p.x, y: p.y }));
    const allFieldB = this.teamB.map(p => ({ x: p.x, y: p.y }));
    this.gkA.update(delta, this.ball, allFieldB);
    this.gkB.update(delta, this.ball, allFieldA);

    // ── GK shot reaction ──────────────────────────────────────────────────────
    // (triggered by onGKCollide, not per-frame — see collider callback)

    // ── Sync ball position to owner ───────────────────────────────────────────
    this.possession.update(this.ball);

    // ── Update all players ────────────────────────────────────────────────────
    [...this.teamA, ...this.teamB].forEach(p => p.update(delta));

    this.prevButtons = { ...buttons };
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  private fireShot(player: Player, power: number, time: number) {
    this.possession.release(this.ball, time);
    const speed = KICK_SPEED_MIN + power * (KICK_SPEED_MAX - KICK_SPEED_MIN);
    this.ball.applyKick(player.facingAngle, speed);
    this.gkA.reactToShot(this.ball);
    this.gkB.reactToShot(this.ball);
  }

  private aiShoot(player: Player, time: number) {
    if (this.possession.owner !== player) return;
    this.possession.release(this.ball, time);
    this.ball.applyKick(player.facingAngle, AI_KICK_SPEED);
    this.gkA.reactToShot(this.ball);
    this.gkB.reactToShot(this.ball);
  }

  private aiPass(player: Player, time: number) {
    if (this.possession.owner !== player) return;
    const teammate = this.nearestTeammate(player, this.teamB);
    if (!teammate) return;
    this.possession.release(this.ball, time);
    const angle = Math.atan2(teammate.y - player.y, teammate.x - player.x);
    this.ball.applyKick(angle, PASS_SPEED);
  }

  private onGKCollide(side: 'left' | 'right') {
    const gk = side === 'left' ? this.gkA : this.gkB;
    const teammates = side === 'left'
      ? this.teamA.map(p => ({ sprite: p.sprite }))
      : this.teamB.map(p => ({ sprite: p.sprite }));
    // Small delay so physics collision resolves first
    this.time.delayedCall(80, () => {
      if (!this.possession.owner) {
        gk.distribute(teammates, this.ball);
      }
    });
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

    const stripeW = w / 10;
    for (let i = 0; i < 10; i++) {
      gfx.fillStyle(i % 2 === 0 ? 0x2d7a3a : 0x2a7035);
      gfx.fillRect(x + i * stripeW, y, stripeW, h);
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
    gfx.strokeRect(x,           cy - pbH / 2, pbW, pbH);
    gfx.strokeRect(x + w - pbW, cy - pbH / 2, pbW, pbH);
    gfx.strokeRect(x,           cy - gaH / 2, gaW, gaH);
    gfx.strokeRect(x + w - gaW, cy - gaH / 2, gaW, gaH);

    gfx.beginPath(); gfx.arc(x,     y,     cr, 0,           Math.PI/2);   gfx.strokePath();
    gfx.beginPath(); gfx.arc(x+w,   y,     cr, Math.PI/2,   Math.PI);     gfx.strokePath();
    gfx.beginPath(); gfx.arc(x+w,   y+h,   cr, Math.PI,     3*Math.PI/2); gfx.strokePath();
    gfx.beginPath(); gfx.arc(x,     y+h,   cr, 3*Math.PI/2, 2*Math.PI);   gfx.strokePath();

    // Goals
    for (const [gx, dir] of [[x, -1], [x + w, 1]] as [number, number][]) {
      gfx.fillStyle(0xffffff, 0.12);
      gfx.fillRect(gx + (dir < 0 ? -GOAL_DEPTH : 0), cy - GOAL_H/2, GOAL_DEPTH, GOAL_H);
      gfx.lineStyle(3, 0xffffff, 1);
      gfx.beginPath();
      gfx.moveTo(gx, cy - GOAL_H/2);
      gfx.lineTo(gx + dir * GOAL_DEPTH, cy - GOAL_H/2);
      gfx.lineTo(gx + dir * GOAL_DEPTH, cy + GOAL_H/2);
      gfx.lineTo(gx, cy + GOAL_H/2);
      gfx.strokePath();
    }

    gfx.setDepth(0);
  }
}
