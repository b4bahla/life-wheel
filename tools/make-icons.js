// Generates the app icons. The design is an SVG; PNG sizes are rendered with headless Chrome/Edge.
// Run: node tools/make-icons.js
//
// Concept: a "wheel of life" rolling forward —
//   • coloured petals of different lengths = the life domains and where you are today
//   • dotted golden ring = your target
//   • white rim with tread marks + motion lines = a wheel in motion
//   • hub with an upward arrow = growth; sparkle = aspiration
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const OUT = path.join(__dirname, '..', 'app', 'icons');
fs.mkdirSync(OUT, { recursive: true });

const COLORS = ['#22c55e', '#a855f7', '#3b82f6', '#eab308', '#ef4444', '#ec4899', '#06b6d4', '#f97316', '#14b8a6'];
const LEVELS = [0.93, 0.72, 0.85, 0.64, 0.98, 0.78, 0.68, 0.88, 0.81];
const C = 256;
const f = n => n.toFixed(2);
const pol = (r, a) => [C + Math.cos(a) * r, C + Math.sin(a) * r];

function petals() {
  const n = COLORS.length, step = (Math.PI * 2) / n, gap = 0.055, r0 = 46, rMax = 150;
  let out = '';
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + i * step - step / 2 + gap, a1 = a0 + step - gap * 2;
    const r1 = r0 + (rMax - r0) * LEVELS[i];
    const [x0, y0] = pol(r0, a0), [x1, y1] = pol(r1, a0), [x2, y2] = pol(r1, a1), [x3, y3] = pol(r0, a1);
    out += `<path d="M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)} A${f(r1)} ${f(r1)} 0 0 1 ${f(x2)} ${f(y2)} L${f(x3)} ${f(y3)} A${r0} ${r0} 0 0 0 ${f(x0)} ${f(y0)} Z" fill="${COLORS[i]}" stroke="${COLORS[i]}" stroke-width="7" stroke-linejoin="round"/>`;
  }
  return out;
}
function treads() {
  let out = '';
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2; const [x1, y1] = pol(201, a), [x2, y2] = pol(211, a);
    out += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"/>`;
  }
  return out;
}
function arc(r, a0deg, a1deg) {
  const a0 = a0deg * Math.PI / 180, a1 = a1deg * Math.PI / 180; const [x0, y0] = pol(r, a0), [x1, y1] = pol(r, a1);
  return `M${f(x0)} ${f(y0)} A${r} ${r} 0 0 1 ${f(x1)} ${f(y1)}`;
}
const star = (x, y, s) => `M${x} ${y - s} C${x + s * 0.18} ${y - s * 0.18} ${x + s * 0.18} ${y - s * 0.18} ${x + s} ${y} C${x + s * 0.18} ${y + s * 0.18} ${x + s * 0.18} ${y + s * 0.18} ${x} ${y + s} C${x - s * 0.18} ${y + s * 0.18} ${x - s * 0.18} ${y + s * 0.18} ${x - s} ${y} C${x - s * 0.18} ${y - s * 0.18} ${x - s * 0.18} ${y - s * 0.18} ${x} ${y - s} Z`;

// rounded: rounded-square background with transparent corners; scale: size of the wheel artwork
function svg({ rounded = true, scale = 1 } = {}) {
  const t = `translate(${C} ${C}) scale(${scale}) translate(${-C} ${-C})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#312e81"/><stop offset=".55" stop-color="#5b21b6"/><stop offset="1" stop-color="#a21caf"/></linearGradient>
  <radialGradient id="shine" cx=".25" cy=".15" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#c4b5fd" stop-opacity=".55"/><stop offset=".7" stop-color="#8b5cf6" stop-opacity=".18"/><stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/></radialGradient>
  <radialGradient id="depth" cx=".5" cy=".5" r=".5"><stop offset=".25" stop-color="#fff" stop-opacity=".38"/><stop offset=".75" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></radialGradient>
  <linearGradient id="hub" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6366f1"/><stop offset="1" stop-color="#c026d3"/></linearGradient>
  <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#1e1b4b" flood-opacity=".45"/></filter>
</defs>
<rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#bg)"/>
<rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#shine)"/>
<g transform="${t}">
  <circle cx="${C}" cy="${C}" r="236" fill="url(#glow)"/>
  <g fill="none" stroke="#fff" stroke-linecap="round" opacity=".55"><path d="${arc(232, 150, 196)}" stroke-width="9"/><path d="${arc(250, 160, 186)}" stroke-width="6" opacity=".7"/></g>
  <g filter="url(#sh)">
    <circle cx="${C}" cy="${C}" r="190" fill="#1e1b4b" fill-opacity=".35"/>
    <g stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".55">${treads()}</g>
    <circle cx="${C}" cy="${C}" r="190" fill="none" stroke="#fff" stroke-width="13"/>
    ${petals()}
    <circle cx="${C}" cy="${C}" r="150" fill="url(#depth)"/>
    <circle cx="${C}" cy="${C}" r="168" fill="none" stroke="#fbbf24" stroke-width="8" stroke-linecap="round" stroke-dasharray="0.1 17.5"/>
    <circle cx="${C}" cy="${C}" r="44" fill="#fff"/>
    <circle cx="${C}" cy="${C}" r="31" fill="url(#hub)"/>
    <path d="M${C} ${C + 14} V${C - 12} M${C - 11} ${C - 2} L${C} ${C - 13} L${C + 11} ${C - 2}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <path d="${star(404, 104, 26)}" fill="#fff"/>
  <path d="${star(440, 150, 11)}" fill="#fde68a"/>
</g>
</svg>`;
}

const variants = [
  ['icon-192.png', 192, { rounded: true, scale: 0.98 }],
  ['icon-512.png', 512, { rounded: true, scale: 0.98 }],
  ['icon-maskable-512.png', 512, { rounded: false, scale: 0.76 }],
  ['apple-touch-icon.png', 180, { rounded: false, scale: 0.9 }]
];

fs.writeFileSync(path.join(OUT, 'icon.svg'), svg({ rounded: true, scale: 0.98 }));
console.log('wrote icon.svg');

const browser = [
  process.env.CHROME,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'
].find(p => p && fs.existsSync(p));
if (!browser) { console.error('No Chrome/Edge found: set CHROME=path to render PNGs.'); process.exit(1); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lw-icons-'));
for (const [name, size, opts] of variants) {
  const html = path.join(tmp, name + '.html');
  fs.writeFileSync(html, `<!doctype html><html><head><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg(opts)}</body></html>`);
  const out = path.join(OUT, name);
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000',
    `--window-size=${size},${size}`, `--screenshot=${out}`, 'file:///' + html.replace(/\\/g, '/')], { stdio: 'ignore', timeout: 60000 });
  const buf = fs.readFileSync(out);
  console.log('wrote', name, `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`, buf.length + ' bytes');
}
fs.rmSync(tmp, { recursive: true, force: true });
