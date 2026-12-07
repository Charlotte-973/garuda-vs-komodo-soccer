// input.js — keyboard and mouse, with one-frame action consumption so a pass
// or a shot fires exactly once per press. The canvas is fixed at 1280x720 and
// scaled by CSS, so mouse coordinates are mapped back into canvas space.
import { CANVAS_W, CANVAS_H } from './pitch.js';

const MOVE_KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

export class Input {
  constructor(canvas, onFirstGesture) {
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since the last frame was consumed
    this.mouseX = CANVAS_W / 2;
    this.mouseY = CANVAS_H / 2;
    this.mouseCanvasX = CANVAS_W / 2;
    this.mouseCanvasY = CANVAS_H / 2;
    this.clickQueued = false;
    this.test = null; // injected by the self-test: { up, down, left, right, sprint }
    this._onFirstGesture = onFirstGesture;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.keys.add(e.code);
        this.pressed.add(e.code);
      }
      if (this._onFirstGesture) this._onFirstGesture();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.mouseCanvasX = ((e.clientX - r.left) / r.width) * CANVAS_W;
      this.mouseCanvasY = ((e.clientY - r.top) / r.height) * CANVAS_H;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseCanvasX = ((e.clientX - r.left) / r.width) * CANVAS_W;
      this.mouseCanvasY = ((e.clientY - r.top) / r.height) * CANVAS_H;
      this.clickQueued = true;
      if (this._onFirstGesture) this._onFirstGesture();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Movement direction from WASD / arrows, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    const dirs = this.test || null;
    if (dirs) {
      if (dirs.up) y -= 1;
      if (dirs.down) y += 1;
      if (dirs.left) x -= 1;
      if (dirs.right) x += 1;
    } else {
      for (const [code, dir] of Object.entries(MOVE_KEYS)) {
        if (this.keys.has(code)) {
          if (dir === 'up') y -= 1;
          if (dir === 'down') y += 1;
          if (dir === 'left') x -= 1;
          if (dir === 'right') x += 1;
        }
      }
    }
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  get sprint() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || !!(this.test && this.test.sprint);
  }

  /** True once per press of Space (pass) or KeyX / Shift+Space (shoot). */
  consume(action) {
    if (action === 'pass') {
      if (this.pressed.has('Space') && !this.keys.has('ShiftLeft') && !this.keys.has('ShiftRight')) {
        this.pressed.delete('Space');
        return true;
      }
      return false;
    }
    if (action === 'shoot') {
      if (this.pressed.has('KeyX')) {
        this.pressed.delete('KeyX');
        return true;
      }
      if (this.pressed.has('Space') && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'))) {
        this.pressed.delete('Space');
        return true;
      }
      return false;
    }
    return false;
  }

  /** True once per click; the caller reads mouseCanvasX/Y for the aim. */
  consumeClick() {
    if (this.clickQueued) {
      this.clickQueued = false;
      return true;
    }
    return false;
  }

  /** True once per press of the given code (R to restart, M to mute, P to pause). */
  consumeKey(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  /** Drop this frame's presses so a held key never double-fires. */
  endFrame() {
    this.pressed.clear();
  }
}
