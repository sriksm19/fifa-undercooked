import Phaser from 'phaser';

export interface Movement { x: number; y: number; }
export interface ButtonState {
  pass: boolean;
  shoot: boolean;
  tackle: boolean;
  switch: boolean;
}

export interface ControllerState {
  movement: Movement;
  buttons: ButtonState;
}

export class InputManager {
  private moveKeys: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };
  private keys: {
    pass: Phaser.Input.Keyboard.Key;
    shoot: Phaser.Input.Keyboard.Key;
    tackle: Phaser.Input.Keyboard.Key;
    switch: Phaser.Input.Keyboard.Key;
  };

  private remoteState: ControllerState = {
    movement: { x: 0, y: 0 },
    buttons: { pass: false, shoot: false, tackle: false, switch: false },
  };

  private useRemote = false;

  constructor(scene: Phaser.Scene, side: 'A' | 'B' = 'A') {
    const kb = scene.input.keyboard!;
    const KC = Phaser.Input.Keyboard.KeyCodes;

    if (side === 'A') {
      // Team A: Arrow keys movement, WASD actions
      const cursors = kb.createCursorKeys();
      this.moveKeys = { up: cursors.up, down: cursors.down, left: cursors.left, right: cursors.right };
      const w = kb.addKey(KC.W), s = kb.addKey(KC.S), a = kb.addKey(KC.A), d = kb.addKey(KC.D);
      this.keys = { pass: s, shoot: d, tackle: a, switch: w };
    } else {
      // Team B keyboard: IJKL movement, U=pass O=shoot P=tackle Y=switch
      this.moveKeys = {
        up:    kb.addKey(KC.I),
        down:  kb.addKey(KC.K),
        left:  kb.addKey(KC.J),
        right: kb.addKey(KC.L),
      };
      this.keys = {
        pass:   kb.addKey(KC.U),
        shoot:  kb.addKey(KC.O),
        tackle: kb.addKey(KC.P),
        switch: kb.addKey(KC.Y),
      };
    }
  }

  applyRemoteInput(data: { joystick: { angle: number; force: number }; buttons: ButtonState }) {
    this.useRemote = true;
    const { angle, force } = data.joystick;
    if (force > 0.1) {
      const rad = (angle * Math.PI) / 180;
      this.remoteState.movement.x = Math.cos(rad) * force;
      this.remoteState.movement.y = -Math.sin(rad) * force; // nipplejs y is inverted
    } else {
      this.remoteState.movement = { x: 0, y: 0 };
    }
    this.remoteState.buttons = { ...data.buttons };
  }

  getState(): ControllerState {
    if (this.useRemote) return this.remoteState;
    return {
      movement: this.getKeyboardMovement(),
      buttons: {
        pass:   this.keys.pass.isDown,
        shoot:  this.keys.shoot.isDown,
        tackle: this.keys.tackle.isDown,
        switch: this.keys.switch.isDown,
      },
    };
  }

  private getKeyboardMovement(): Movement {
    let x = 0, y = 0;
    if (this.moveKeys.left.isDown)  x = -1;
    if (this.moveKeys.right.isDown) x =  1;
    if (this.moveKeys.up.isDown)    y = -1;
    if (this.moveKeys.down.isDown)  y =  1;
    if (x !== 0 && y !== 0) { x *= 0.707; y *= 0.707; }
    return { x, y };
  }
}
