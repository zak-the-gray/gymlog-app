#!/usr/bin/env node
/* Copies the dataset's pictures into www/media, unchanged.
 *   npm run media -- /path/to/exercises-dataset-main
 * Takes images/*.jpg and videos/*.gif from that folder. Re-running only adds
 * what's missing. Works the same on Windows, Mac and Linux. */
const fs = require('fs'), path = require('path');
const src = process.argv[2];
if (!src) { console.error('Usage: npm run media -- /path/to/exercises-dataset-main'); process.exit(1); }
const dest = path.join(__dirname, '..', 'www', 'media');
fs.mkdirSync(dest, { recursive: true });
let copied = 0, kept = 0;
for (const sub of ['images', 'videos']) {
  const dir = path.join(src, sub);
  if (!fs.existsSync(dir)) { console.error('Not found: ' + dir); process.exit(1); }
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(jpg|jpeg|gif|png|webp)$/i.test(f)) continue;
    const to = path.join(dest, f);
    if (fs.existsSync(to)) { kept++; continue; }
    fs.copyFileSync(path.join(dir, f), to); copied++;
  }
}
const want = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'www', 'data', 'exercises.json'), 'utf8'));
const have = new Set(fs.readdirSync(dest));
const missing = want.flatMap(e => [e.thumb, e.gif]).filter(f => f && !have.has(f));
console.log(`${copied} copied, ${kept} already there. ${missing.length ? missing.length + ' referenced files still missing, e.g. ' + missing.slice(0, 3).join(', ') : 'Every exercise has its pictures.'}`);
