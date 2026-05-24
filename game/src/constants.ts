// Canvas
export const CANVAS_W = 1000;
export const CANVAS_H = 620;

// Pitch boundaries (inside the canvas)
export const PITCH = {
  x: 60,
  y: 50,
  w: 880,
  h: 520,
  get cx() { return this.x + this.w / 2; },
  get cy() { return this.y + this.h / 2; },
  get right() { return this.x + this.w; },
  get bottom() { return this.y + this.h; },
};

// Goals
export const GOAL_DEPTH = 22;
export const GOAL_H = 130;

// Physics
export const PLAYER_SPEED = 220;
export const BALL_DRAG = 280;
export const PLAYER_DRAG = 900;
export const BALL_BOUNCE = 0.5;
export const BALL_MAX_SPEED = 700;
export const KICK_SPEED_MIN = 300;
export const KICK_SPEED_MAX = 700;

// Colors
export const COLOR_TEAM_A = 0x1565c0;   // blue
export const COLOR_TEAM_B = 0xb71c1c;   // red
export const COLOR_BALL = 0xffffff;
export const COLOR_GK = 0xf9a825;       // yellow
