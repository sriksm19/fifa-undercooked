import Phaser from 'phaser';
import { Ball } from '../objects/Ball';
import { Player } from '../objects/Player';
import { InputManager } from '../input/InputManager';
import { PossessionSystem } from '../systems/PossessionSystem';
import { PowerBar } from '../ui/PowerBar';
import {
  PITCH, GOAL_H, GOAL_DEPTH,
  COLOR_TEAM_A,
  KICK_SPEED_MIN, KICK_SPEED_MAX,
} from '../constants';

const PASS_SPEED = 520;
const TACKLE_RANGE = 46;

export class MatchScene extends Phaser.Scene {
  private ball!: Ball;
  private teamA: Player[] = [];
  private controlled!: Player;

  private possession!: PossessionSystem;
  private powerBar!: PowerBar;
  private input!: InputManager;

  private isCharging = false;
  private chargeStart = 0;
  private prevButtons = { pass: false, shoot: false, tackle: false, switch: false };

  constructor() { super('MatchScene'); }

  create() {
    this.physics.world.setBounds(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    this.drawPitch();

    this.ball = new Ball(this, PITCH.cx, PITCH.cy);

    // Phase 3: two Team A players for pass/possession testing
    const pA1 = new Player(this, PITCH.cx - 150, PITCH.cy,      COLOR_TEAM_A);
    const pA2 = new Player(this, PITCH.cx + 80,  PITCH.cy - 90, COLOR_TEAM_A);
    this.teamA = [pA1, pA2];

    this.controlled = pA1;
    pA1.setControlled(true);

    this.possession = new PossessionSystem();
    this.powerBar   = new PowerBar(this);
    this.input      = new InputManager(this);
  }

  update(time: number, delta: number) {
    const state   = this.input.getState();
    const { buttons } = state;

    const passJustPressed   = !this.prevButtons.pass   && buttons.pass;
    const shootJustReleased =  this.prevButtons.shoot  && !buttons.shoot;
    const tackleJustPressed = !this.prevButtons.tackle && buttons.tackle;
    const switchJustPressed = !this.prevButtons.switch && buttons.switch;

    const cp      = this.controlled;
    const hasBall = this.possession.owner === cp;

    // ── Movement ──────────────────────────────────────────────────────────────
    cp.move(state.movement);

    // Auto-face opponent goal when stationary with ball
    if (hasBall && state.movement.x === 0 && state.movement.y === 0) {
      cp.faceToward(PITCH.x + PITCH.w + GOAL_DEPTH, PITCH.cy);
    }

    // ── Shoot (hold → release) ────────────────────────────────────────────────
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
          this.possession.release(this.ball);
          const speed = KICK_SPEED_MIN + power * (KICK_SPEED_MAX - KICK_SPEED_MIN);
          this.ball.applyKick(cp.facingAngle, speed);
        }
      }
    } else if (!buttons.shoot) {
      this.powerBar.draw(0, 0, 0, false);
    }

    // ── Pass (immediate FIFA-style control transfer) ───────────────────────────
    if (passJustPressed && hasBall) {
      const teammate = this.nearestTeammate(cp, this.teamA);
      if (teammate) {
        this.possession.release(this.ball);
        const angle = Math.atan2(teammate.y - cp.y, teammate.x - cp.x);
        this.ball.applyKick(angle, PASS_SPEED);
        this.transferControl(teammate); // immediately — user moves receiver now
      }
    }

    // ── Switch player ─────────────────────────────────────────────────────────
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
          this.possession.steal(this.ball, popAngle);
        } else {
          cp.startLunge();
        }
      } else {
        cp.startLunge();
      }
    }

    // ── Loose ball pickup ─────────────────────────────────────────────────────
    if (!this.possession.owner) {
      this.possession.tryPickup(this.ball, this.teamA);
      // If teammate picks up loose ball and they're not controlled → auto-switch
      if (this.possession.owner && this.possession.owner !== cp) {
        this.transferControl(this.possession.owner);
      }
    }

    // ── Sync possessed ball position ──────────────────────────────────────────
    this.possession.update(this.ball);

    // ── Update all players ────────────────────────────────────────────────────
    this.teamA.forEach(p => p.update(delta));

    this.prevButtons = { ...buttons };
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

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

  // ── Pitch drawing ────────────────────────────────────────────────────────────

  private drawPitch() {
    const gfx = this.add.graphics();
    const { x, y, w, h, cx, cy } = PITCH;

    // Stands
    gfx.fillStyle(0x2a5a2a);
    gfx.fillRect(0, 0, 1000, 620);

    // Pitch stripes
    const stripeCount = 10;
    const stripeW = w / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      gfx.fillStyle(i % 2 === 0 ? 0x2d7a3a : 0x2a7035);
      gfx.fillRect(x + i * stripeW, y, stripeW, h);
    }

    gfx.lineStyle(2, 0xffffff, 0.9);

    // Border
    gfx.strokeRect(x, y, w, h);

    // Halfway line
    gfx.beginPath(); gfx.moveTo(cx, y); gfx.lineTo(cx, y + h); gfx.strokePath();

    // Centre circle & spot
    gfx.strokeCircle(cx, cy, 70);
    gfx.fillStyle(0xffffff, 0.9);
    gfx.fillCircle(cx, cy, 4);

    // Penalty spots
    gfx.fillCircle(x + 95, cy, 3);
    gfx.fillCircle(x + w - 95, cy, 3);

    // Penalty boxes
    const pbW = 110, pbH = 240;
    gfx.strokeRect(x,           cy - pbH / 2, pbW, pbH);
    gfx.strokeRect(x + w - pbW, cy - pbH / 2, pbW, pbH);

    // Goal areas
    const gaW = 50, gaH = 140;
    gfx.strokeRect(x,           cy - gaH / 2, gaW, gaH);
    gfx.strokeRect(x + w - gaW, cy - gaH / 2, gaW, gaH);

    // Corner arcs
    const cr = 16;
    gfx.beginPath(); gfx.arc(x,     y,     cr, 0,            Math.PI / 2); gfx.strokePath();
    gfx.beginPath(); gfx.arc(x + w, y,     cr, Math.PI / 2,  Math.PI);     gfx.strokePath();
    gfx.beginPath(); gfx.arc(x + w, y + h, cr, Math.PI,      3*Math.PI/2); gfx.strokePath();
    gfx.beginPath(); gfx.arc(x,     y + h, cr, 3*Math.PI/2,  2*Math.PI);   gfx.strokePath();

    // Left goal
    gfx.fillStyle(0xffffff, 0.12);
    gfx.fillRect(x - GOAL_DEPTH, cy - GOAL_H / 2, GOAL_DEPTH, GOAL_H);
    gfx.lineStyle(3, 0xffffff, 1);
    gfx.beginPath();
    gfx.moveTo(x, cy - GOAL_H / 2);
    gfx.lineTo(x - GOAL_DEPTH, cy - GOAL_H / 2);
    gfx.lineTo(x - GOAL_DEPTH, cy + GOAL_H / 2);
    gfx.lineTo(x, cy + GOAL_H / 2);
    gfx.strokePath();

    // Right goal
    gfx.fillStyle(0xffffff, 0.12);
    gfx.fillRect(x + w, cy - GOAL_H / 2, GOAL_DEPTH, GOAL_H);
    gfx.lineStyle(3, 0xffffff, 1);
    gfx.beginPath();
    gfx.moveTo(x + w, cy - GOAL_H / 2);
    gfx.lineTo(x + w + GOAL_DEPTH, cy - GOAL_H / 2);
    gfx.lineTo(x + w + GOAL_DEPTH, cy + GOAL_H / 2);
    gfx.lineTo(x + w, cy + GOAL_H / 2);
    gfx.strokePath();

    gfx.setDepth(0);
  }
}
