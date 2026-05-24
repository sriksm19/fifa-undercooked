import Phaser from 'phaser';
import { PLAYER_DRAG, PLAYER_SPEED } from '../constants';
import type { Movement } from '../input/InputManager';

const RADIUS = 16;

export class Player {
  readonly sprite: Phaser.Physics.Arcade.Image;
  // Direction player is facing (radians). 0 = right.
  facingAngle = 0;

  // Indicator ring shown under controlled player
  private indicator: Phaser.GameObjects.Arc;
  private _isControlled = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    color: number,
    isGK = false
  ) {
    const key = `player_${color}${isGK ? '_gk' : ''}`;

    if (!scene.textures.exists(key)) {
      const gfx = scene.make.graphics({ add: false });
      // Body
      gfx.fillStyle(color);
      gfx.fillCircle(RADIUS, RADIUS, RADIUS);
      // Jersey stripe
      gfx.fillStyle(0xffffff, 0.25);
      gfx.fillRect(RADIUS - 4, 4, 8, RADIUS * 2 - 8);
      // Border
      gfx.lineStyle(2, 0xffffff, 0.8);
      gfx.strokeCircle(RADIUS, RADIUS, RADIUS);
      // GK indicator band
      if (isGK) {
        gfx.lineStyle(3, 0xffffff, 1);
        gfx.strokeCircle(RADIUS, RADIUS, RADIUS - 4);
      }
      gfx.generateTexture(key, RADIUS * 2, RADIUS * 2);
      gfx.destroy();
    }

    this.sprite = scene.physics.add.image(x, y, key);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setCircle(RADIUS);
    this.sprite.setCollideWorldBounds(true);
    this.sprite.setDrag(PLAYER_DRAG);
    this.sprite.setMaxVelocity(PLAYER_SPEED);
    this.sprite.setDepth(3);

    // Control indicator ring (below player)
    this.indicator = scene.add.arc(x, y, RADIUS + 5, 0, 360, false, color, 0);
    this.indicator.setStrokeStyle(3, color, 0.85);
    this.indicator.setDepth(1);
    this.indicator.setVisible(false);
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  setControlled(value: boolean) {
    this._isControlled = value;
    this.indicator.setVisible(value);
  }

  move(movement: Movement) {
    if (movement.x !== 0 || movement.y !== 0) {
      this.facingAngle = Math.atan2(movement.y, movement.x);
      this.sprite.setVelocity(movement.x * PLAYER_SPEED, movement.y * PLAYER_SPEED);
    }
  }

  faceToward(tx: number, ty: number) {
    this.facingAngle = Math.atan2(ty - this.y, tx - this.x);
  }

  update() {
    // Keep indicator tracking player position
    this.indicator.setPosition(this.sprite.x, this.sprite.y);
  }
}
