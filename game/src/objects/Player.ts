import Phaser from 'phaser';
import { PLAYER_DRAG, PLAYER_SPEED, PITCH } from '../constants';
import type { Movement } from '../input/InputManager';

const RADIUS = 16;
const LUNGE_SPEED = 420;
const LUNGE_DURATION = 480; // ms

export class Player {
  readonly sprite: Phaser.Physics.Arcade.Image;
  facingAngle = 0; // radians, 0 = right

  isLunging = false;
  private lungeTimer = 0;
  private ballCooldownUntil = 0;

  private indicator: Phaser.GameObjects.Arc;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    color: number,
    isGK = false,
  ) {
    const key = `player_${color}${isGK ? '_gk' : ''}`;

    if (!scene.textures.exists(key)) {
      const gfx = scene.make.graphics({ add: false });
      gfx.fillStyle(color);
      gfx.fillCircle(RADIUS, RADIUS, RADIUS);
      // Shirt stripe
      gfx.fillStyle(0xffffff, 0.22);
      gfx.fillRect(RADIUS - 4, 5, 8, RADIUS * 2 - 10);
      // Border
      gfx.lineStyle(2, 0xffffff, 0.85);
      gfx.strokeCircle(RADIUS, RADIUS, RADIUS);
      if (isGK) {
        gfx.lineStyle(3, 0xffffff, 1);
        gfx.strokeCircle(RADIUS, RADIUS, RADIUS - 5);
      }
      gfx.generateTexture(key, RADIUS * 2, RADIUS * 2);
      gfx.destroy();
    }

    this.sprite = scene.physics.add.image(x, y, key);
    (this.sprite.body as Phaser.Physics.Arcade.Body).setCircle(RADIUS);
    this.sprite.setCollideWorldBounds(false); // clamped manually in update()
    this.sprite.setDrag(PLAYER_DRAG);
    this.sprite.setMaxVelocity(PLAYER_SPEED);
    this.sprite.setDepth(3);

    this.indicator = scene.add.arc(x, y, RADIUS + 6, 0, 360, false, color, 0);
    this.indicator.setStrokeStyle(3, color, 0.8);
    this.indicator.setDepth(1);
    this.indicator.setVisible(false);
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  setControlled(value: boolean) {
    this.indicator.setVisible(value);
  }

  move(movement: Movement) {
    if (this.isLunging) return;
    if (movement.x !== 0 || movement.y !== 0) {
      this.facingAngle = Math.atan2(movement.y, movement.x);
      this.sprite.setVelocity(movement.x * PLAYER_SPEED, movement.y * PLAYER_SPEED);
    }
  }

  faceToward(tx: number, ty: number) {
    this.facingAngle = Math.atan2(ty - this.y, tx - this.x);
  }

  setBallCooldown(time: number, duration = 450) {
    this.ballCooldownUntil = time + duration;
  }

  canPickupBall(time: number): boolean {
    return time > this.ballCooldownUntil;
  }

  startLunge() {
    this.isLunging = true;
    this.lungeTimer = LUNGE_DURATION;
    this.sprite.setVelocity(
      Math.cos(this.facingAngle) * LUNGE_SPEED,
      Math.sin(this.facingAngle) * LUNGE_SPEED,
    );
  }

  update(delta: number) {
    // Clamp to pitch boundaries
    this.sprite.x = Phaser.Math.Clamp(this.sprite.x, PITCH.x + RADIUS, PITCH.x + PITCH.w - RADIUS);
    this.sprite.y = Phaser.Math.Clamp(this.sprite.y, PITCH.y + RADIUS, PITCH.y + PITCH.h - RADIUS);

    this.indicator.setPosition(this.sprite.x, this.sprite.y);

    if (this.isLunging) {
      this.lungeTimer -= delta;
      if (this.lungeTimer <= 0) this.isLunging = false;
    }
  }
}
