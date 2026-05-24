import Phaser from 'phaser';
import { PITCH, GOAL_H, GOAL_DEPTH, COLOR_GK } from '../constants';
import type { Ball } from './Ball';

const RADIUS = 16;
const SLIDE_SPEED = 180;
const DIVE_SPEED = 500;
const DIVE_LOCK = 600;    // ms locked after dive
const RUSH_DISTANCE = 160; // max px off line in 1v1

export type GKSide = 'left' | 'right';

export class Goalkeeper {
  readonly sprite: Phaser.Physics.Arcade.Image;
  private side: GKSide;
  private lineX: number;   // x position of the goal line
  private centerY: number;

  private isDiving = false;
  private diveTimer = 0;
  private diveTargetY = 0;
  private isRushing = false;

  constructor(scene: Phaser.Scene, side: GKSide) {
    this.side = side;
    this.lineX   = side === 'left' ? PITCH.x + 18 : PITCH.x + PITCH.w - 18;
    this.centerY = PITCH.cy;

    const key = `gk_${side}`;
    if (!scene.textures.exists(key)) {
      const gfx = scene.make.graphics({ add: false });
      gfx.fillStyle(COLOR_GK);
      gfx.fillCircle(RADIUS, RADIUS, RADIUS);
      gfx.lineStyle(3, 0xffffff, 1);
      gfx.strokeCircle(RADIUS, RADIUS, RADIUS);
      gfx.lineStyle(2, 0x000000, 0.4);
      gfx.strokeCircle(RADIUS, RADIUS, RADIUS - 5);
      gfx.generateTexture(key, RADIUS * 2, RADIUS * 2);
      gfx.destroy();
    }

    this.sprite = scene.physics.add.image(this.lineX, this.centerY, key);
    (this.sprite.body as Phaser.Physics.Arcade.Body).setCircle(RADIUS);
    this.sprite.setCollideWorldBounds(true);
    this.sprite.setImmovable(true);
    this.sprite.setDepth(3);
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  update(delta: number, ball: Ball, attackers: { x: number; y: number }[]) {
    if (this.isDiving) {
      this.diveTimer -= delta;
      const reachedTarget = Math.abs(this.sprite.y - this.diveTargetY) < 6
                         && Math.abs(this.sprite.x - this.lineX) < 6;
      if (this.diveTimer <= 0 || reachedTarget) {
        this.isDiving = false;
        this.sprite.setVelocity(0, 0);
        this.sprite.setX(this.lineX);
      }
      return;
    }

    // Rush when ball + attacker enter own defensive third (45% of pitch from own goal)
    const zoneLeft  = this.side === 'left'  ? PITCH.x                    : PITCH.x + PITCH.w * 0.55;
    const zoneRight = this.side === 'left'  ? PITCH.x + PITCH.w * 0.45   : PITCH.x + PITCH.w;
    const penBoxLeft  = this.side === 'left'  ? PITCH.x        : PITCH.x + PITCH.w - 110;
    const penBoxRight = this.side === 'left'  ? PITCH.x + 110  : PITCH.x + PITCH.w;
    const ballInZone    = ball.x > zoneLeft && ball.x < zoneRight;
    const attackerInBox = attackers.some(a => a.x > penBoxLeft && a.x < penBoxRight);

    this.isRushing = ballInZone && attackerInBox;

    const targetX = this.isRushing
      ? Phaser.Math.Clamp(ball.x, this.lineX - RUSH_DISTANCE, this.lineX + RUSH_DISTANCE)
      : this.lineX;

    // Clamp to goal-line x (only slide left/right for non-rushing)
    const targetY = Phaser.Math.Clamp(ball.y, this.centerY - GOAL_H / 2 + RADIUS, this.centerY + GOAL_H / 2 - RADIUS);

    const dx = targetX - this.sprite.x;
    const dy = targetY - this.sprite.y;
    const len = Math.sqrt(dx * dx + dy * dy);

    if (len > 4) {
      this.sprite.setVelocity((dx / len) * SLIDE_SPEED, (dy / len) * SLIDE_SPEED);
    } else {
      this.sprite.setVelocity(0, 0);
    }
  }

  // Called when a shot is fired — GK dives to intercept trajectory
  reactToShot(ball: Ball) {
    if (this.isDiving) return;

    // Only react if ball is heading toward this goal
    const body = ball.sprite.body as Phaser.Physics.Arcade.Body;
    const heading = this.side === 'left' ? body.velocity.x < -50 : body.velocity.x > 50;
    if (!heading) return;

    // Predict where ball will cross goal line x
    if (Math.abs(body.velocity.x) < 1) return;
    const t = (this.lineX - ball.x) / body.velocity.x;
    if (t < 0 || t > 3) return; // not heading here or too far

    const predictedY = ball.y + body.velocity.y * t;
    const clamped = Phaser.Math.Clamp(predictedY, this.centerY - GOAL_H / 2, this.centerY + GOAL_H / 2);

    this.isDiving = true;
    this.diveTimer = DIVE_LOCK;
    this.diveTargetY = clamped;

    const dy = clamped - this.sprite.y;
    const dx = this.lineX - this.sprite.x;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    this.sprite.setVelocity((dx / len) * DIVE_SPEED, (dy / len) * DIVE_SPEED);
  }

  distribute(teammates: { sprite: Phaser.Physics.Arcade.Image }[], ball: Ball) {
    if (!teammates.length) return;
    // Throw to nearest teammate
    let nearest = teammates[0];
    let minDist = Phaser.Math.Distance.Between(this.x, this.y, nearest.sprite.x, nearest.sprite.y);
    for (const t of teammates.slice(1)) {
      const d = Phaser.Math.Distance.Between(this.x, this.y, t.sprite.x, t.sprite.y);
      if (d < minDist) { minDist = d; nearest = t; }
    }
    const angle = Math.atan2(nearest.sprite.y - this.y, nearest.sprite.x - this.x);
    ball.applyKick(angle, 420);
  }
}
