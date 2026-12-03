// Keyboard + mouse input. Keys are tracked as a live set so the game can
// read held keys each fixed step; clicks are queued with their canvas
// coordinates for menu hit-testing.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, consumed by the game each frame
    this.clicks = [];
    this.mouseX = 0;
    this.mouseY = 0;
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * 1280;
      this.mouseY = ((e.clientY - r.top) / r.height) * 720;
    });
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect();
      this.clicks.push({
        x: ((e.clientX - r.left) / r.width) * 1280,
        y: ((e.clientY - r.top) / r.height) * 720,
      });
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  endFrame() {
    this.pressed.clear();
    this.clicks.length = 0;
  }

  // Racing input for one fixed step, from the live key set.
  raceInput() {
    const steer =
      (this.down('ArrowLeft', 'a') ? -1 : 0) + (this.down('ArrowRight', 'd') ? 1 : 0);
    const throttle = this.down('ArrowUp', 'w') ? 1 : 0;
    const brake = this.down('ArrowDown', 's');
    const boost = this.down(' ');
    return { steer, throttle, brake, boost, drift: false };
  }
}
