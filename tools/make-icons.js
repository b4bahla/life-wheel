// Generates the app icons (PNG + SVG) with no dependencies. Run: node tools/make-icons.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'app', 'icons');
fs.mkdirSync(OUT, { recursive: true });

const COLORS = ['#22c55e', '#a855f7', '#3b82f6', '#eab308', '#ef4444', '#ec4899', '#06b6d4', '#f97316', '#14b8a6'];
const LEVELS = [0.82, 0.62, 0.74, 0.55, 0.9, 0.68, 0.6, 0.78, 0.86];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// Colour of one point in a unit square [0,1]² (returns [r,g,b,a]).
function shade(x, y, opts) {
  const { rounded, scale } = opts;
  // Background: rounded square (or full bleed) with diagonal gradient.
  if (rounded) {
    const r = 0.22, dx = Math.max(Math.abs(x - 0.5) - (0.5 - r), 0), dy = Math.max(Math.abs(y - 0.5) - (0.5 - r), 0);
    if (dx * dx + dy * dy > r * r) return [0, 0, 0, 0];
  }
  const g = (x + y) / 2;
  const a = hex('#5b4bf5'), b = hex('#9b3dff');
  let col = [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g, a[2] + (b[2] - a[2]) * g];
  // Wheel
  const cx = 0.5, cy = 0.5, R = 0.36 * scale;
  const dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
  if (d <= R * 1.06) {
    let ang = Math.atan2(dy, dx) + Math.PI / 2; if (ang < 0) ang += Math.PI * 2;
    const n = COLORS.length, seg = Math.floor(ang / (Math.PI * 2 / n)) % n;
    const ring = Math.abs(d - R) < R * 0.045; // outer white ring
    if (ring) return [255, 255, 255, 255];
    if (d < R) {
      col = [255, 255, 255].map((v, i) => col[i] * 0.55 + v * 0.45 * 0.35 + col[i] * 0); // soft inner disk
      col = col.map(v => Math.min(255, v + 30));
      if (d < R * LEVELS[seg]) col = hex(COLORS[seg]);
      // spokes
      const local = ang - seg * (Math.PI * 2 / n);
      if ((local < 0.035 || local > Math.PI * 2 / n - 0.035) && d > R * 0.16) col = [255, 255, 255];
      if (d < R * 0.16) col = [255, 255, 255];
      if (d < R * 0.08) col = hex('#5b4bf5');
    }
  }
  return [col[0], col[1], col[2], 255];
}

function png(size, opts) {
  const ss = 3; // supersampling for smooth edges
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const c = shade((x + (sx + 0.5) / ss) / size, (y + (sy + 0.5) / ss) / size, opts);
        r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = a ? r / a : 0; raw[o + 1] = a ? g / a : 0; raw[o + 2] = a ? b / a : 0; raw[o + 3] = a / (ss * ss);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const v of buf) c = crcTable[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const files = [
  ['icon-192.png', 192, { rounded: true, scale: 1 }],
  ['icon-512.png', 512, { rounded: true, scale: 1 }],
  ['icon-maskable-512.png', 512, { rounded: false, scale: 0.78 }],
  ['apple-touch-icon.png', 180, { rounded: false, scale: 0.95 }]
];
for (const [name, size, opts] of files) { fs.writeFileSync(path.join(OUT, name), png(size, opts)); console.log('wrote', name); }

// SVG icon
const n = COLORS.length, R = 36;
let wedges = '';
for (let i = 0; i < n; i++) {
  const a0 = -Math.PI / 2 + i * 2 * Math.PI / n, a1 = a0 + 2 * Math.PI / n, r = R * LEVELS[i];
  wedges += `<path d="M50 50 L${(50 + Math.cos(a0) * r).toFixed(2)} ${(50 + Math.sin(a0) * r).toFixed(2)} A${r} ${r} 0 0 1 ${(50 + Math.cos(a1) * r).toFixed(2)} ${(50 + Math.sin(a1) * r).toFixed(2)} Z" fill="${COLORS[i]}" stroke="#fff" stroke-width="1.2"/>`;
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b4bf5"/><stop offset="1" stop-color="#9b3dff"/></linearGradient></defs><rect width="100" height="100" rx="22" fill="url(#g)"/><circle cx="50" cy="50" r="${R}" fill="#fff" fill-opacity=".28" stroke="#fff" stroke-width="3"/>${wedges}<circle cx="50" cy="50" r="6" fill="#fff"/><circle cx="50" cy="50" r="3" fill="#5b4bf5"/></svg>`;
fs.writeFileSync(path.join(OUT, 'icon.svg'), svg); console.log('wrote icon.svg');
