import type Phaser from 'phaser';
type DrawRect = (color: string, x: number, y: number, width: number, height: number) => void;

export function drawMenuRoom(scene: Phaser.Scene) {
  if (scene.textures.exists('menu_room')) return;

  function layer(key: string, draw: (rect: DrawRect, ctx: CanvasRenderingContext2D) => void) {
    const texture = scene.textures.createCanvas(key, 320, 180)!;
    const ctx = texture.context;
    const rect: DrawRect = (color, x, y, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    draw(rect, ctx);
    texture.refresh();
  }

  layer('menu_room', (rect, ctx) => {
    rect('#0b0b0b', 0, 0, 320, 180);
    rect('#121311', 144, 17, 176, 115);
    rect('#1c1c18', 177, 27, 121, 98);
    rect('#11110f', 192, 30, 83, 96);
    rect('#090909', 198, 35, 70, 90);
    rect('#10100e', 0, 131, 320, 49);
    rect('#24231d', 178, 127, 122, 2);
    for (let i = 0; i < 970; i++) {
      const x = (i * 127 + Math.floor(i / 7) * 39) % 320;
      const y = (i * 43 + Math.floor(i / 11) * 17) % 180;
      if (x > 158) rect(i % 3 ? '#191915' : '#25241d', x, y, i % 4 ? 1 : 2, 1);
    }
    ctx.strokeStyle = '#292820';
    for (const x of [122, 168, 223, 290, 345]) {
      ctx.beginPath();
      ctx.moveTo(232 + (x - 232) * 0.33, 131);
      ctx.lineTo(x, 180);
      ctx.stroke();
    }
    rect('#221f17', 233, 0, 2, 37);
    rect('#30291c', 224, 34, 20, 5);
    rect('#4a3922', 221, 39, 26, 2);
  });

  layer('menu_lamp', rect => {
    for (let y = 42; y < 159; y++) {
      const width = Math.floor(8 + (y - 42) * 0.42);
      const strength = Math.max(0.02, 0.22 - (y - 42) * 0.0014);
      rect(`rgba(192,143,74,${strength})`, 234 - width, y, width * 2, 1);
      rect(`rgba(225,178,101,${strength * 0.5})`, 234 - Math.floor(width / 2), y, width, 1);
    }
    rect('#a37b44', 222, 40, 24, 2);
    rect('#ebc587', 227, 41, 14, 2);
    rect('#fff0bd', 231, 42, 6, 1);
    rect('#372c1a', 214, 132, 40, 2);
    rect('#3c3020', 205, 140, 59, 1);
  });

  layer('menu_alien', rect => {
    const shape = [
      [225, 66, 10, 2], [221, 68, 17, 5], [219, 73, 20, 8], [221, 81, 16, 8],
      [225, 89, 10, 7], [227, 96, 7, 9], [219, 102, 26, 5], [214, 107, 35, 6],
      [212, 113, 9, 15], [244, 113, 8, 17], [218, 111, 29, 25], [225, 129, 18, 14],
      [208, 124, 7, 14], [250, 127, 6, 15], [206, 137, 7, 12], [253, 140, 5, 11],
      [225, 138, 5, 14], [238, 138, 5, 13]
    ];
    for (const [x, y, w, h] of shape) rect('#0b0907', x, y, w, h);
    for (const [x, y, w, h] of [[225, 68, 9, 2], [222, 70, 3, 8], [225, 88, 2, 7],
      [219, 103, 8, 2], [215, 108, 4, 7], [212, 118, 2, 11], [233, 109, 4, 1],
      [232, 114, 7, 1], [234, 119, 6, 1], [244, 107, 3, 5], [207, 140, 1, 7]]) {
      rect('#56422e', x, y, w, h);
    }
    rect('#d1a366', 225, 79, 3, 1);
    rect('#d1a366', 232, 80, 2, 1);
  });
}
