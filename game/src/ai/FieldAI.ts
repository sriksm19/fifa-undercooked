import Phaser from 'phaser';
import { PITCH, PLAYER_SPEED } from '../constants';
import type { Player } from '../objects/Player';
import type { Ball } from '../objects/Ball';
import type { PossessionSystem } from '../systems/PossessionSystem';

type AIState = 'chase' | 'attack' | 'defend';

const EVAL_INTERVAL = 500; // ms between state re-evaluations
const ATTACK_SHOOT_RANGE = 200; // px from opponent goal to auto-shoot
const PASS_PRESSURE_DIST = 65;  // px — if defender this close, pass

export class FieldAI {
  private state: AIState = 'chase';
  private evalTimer = 0;
  private shootTimer = 0;      // countdown before AI shoots
  private pendingShoot = false;

  constructor(
    private player: Player,
    private teamSide: 'left' | 'right', // which goal this team attacks toward
    private teammates: Player[],
    private opponents: Player[],
  ) {}

  update(
    delta: number,
    time: number,
    ball: Ball,
    possession: PossessionSystem,
    onShoot: (p: Player) => void,
    onPass: (p: Player) => void,
  ) {
    this.evalTimer -= delta;
    if (this.evalTimer <= 0) {
      this.evalTimer = EVAL_INTERVAL + Math.random() * 100;
      this.evaluateState(ball, possession);
    }

    const hasBall = possession.owner === this.player;
    const goalX = this.teamSide === 'right'
      ? PITCH.x + PITCH.w
      : PITCH.x;

    switch (this.state) {
      case 'chase':
        this.moveToward(ball.x, ball.y);
        break;

      case 'attack':
        if (hasBall) {
          // Check if pressured → pass
          const pressured = this.opponents.some(o =>
            Phaser.Math.Distance.Between(o.x, o.y, this.player.x, this.player.y) < PASS_PRESSURE_DIST
          );
          const distToGoal = Math.abs(this.player.x - goalX);

          if (pressured) {
            onPass(this.player);
          } else if (distToGoal < ATTACK_SHOOT_RANGE) {
            // Shoot after a short delay
            if (!this.pendingShoot) {
              this.pendingShoot = true;
              this.shootTimer = 600 + Math.random() * 400;
            }
            this.shootTimer -= delta;
            if (this.shootTimer <= 0) {
              this.pendingShoot = false;
              this.player.faceToward(goalX, PITCH.cy);
              onShoot(this.player);
            }
          } else {
            // Dribble toward goal
            this.moveToward(goalX, PITCH.cy + (Math.random() - 0.5) * 80);
          }
        } else {
          // Make a run into space ahead of ball
          const runX = this.teamSide === 'right'
            ? Math.min(ball.x + 140, PITCH.x + PITCH.w - 60)
            : Math.max(ball.x - 140, PITCH.x + 60);
          const runY = PITCH.cy + (Math.random() - 0.5) * 160;
          this.moveToward(runX, runY);
        }
        break;

      case 'defend':
        if (hasBall) {
          // Clear upfield
          this.player.faceToward(goalX, PITCH.cy);
          onShoot(this.player);
        } else {
          // Position between ball and own goal
          const ownGoalX = this.teamSide === 'right' ? PITCH.x : PITCH.x + PITCH.w;
          const midX = (ball.x + ownGoalX) / 2;
          const midY = (ball.y + PITCH.cy) / 2;
          this.moveToward(midX, midY);
        }
        break;
    }
  }

  private evaluateState(ball: Ball, possession: PossessionSystem) {
    const ownTeam = [this.player, ...this.teammates];
    const teamHasBall = ownTeam.some(p => possession.owner === p);
    const ballLoose = !possession.owner;

    const distToBall = Phaser.Math.Distance.Between(
      this.player.x, this.player.y, ball.x, ball.y
    );
    const isClosestToBall = ballLoose && ownTeam.every(p =>
      p === this.player ||
      Phaser.Math.Distance.Between(p.x, p.y, ball.x, ball.y) >= distToBall
    );

    if (ballLoose && isClosestToBall) {
      this.state = 'chase';
    } else if (teamHasBall) {
      this.state = 'attack';
    } else {
      this.state = 'defend';
    }
  }

  private moveToward(tx: number, ty: number) {
    const dx = tx - this.player.x;
    const dy = ty - this.player.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 8) {
      this.player.sprite.setVelocity(0, 0);
      return;
    }
    this.player.faceToward(tx, ty);
    this.player.sprite.setVelocity(
      (dx / len) * PLAYER_SPEED * 0.85,
      (dy / len) * PLAYER_SPEED * 0.85,
    );
  }
}
