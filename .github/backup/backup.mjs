/* Daily copy of the BridgePlay database (players, clubs, results, messages…) into ./backup/<key>.json.
   Every top-level key is read on its own; a key too large for one read is read child by child.
   The workflow then packs and encrypts the folder with BACKUP_KEY. Needs FIREBASE_DB_SECRET. */
import fs from 'node:fs';
import path from 'node:path';
const DB = process.env.DB_URL || 'https://bridgetable-89b1a-default-rtdb.europe-west1.firebasedatabase.app';
const SECRET = process.env.FIREBASE_DB_SECRET;
if (!SECRET) { console.error('FIREBASE_DB_SECRET is missing'); process.exit(1); }
const OUT = 'backup';
fs.mkdirSync(OUT, { recursive: true });
const url = (p, q = '') => `${DB}/${p.split('/').map(encodeURIComponent).join('/')}.json?auth=${SECRET}${q}`;
async function get(p, q = '') {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url(p, q));
      const t = await r.text();
      if (r.ok) return { ok: true, t };
      if (/too large|exceeds/i.test(t)) return { big: true };
      console.log(`${p}: HTTP ${r.status} ${t.slice(0, 120)}`);
    } catch (e) { console.log(`${p}: ${e.message}`); }
    await new Promise(r => setTimeout(r, 3000 * (i + 1)));
  }
  throw new Error('could not read ' + p);
}
let bytes = 0, files = 0;
async function save(p, depth = 0) {
  const r = await get(p);
  const file = path.join(OUT, (p || 'root').replace(/\//g, '__') + '.json');
  if (r.ok) { fs.writeFileSync(file, r.t); bytes += r.t.length; files++; return; }
  if (depth > 3) throw new Error(p + ' is too large even child by child');
  const sh = await get(p, '&shallow=true');
  for (const k of Object.keys(JSON.parse(sh.t) || {})) await save(p + '/' + k, depth + 1);
}
const top = JSON.parse((await get('', '&shallow=true')).t) || {};
for (const k of Object.keys(top)) await save(k);
fs.writeFileSync(path.join(OUT, '_info.json'), JSON.stringify({ at: new Date().toISOString(), keys: Object.keys(top), files, bytes }));
console.log(`backup: ${Object.keys(top).length} keys, ${files} files, ${(bytes / 1048576).toFixed(1)} MB`);
