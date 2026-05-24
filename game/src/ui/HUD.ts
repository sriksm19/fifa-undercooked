import Phaser from 'phaser';

export class HUD {
  private scoreText: Phaser.GameObjects.Text;
  private timerText: Phaser.GameObjects.Text;
  private msgText:   Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    // Background bar
    scene.add.rectangle(500, 0, 1000, 38, 0x000000, 0.6).setOrigin(0.5, 0).setDepth(29);

    scene.add.text(100, 8,  '▶ TEAM A', { fontSize: '13px', fontFamily: 'monospace', color: '#90caf9', fontStyle: 'bold' })
      .setOrigin(0.5, 0).setDepth(30);
    scene.add.text(900, 8, 'TEAM B ◀', { fontSize: '13px', fontFamily: 'monospace', color: '#ef9a9a', fontStyle: 'bold' })
      .setOrigin(0.5, 0).setDepth(30);

    this.scoreText = scene.add.text(500, 5, '0  –  0', {
      fontSize: '20px', fontFamily: 'monospace', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5, 0).setDepth(30);

    this.timerText = scene.add.text(500, 25, '3:00', {
      fontSize: '11px', fontFamily: 'monospace', color: '#cccccc',
    }).setOrigin(0.5, 0).setDepth(30);

    this.msgText = scene.add.text(500, 300, '', {
      fontSize: '54px', fontFamily: 'monospace', color: '#ffeb3b', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 6,
    }).setOrigin(0.5, 0.5).setDepth(50).setAlpha(0);
  }

  setScore(a: number, b: number) {
    this.scoreText.setText(`${a}  –  ${b}`);
  }

  setTimer(secs: number) {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    this.timerText.setText(`${m}:${s.toString().padStart(2, '0')}`);
  }

  showMsg(text: string) {
    this.msgText.setText(text).setAlpha(1);
  }

  hideMsg() {
    this.msgText.setAlpha(0);
  }
}
