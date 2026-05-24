import Phaser from 'phaser';

const BAR_W = 44;
const BAR_H = 7;
const BAR_Y_OFFSET = -38;

export class PowerBar {
  private gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(20);
  }

  draw(x: number, y: number, power: number, visible: boolean) {
    this.gfx.clear();
    if (!visible) return;

    const bx = x - BAR_W / 2;
    const by = y + BAR_Y_OFFSET;

    // Background
    this.gfx.fillStyle(0x000000, 0.65);
    this.gfx.fillRoundedRect(bx - 1, by - 1, BAR_W + 2, BAR_H + 2, 3);

    // Fill colour: green → yellow → red
    const color =
      power < 0.33 ? 0x4caf50 :
      power < 0.67 ? 0xffc107 :
                     0xf44336;

    this.gfx.fillStyle(color);
    this.gfx.fillRoundedRect(bx, by, BAR_W * power, BAR_H, 2);
  }
}
