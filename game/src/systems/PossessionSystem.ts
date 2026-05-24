import Phaser from 'phaser';
import type { Ball } from '../objects/Ball';
import type { Player } from '../objects/Player';

const PICKUP_RADIUS = 36;
const ATTACH_DIST = 26;

export class PossessionSystem {
  owner: Player | null = null;

  tryPickup(ball: Ball, players: Player[], time: number) {
    if (this.owner) return;
    for (const p of players) {
      if (p.isLunging || !p.canPickupBall(time)) continue;
      const dist = Phaser.Math.Distance.Between(p.x, p.y, ball.x, ball.y);
      if (dist < PICKUP_RADIUS) {
        this.owner = p;
        (ball.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
        return;
      }
    }
  }

  update(ball: Ball) {
    if (!this.owner) return;
    const angle = this.owner.facingAngle;
    ball.sprite.setPosition(
      this.owner.x + Math.cos(angle) * ATTACH_DIST,
      this.owner.y + Math.sin(angle) * ATTACH_DIST,
    );
  }

  release(ball: Ball, time: number) {
    if (this.owner) this.owner.setBallCooldown(time);
    this.owner = null;
    (ball.sprite.body as Phaser.Physics.Arcade.Body).enable = true;
  }

  steal(ball: Ball, angle: number, speed: number, time: number) {
    // Tackled player gets a longer cooldown; tackler gets a short one
    if (this.owner) this.owner.setBallCooldown(time, 700);
    this.owner = null;
    const body = ball.sprite.body as Phaser.Physics.Arcade.Body;
    body.enable = true;
    ball.applyKick(angle, speed);
  }
}
