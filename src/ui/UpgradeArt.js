const ICONS = {
  sande: ['..aaa..', '.asasa.', 'aasasaa', '.asasa.', '..sas..', '.asasa.', '..aaa..'],
  mask: ['.aaaaa.', 'as...sa', 'asaaasa', 'as.s.sa', '.asasa.', '..aaa..', '..s.s..'],
  ammo: ['.a.a.a.', '.a.a.a.', '.s.s.s.', '.s.s.s.', '.s.s.s.', 'aaaaaaa', 'sssssss'],
  cadence: ['...a...', '..a....', '.aaaa..', '..aa...', '..a....', '.a.....', 's......'],
  stride: ['...aa..', '...as..', '..aas..', '..ass..', '.aassaa', '.aaaaaa', '.ssssss'],
  armor: ['.aaaaa.', 'aasasaa', 'aasasaa', 'aasasaa', '.asasa.', '..asa..', '...a...'],
  heal: ['.aaaaa.', 'aasasaa', 'asssssa', 'aasasaa', 'aasasaa', '.aaaaa.', '.sssss.'],
  bullets: ['.aaaaa.', 'a.a.a.a', 'a.s.s.a', 'aaaaaaa', 'asssssa', 'aaaaaaa', '.sssss.'],
  respite: ['a......', '.aa....', '..aa...', '...aaaa', '..aa...', '.aa....', 'a......'],
  body: [
    '...aaa...', '..aaaaa..', '..asasa..', '...sss...', '..aaaaa..', '.aasaasa.',
    'aasassaaa', 'aasasssaa', 'aasaaasaa', '.asaaasa.', '..aasss..', '..aa.aa..',
    '..aa.aa..', '..aa.aa..', '.aaa.aaa.', '.sss.sss.'
  ]
};

export function drawUpgradeIcon(g, id, centerX, centerY, size, alpha = 1) {
  const pixels = ICONS[id];
  const accent = id === 'sande' ? 0x8bae8c : id === 'heal' ? 0xbe806b : 0xc3a376;
  const left = Math.round(centerX - pixels[0].length * size / 2);
  const top = Math.round(centerY - pixels.length * size / 2);
  pixels.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const pixel = row[x];
      if (pixel === '.') continue;
      g.fillStyle(pixel === 'a' ? accent : 0x5d5348, alpha);
      g.fillRect(left + x * size, top + y * size, size, size);
    }
  });
}
