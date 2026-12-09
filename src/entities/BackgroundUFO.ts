import Phaser from 'phaser';
import { COLORS, VIEW, GAME_CONSTANTS } from '../config/GameConfig';

/**
 * Comic flying saucer in the night sky. Flies a curved path, hovers for a
 * moment (sometimes projecting an abduction beam) and leaves with a light trail.
 * A single instance is reused: launch() restarts the flight.
 */
export class BackgroundUFO {
  declare graphics: Phaser.GameObjects.Graphics;
  declare finished: boolean;
  declare direction: number;
  declare size: number;
  declare beamColor: number;
  declare x: number;
  declare y: number;
  declare time: number;
  declare enterDuration: number;
  declare hoverDuration: number;
  declare exitDuration: number;
  declare hasBeam: boolean;
  declare start: Phaser.Types.Math.Vector2Like;
  declare hover: Phaser.Types.Math.Vector2Like;
  declare exit: Phaser.Types.Math.Vector2Like;
  declare trail: Phaser.Types.Math.Vector2Like[];

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(1.5);
    this.finished = true;
    this.trail = [];
  }

  launch() {
    const s = VIEW.height / GAME_CONSTANTS.HEIGHT; // Vertical layout factor
    const fromLeft = Math.random() < 0.5;
    this.direction = fromLeft ? 1 : -1;
    this.size = Phaser.Math.FloatBetween(0.55, 1.1) * VIEW.zoom; // Smaller = farther away
    this.hasBeam = this.size < 0.85 * VIEW.zoom && Math.random() < 0.7;
    this.beamColor = 0x869283;

    this.start = { x: fromLeft ? -80 : VIEW.width + 80, y: Phaser.Math.Between(95, 200) * s };
    this.hover = { x: VIEW.width * Phaser.Math.FloatBetween(0.27, 0.73), y: Phaser.Math.Between(165, 210) * s };
    this.exit = { x: fromLeft ? VIEW.width + 250 : -250, y: Phaser.Math.Between(60, 130) * s };

    this.x = this.start.x;
    this.y = this.start.y;
    this.time = 0;
    this.finished = false;

    this.enterDuration = 3.2;
    this.hoverDuration = this.hasBeam ? 3.0 : Phaser.Math.FloatBetween(0.6, 1.6);
    this.exitDuration = 1.1;
    this.trail.length = 0;
    this.graphics.setVisible(true);
  }

  update(deltaSeconds: number) {
    if (this.finished) return;

    this.time += deltaSeconds;
    const hoverStart = this.enterDuration;
    const exitStart = hoverStart + this.hoverDuration;
    let beam = 0;

    if (this.time < hoverStart) {
      // Curved approach
      const t = Phaser.Math.Easing.Sine.Out(this.time / this.enterDuration);
      this.x = Phaser.Math.Linear(this.start.x, this.hover.x, t);
      this.y = Phaser.Math.Linear(this.start.y, this.hover.y, t) + Math.sin(t * Math.PI) * 55;
    } else if (this.time < exitStart) {
      const t = this.time - hoverStart;
      this.x = this.hover.x;
      this.y = this.hover.y + Math.sin(t * 4) * 4;
      if (this.hasBeam) {
        // Fade the beam in and out
        beam = Math.min(1, t * 2, (this.hoverDuration - t) * 2);
      }
    } else {
      // Accelerate away
      const t = Math.min(1, (this.time - exitStart) / this.exitDuration);
      const e = Phaser.Math.Easing.Cubic.In(t);
      this.x = Phaser.Math.Linear(this.hover.x, this.exit.x, e);
      this.y = Phaser.Math.Linear(this.hover.y, this.exit.y, e);
      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 10) this.trail.shift();
      if (t >= 1) {
        this.finished = true;
        this.graphics.clear();
        this.graphics.setVisible(false);
        return;
      }
    }

    this.draw(beam);
  }

  draw(beam: number) {
    const g = this.graphics;
    const s = this.size;
    const { x, y } = this;
    g.clear();

    // Light trail
    for (let i = 1; i < this.trail.length; i++) {
      g.lineStyle(i * s, 0x74817b, i / this.trail.length * 0.6);
      g.lineBetween(this.trail[i - 1].x, this.trail[i - 1].y, this.trail[i].x, this.trail[i].y);
    }

    // Abduction cone down to the distant rooftops (horizon)
    if (beam > 0) {
      g.fillStyle(this.beamColor, 0.18 * beam);
      g.beginPath();
      g.moveTo(x - 14 * s, y + 8 * s);
      g.lineTo(x + 14 * s, y + 8 * s);
      g.lineTo(x + 70 * s, VIEW.horizonY);
      g.lineTo(x - 70 * s, VIEW.horizonY);
      g.closePath();
      g.fillPath();
    }

    // Cyan dome
    g.fillStyle(0x74817b, 1);
    g.fillEllipse(x, y - 8 * s, 38 * s, 28 * s);
    g.lineStyle(3, COLORS.ASPHALT_BLACK, 1);
    g.strokeEllipse(x, y - 8 * s, 38 * s, 28 * s);

    // Saucer hull
    g.fillStyle(0x504d48, 1);
    g.fillEllipse(x, y + 2 * s, 92 * s, 24 * s);
    g.strokeEllipse(x, y + 2 * s, 92 * s, 24 * s);

    // Blinking lower lights
    const phase = Math.floor(this.time * 6) % 2;
    for (let i = 0; i < 5; i++) {
      g.fillStyle((i + phase) % 2 === 0 ? 0x9b7950 : 0x722f2c, 1);
      g.fillCircle(x + (i - 2) * 17 * s, y + 6 * s, 3.5 * s);
    }
  }

  destroy() {
    this.graphics.destroy();
  }
}
