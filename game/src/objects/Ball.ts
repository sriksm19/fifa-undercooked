import Phaser from 'phaser';
import { BALL_BOUNCE, BALL_DRAG, BALL_MAX_SPEED } from '../constants';

const RADIUS = 10;
const TEXTURE_KEY = 'ball';

export class Ball {
  readonly sprite: Phaser.Physics.Arcade.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    if (!scene.textures.exists(TEXTURE_KEY)) {
      const gfx = scene.make.graphics({ add: false });
      // Shadow
      gfx.fillStyle(0x000000, 0.3);
      gfx.fillCircle(RADIUS + 2, RADIUS + 2, RADIUS);
      // Ball
      gfx.fillStyle(0xffffff);
      gfx.fillCircle(RADIUS, RADIUS, RADIUS);
      // Panel markings
      gfx.fillStyle(0x333333);
      gfx.fillCircle(RADIUS, RADIUS - 4, 3);
      gfx.fillCircle(RADIUS - 4, RADIUS + 3, 2);
      gfx.fillCircle(RADIUS + 4, RADIUS + 3, 2);
      gfx.generateTexture(TEXTURE_KEY, RADIUS * 2 + 4, RADIUS * 2 + 4);
      gfx.destroy();
    }

    this.sprite = scene.physics.add.image(x, y, TEXTURE_KEY);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setCircle(RADIUS);
    this.sprite.setCollideWorldBounds(false); // bounds handled manually in MatchScene
    this.sprite.setDrag(BALL_DRAG);
    this.sprite.setMaxVelocity(BALL_MAX_SPEED);
    this.sprite.setDepth(2);
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  applyKick(angle: number, speed: number) {
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    this.sprite.setVelocity(vx, vy);
  }
}
