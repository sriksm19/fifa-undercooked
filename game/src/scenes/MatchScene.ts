import Phaser from 'phaser';
import { Ball } from '../objects/Ball';
import { Player } from '../objects/Player';
import { InputManager } from '../input/InputManager';
import {
  PITCH, GOAL_H, GOAL_DEPTH,
  COLOR_TEAM_A, COLOR_TEAM_B, COLOR_GK,
} from '../constants';

export class MatchScene extends Phaser.Scene {
  private ball!: Ball;
  private playerA!: Player;   // controlled (Team A)
  private input!: InputManager;

  constructor() { super('MatchScene'); }

  create() {
    // World bounds = pitch area (ball/players stay inside)
    this.physics.world.setBounds(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

    this.drawPitch();

    this.ball = new Ball(this, PITCH.cx, PITCH.cy);

    // Single keyboard player for Phase 2
    this.playerA = new Player(this, PITCH.cx - 120, PITCH.cy, COLOR_TEAM_A);
    this.playerA.setControlled(true);

    this.input = new InputManager(this);

    // Ball vs player — collision so ball gets pushed
    this.physics.add.collider(this.ball.sprite, this.playerA.sprite);
  }

  update() {
    const state = this.input.getState();
    this.playerA.move(state.movement);
    this.playerA.update();
  }

  // ── Pitch drawing ───────────────────────────────────────────────────────────

  private drawPitch() {
    const gfx = this.add.graphics();
    const { x, y, w, h, cx, cy } = PITCH;

    // Outer border fill (stands colour)
    gfx.fillStyle(0x2a5a2a);
    gfx.fillRect(0, 0, 1000, 620);

    // Pitch stripes
    const stripeCount = 10;
    const stripeW = w / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      gfx.fillStyle(i % 2 === 0 ? 0x2d7a3a : 0x2a7035);
      gfx.fillRect(x + i * stripeW, y, stripeW, h);
    }

    // ── White markings ──────────────────────────────────────────────────────

    gfx.lineStyle(2, 0xffffff, 0.9);

    // Pitch border
    gfx.strokeRect(x, y, w, h);

    // Halfway line
    gfx.beginPath();
    gfx.moveTo(cx, y);
    gfx.lineTo(cx, y + h);
    gfx.strokePath();

    // Centre circle (r = 70)
    gfx.strokeCircle(cx, cy, 70);

    // Centre spot
    gfx.fillStyle(0xffffff, 0.9);
    gfx.fillCircle(cx, cy, 4);

    // Penalty spots
    gfx.fillCircle(x + 95, cy, 3);
    gfx.fillCircle(x + w - 95, cy, 3);

    // Left penalty box  (110w × 240h)
    const pbW = 110, pbH = 240;
    gfx.strokeRect(x, cy - pbH / 2, pbW, pbH);

    // Right penalty box
    gfx.strokeRect(x + w - pbW, cy - pbH / 2, pbW, pbH);

    // Left goal area (50w × 140h)
    const gaW = 50, gaH = 140;
    gfx.strokeRect(x, cy - gaH / 2, gaW, gaH);

    // Right goal area
    gfx.strokeRect(x + w - gaW, cy - gaH / 2, gaW, gaH);

    // Corner arcs (r = 16)
    const cr = 16;
    gfx.beginPath(); gfx.arc(x,     y,     cr, 0,           Math.PI / 2); gfx.strokePath();
    gfx.beginPath(); gfx.arc(x + w, y,     cr, Math.PI / 2, Math.PI);     gfx.strokePath();
    gfx.beginPath(); gfx.arc(x + w, y + h, cr, Math.PI,     3*Math.PI/2); gfx.strokePath();
    gfx.beginPath(); gfx.arc(x,     y + h, cr, 3*Math.PI/2, 2*Math.PI);   gfx.strokePath();

    // ── Goals ───────────────────────────────────────────────────────────────

    // Left goal fill
    gfx.fillStyle(0xffffff, 0.12);
    gfx.fillRect(x - GOAL_DEPTH, cy - GOAL_H / 2, GOAL_DEPTH, GOAL_H);
    gfx.lineStyle(3, 0xffffff, 1);
    // Left goal frame (3 sides — open toward pitch)
    gfx.beginPath();
    gfx.moveTo(x, cy - GOAL_H / 2);
    gfx.lineTo(x - GOAL_DEPTH, cy - GOAL_H / 2);
    gfx.lineTo(x - GOAL_DEPTH, cy + GOAL_H / 2);
    gfx.lineTo(x, cy + GOAL_H / 2);
    gfx.strokePath();

    // Right goal fill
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
