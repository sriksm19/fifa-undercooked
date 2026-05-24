import Phaser from 'phaser';

export class PauseScene extends Phaser.Scene {
  constructor() { super({ key: 'PauseScene', active: false }); }

  create() {
    // Dim overlay
    this.add.rectangle(500, 310, 1000, 620, 0x000000, 0.6).setDepth(60);

    this.add.text(500, 220, 'PAUSED', {
      fontSize: '40px', fontFamily: 'monospace', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(61);

    this.makeButton(500, 310, 'Restart Match', () => {
      this.scene.stop('PauseScene');
      this.scene.get('MatchScene').scene.restart();
    });

    this.makeButton(500, 380, 'Back to Lobby', () => {
      this.scene.stop('PauseScene');
      this.scene.stop('MatchScene');
      window.location.href = import.meta.env.DEV
        ? `${window.location.protocol}//${window.location.hostname}:5173`
        : '/';
    });

    this.makeButton(500, 450, 'Resume  (ESC)', () => this.resume());

    this.input.keyboard!.once('keydown-ESC', () => this.resume());
  }

  private resume() {
    this.scene.stop('PauseScene');
    this.scene.resume('MatchScene');
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void) {
    const bg = this.add.rectangle(x, y, 260, 44, 0x1b5e20).setDepth(61).setInteractive({ useHandCursor: true });
    const text = this.add.text(x, y, label, {
      fontSize: '16px', fontFamily: 'monospace', color: '#e8f5e9',
    }).setOrigin(0.5).setDepth(62);

    bg.on('pointerover',  () => bg.setFillStyle(0x2e7d32));
    bg.on('pointerout',   () => bg.setFillStyle(0x1b5e20));
    bg.on('pointerdown',  onClick);
    text.setInteractive().on('pointerdown', onClick);
  }
}
