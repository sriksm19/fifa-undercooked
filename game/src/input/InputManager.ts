import Phaser from 'phaser';

export interface Movement { x: number; y: number; }
export interface ButtonState {
  pass: boolean;
  shoot: boolean;
  tackle: boolean;
  switch: boolean;
}

// Raw input state — written by keyboard or socket.io, read by game logic
export interface ControllerState {
  movement: Movement;
  buttons: ButtonState;
}

export class InputManager {
  private cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd: {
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

  // Remote state written by socket.io (phone controller)
  private remoteState: ControllerState = {
    movement: { x: 0, y: 0 },
    buttons: { pass: false, shoot: false, tackle: false, switch: false },
  };

  private useRemote = false;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.wasd = {
      up:    kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down:  kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      left:  kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    this.keys = {
      pass:   kb.addKey(Phaser.Input.Keyboard.KeyCodes.F),
      shoot:  kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      tackle: kb.addKey(Phaser.Input.Keyboard.KeyCodes.G),
      switch: kb.addKey(Phaser.Input.Keyboard.KeyCodes.TAB),
    };
  }

  // Called by socket.io when phone sends input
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
    if (this.cursors.left.isDown  || this.wasd.left.isDown)  x = -1;
    if (this.cursors.right.isDown || this.wasd.right.isDown) x =  1;
    if (this.cursors.up.isDown    || this.wasd.up.isDown)    y = -1;
    if (this.cursors.down.isDown  || this.wasd.down.isDown)  y =  1;
    // Normalize diagonal
    if (x !== 0 && y !== 0) { x *= 0.707; y *= 0.707; }
    return { x, y };
  }
}
