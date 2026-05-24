import Phaser from 'phaser';
import type { Ball } from '../objects/Ball';
import type { Player } from '../objects/Player';

const PICKUP_RADIUS = 36;
const ATTACH_DIST = 26; // how far ahead of player the ball sits

export class PossessionSystem {
  owner: Player | null = null;

  // Try to give the ball to the first player close enough (if ball is loose)
  tryPickup(ball: Ball, players: Player[]) {
    if (this.owner) return;
    for (const p of players) {
      if (p.isLunging) continue;
      const dist = Phaser.Math.Distance.Between(p.x, p.y, ball.x, ball.y);
      if (dist < PICKUP_RADIUS) {
        this.owner = p;
        (ball.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
        return;
      }
    }
  }

  // Called every frame — keeps ball glued to owner's feet
  update(ball: Ball) {
    if (!this.owner) return;
    const angle = this.owner.facingAngle;
    ball.sprite.setPosition(
      this.owner.x + Math.cos(angle) * ATTACH_DIST,
      this.owner.y + Math.sin(angle) * ATTACH_DIST,
    );
  }

  // Drop ball in place (before a kick/pass)
  release(ball: Ball) {
    this.owner = null;
    const body = ball.sprite.body as Phaser.Physics.Arcade.Body;
    body.enable = true;
  }

  // Steal — pop ball away at a given angle (tackle)
  steal(ball: Ball, angle: number, speed = 240) {
    this.owner = null;
    const body = ball.sprite.body as Phaser.Physics.Arcade.Body;
    body.enable = true;
    ball.applyKick(angle, speed);
  }
}
