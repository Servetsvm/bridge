/* A GitHub run's result to the administrator inside BridgePlay: a message in ✉️ Messages (the thread "🤖 GitHub",
   destek/_github, like a player's message) and a phone notification (the Worker's /push/send, kind 'msg').
   Usage: node .github/notify/notify.mjs ok|fail "<what>" [file with more lines]   (env FIREBASE_DB_SECRET; GITHUB_* from Actions)
   The same failure is told at most once in 6 hours (a job that keeps failing does not fill the inbox). */
const SECRET = process.env.FIREBASE_DB_SECRET, DB = process.env.DB_URL || 'https://bridgetable-89b1a-default-rtdb.europe-west1.firebasedatabase.app';
const PUSH = 'https://bridge-bots.bridgeplay.workers.dev/push/send', K = '_github';
const [ok, what] = [process.argv[2] === 'ok', String(process.argv[3] || process.env.GITHUB_WORKFLOW || 'GitHub').slice(0, 80)];
if (!SECRET) { console.log('No FIREBASE_DB_SECRET: nothing sent'); process.exit(0); }
const url = p => DB + '/destek/' + K + p + '.json?auth=' + SECRET;
const run = process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID ? process.env.GITHUB_SERVER_URL + '/' + process.env.GITHUB_REPOSITORY + '/actions/runs/' + process.env.GITHUB_RUN_ID : '';
const now = Date.now();
// a file with more lines for the message (the club test's tournaments), if given
let more = ''; try { if (process.argv[4]) more = (await import('node:fs')).readFileSync(process.argv[4], 'utf8').trim().slice(0, 600); } catch (e) {}
try {
  const old = await (await fetch(url('/m'))).json() || {};
  if (!ok && Object.values(old).some(x => x && x.w === what && x.f && now - x.ts < 6 * 3600e3)) { console.log('told already'); process.exit(0); }
  const t = (ok ? '✅ ' + what + ': geçti, her şey yolunda.' : '❌ ' + what + ': HATA. Claude\'a söyle, baksın.') + (more ? '\n' + more : '') + (run ? '\n' + run : '');
  const id = now.toString(36) + Math.random().toString(36).slice(2, 6);
  await fetch(url('/n'), { method: 'PUT', body: JSON.stringify('🤖 GitHub') });
  const r = await fetch(url('/m/' + id), { method: 'PUT', body: JSON.stringify({ by: 'p', t, ts: now, w: what, f: ok ? 0 : 1 }) });
  console.log('message', r.status);
  const p = await fetch(PUSH, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://servetsvm.github.io' }, body: JSON.stringify({ to: 'admin', kind: 'msg', n: 'GitHub ' + (ok ? '✅' : '❌') }) });
  console.log('push', p.status);
} catch (e) { console.log('not sent:', e.message); }
