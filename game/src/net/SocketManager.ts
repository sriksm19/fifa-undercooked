import { io, Socket } from 'socket.io-client';
import type { InputManager } from '../input/InputManager';

// Connects the Phaser game to the Express/Socket.io server.
// Receives phone controller input and forwards it to the InputManager.

export class SocketManager {
  private socket: Socket;

  constructor(
    private inputA: InputManager,
    private inputB: InputManager | null = null,
    private onPause?: () => void,
  ) {
    // In dev, Vite proxies /socket.io → localhost:3000
    this.socket = io({ path: '/socket.io' });

    this.socket.on('connect', () => {
      console.log('[socket] game connected:', this.socket.id);
      this.socket.emit('joinLobby', { isGame: true });
    });

    this.socket.on('controllerInput', (data: {
      team: 'A' | 'B';
      pause?: boolean;
      joystick: { angle: number; force: number };
      buttons: { pass: boolean; shoot: boolean; tackle: boolean; switch: boolean };
    }) => {
      if (data.pause) { this.onPause?.(); return; }
      if (data.team === 'A') this.inputA.applyRemoteInput(data);
      else if (data.team === 'B' && this.inputB) this.inputB.applyRemoteInput(data);
    });

    this.socket.on('disconnect', () => {
      console.log('[socket] game disconnected');
    });
  }

  destroy() {
    this.socket.disconnect();
  }
}
