// Checks the suggested activities in app/js/data.js.
// Run: node tools/check-activities.js
//   • every id is unique and every "also" domain exists
//   • no two ideas have the same title (English or Arabic), in any domain
//   • lists cross-domain pairs that share key words, for a human to look at
const path = require('path');
global.window = {};
require(path.join(__dirname, '..', 'app', 'js', 'data.js'));
const { ACTIVITIES, DOMAINS } = window.LW_DATA;

const norm = s => String(s || '').toLowerCase().replace(/[\u0660-\u0669\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) & 15))
  .replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const STOP = new Set('a an the and or of for to in on with my me i a day every each one new before after at by from your our'.split(' '));
const words = s => new Set(norm(s).split(' ').filter(w => w.length > 2 && !STOP.has(w)));

const keys = new Set(DOMAINS.map(d => d.key));
const errors = [];
const seenId = new Set(), seenTitle = new Map();
for (const a of ACTIVITIES) {
  if (seenId.has(a.id)) errors.push(`duplicate id ${a.id}`);
  seenId.add(a.id);
  if (!keys.has(a.d)) errors.push(`${a.id}: unknown domain ${a.d}`);
  for (const k of a.also) if (!keys.has(k) || k === a.d) errors.push(`${a.id}: bad "also" domain ${k}`);
  for (const t of [a.en, a.ar]) {
    const n = norm(t);
    if (seenTitle.has(n)) errors.push(`same title "${t}" in ${seenTitle.get(n)} and ${a.id}`);
    seenTitle.set(n, a.id);
  }
}

const similar = [];
for (let i = 0; i < ACTIVITIES.length; i++) for (let j = i + 1; j < ACTIVITIES.length; j++) {
  const a = ACTIVITIES[i], b = ACTIVITIES[j];
  if (a.d === b.d) continue;
  const wa = words(a.en), shared = [...words(b.en)].filter(w => wa.has(w));
  if (shared.length >= 2) similar.push(`${a.id} "${a.en}"  ~  ${b.id} "${b.en}"  [${shared.join(', ')}]`);
}

const perDomain = {};
ACTIVITIES.forEach(a => { perDomain[a.d] = (perDomain[a.d] || 0) + 1; });
console.log(`${ACTIVITIES.length} ideas:`, perDomain);
if (similar.length) console.log('\nCross-domain pairs to look at:\n  ' + similar.join('\n  '));
if (errors.length) { console.error('\nErrors:\n  ' + errors.join('\n  ')); process.exit(1); }
console.log('\nNo repeated ideas.');
