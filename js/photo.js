/* BridgePlay — read a deal from a picture, on the device, without any online service.
   Two kinds of pictures are understood:
   1. the end-of-board screen of a club bridge app: four open hands drawn as white card tiles
      (rank on top, suit below); North across the top, South across the bottom, West/East in the middle;
   2. a hand record (results page, hand diagram): each hand is four lines ♠ ♥ ♦ ♣ followed by the ranks,
      North at the top, South at the bottom, West left, East right.
   Everything works by finding the dark/red glyphs on white and comparing them with small templates. */
const Photo = (() => {
  'use strict';
  const GW = 12, GH = 16;
  /* glyph templates taken from a real end-of-board screenshot (12x16 bitmaps, hex) */
  const TILE = {"R":{"2":["1fc3fe7fe70ff0ff0f00f01e03c0f81f03c0780fffffffff","2f07fc7fcf1ee0e00e00f01f03e0f81e07c0780fd8ffeffe","1f87fcfbc60f60700f01c01c07c1e03c0780780ffcffe7fc","1f83fc7fef0ee0ee0e60e01e07c1f83e03c0780fffffffff"],"3":["1f83fc79ef0ff0f00e07c07c07f00fe0ff0ff0f7fe3fc0f0","0601fc3fc70c60400c03e03c03c01e00fc0fe0ef9c3fc3e0","03c03e01e00e00e01e03e01e01e00e00f60ef1efbc7fc178","1f87fc7fef0ee0e00e07c0fc07e00ee0fe0ff1e7fe7fc1f8"],"4":["01c03c07c0fc0fc1dc39c71c61cfffffffff7fc01c01c01c","03c03c07c0fc1fc1fc3bc73ce3cffcffffffffe03c03c03c","03c07e03c0fc03c19c39c51c21c71ef1efffffe01e01e00e","03803803e07e078018418508e1effffff5fe0ff03e01c008"],"5":["0783fc7d8700f00f00fbc7fe01f00e00600700ef1cffc7f8","3fe7fe7e87007707fc7fcf9e00f00f00fe0ff1e7fc3f8060","1807f83f0e00f00fc0f704f401f00e00e00ee1e7fc7f0060","3fe7fe7807807007fc7fe79e70f007207e0ff0f7fe3fc1f8"],"6":["1fc3fe78e70ff00f78ffcffef0ff0ff0ff0f78f3fe1fc0f8","1f87f871c700700f70ffcffcf0fe07e0e70f71f3fc1f0070","3e83f831c700600eb8ff8ffcf0ff0ee0e60f30e3fc3fc160","1f83fc79ff0ff00ef8ffcffef0ff0ff07f0ff0f7fe3fc1f8"],"7":["fffffffff01e01c0380780f00f00e01e01e01e01e01e03c0","7fdfffffc01c01c0000300700600e00a01c01c0380780600","ffcffefff01e00e02c0180300601e01f01e01c01c01c00c0","fffffffff01e03c0380700700e01e01e01e03c03c03c03c0"],"8":["3fc3fc70e70670e70c7fc3fc77ce0ee0f60770e78e7fc2e0","0243ff75f70660730f7ef7ff7fee064066077063ef1ff0ec","1f87fc7fef0ee0e71e7fc7fc7fee0fe0fe0ff1f7fe3fc040","1f83fc71e70e70e70e3fc3fc7fee0ee0fe0ff0e7fe3fc1f8"],"9":["3f87fcfbef0ee0fe0fe0ff1f7ff3ef00fe0ef1e7fc3f81e0","1f83fc7fef0ef0ff0ff0ff0f7ff3ff00f60ff0e7fc3f81f0","0b01f83fc70ff0ff0e70f7ff7ff04f00e00f70c3ec1f8060","3f07707f8e1ae0ec0ee0fe0fe1ffff7ff4af00c00c01c028"],"10":["33e33ff77f77f7777777777777777777777777777773f73e","33e73ff77f77f7777777777777777777777777777773e33e","787f87f87f9ff9f79f79f79f79f79e79e79f71f78f78f78e","e3fe67ee7e67e67e63663663e63e63e636636676e767f272"],"K":["e1ee3ce38e78ef0ee0fe0fe0ff0f78e38e3ce3ee1ee0ee0f","e1ee3ce38e78ef0ee0fe0fe0ff0f78e78e3ce3ce1ee0ee0f","40ec1cc3cc78c70ef0ff0ff0ff0ff8e38e3cc1ec0ec0f003","605e1ee38e78ef0ff0ff0ff0ff8f38e1ce1ce1fe0f403001"],"J":["01f01f01f01f01f01f01f01f01f61ff1ff1ff1e7fe3fc1f8","00e00e00f00f00f00f00f00f00f00f00f61ef2e7fc3f41e0","00200f00e01e01e01e00e00e01e01e01e61ef1effe5f4110","00f00f00f00f00f00f00f00f00fe0ff0ff0ff1fffe7fc1f8"],"Q":["1f83fc7fef0ee07e07e07e07e07e07e3ff3e7fe3fe1f7002","1f83fc7fe70ee07e07e07e07e07e17e3f73e7fe3fe0ff002","1f03fc3fe706606e07e07e07e07e06e0ef1f7be1fe1fe012","0fe1fe3fc700f00f00e00e00c00c0060070778f3ff0fe0b6"],"A":["0f00f00f01f81f81f819c39c39c7bc7fe7fe7fef0ee07e07","0600f00f00f81f839839c39c39c3fc3fe7ff70fe07c03800","0f00f01f01f81f81f83b83bc79c79e7fe7feffee0fe0fe07","0700fc0fc0fe1fe18f18f38f38f39f7ff7c7f04e00400400"]},"S":{"♠":["0400e00e01f01f83f87fc7fcffefffffffdff5ff4e0400e0","0400e00f01f01f83f87fc7feffefffffffdff5fe4e0600e0","0400e00e01f01f83f87fc7fcffefffffffdff5ff4e040060","0400600f00f01f83f83fc7feffefffffffdffcff4e060060","0400600f00f01f83f83fc7feffeffffffffffcff4e060060","0400600f00f01f83f83fc7feffeffffffffffcff6e264060","0400e00f01f81f83f87fc7feffefffffffdff4f64e0600e0","0400600f00f01f83f83fc7feffefffffffdffdff4e064060","0400600f00f01f83f83fc7feffefffffffdffdff4e264060","0600e00f01f81f83fc7fe7feffefffffffdff5f76e060060","0400e00f01f01f83fc7fc7feffefffffffdff5f74e060060","0600600f01f81f83fc3fe7fe7feffffffffffff76e060060","0200700f01f81f83fc3fe7fe7fffffffffbffaf72e060060"],"♥":["39efffffffffffffffffe7fe7fc7fe3fc1f01f00f0060060","f067befffffffffffeffe7feffe7fc3f83f81f01e00e0040","e18f1cffefffffffffffcffeffc7fc7f83f81f01f00e00c0","78e79e7fefffffefff7fe3fe7fe3fc1f81f81f80f0070060","61c73fffffffffffff7ff7ff3fe3fc3f81f81f80f00e0040","78a79efffffffff7fe7feffe7fc7fc3fc3f81f80f00e0060","60e79fffeffeffeffe7feffe7fc7fc1f81f81f01f0060060","31c7befffffffff7ffffe7fc7fc1f81f81f01f00e0040040","20e79e7fffffffe7fe7ff7fe7fe3fc3f81f80f01f00f00f0","20473e7feffeffe7ff7fc7fc3f83f83f81f01f00e0040040","608f9cffe7fffffffeffc7fc7fc7fc3f81f81f01f00e0080","30c7fefffffeffe7fe7fe7fe3fe3fc1fc1f01f80f00f0060","30479fffeffefffffeffeffe7fe7fc3fc3f83fc1f81f80f0"],"♣":["0f01f81f81f81f80f076effffffffffffffff6e666060060","0e01f81f81f81f80f066efffffffffffff7ff6e666060060","0f01f81f81f81f80f076effffffffffffffff6f666060060","0f01f81f81f81f80f076effffffffffffffff6e666060060","0e01f01f81f81f80f06eeffeffffffffff7ff6e666060060","0f01f01f81f81f00f06e6ffefffffffffffff6e6660600e0","0e01f01f81f81f81f06eeffeffffffffff7ff4e66e060060","0f01f81f81f81f80f0feefffffffffffffdff4e064060020","0f00f81f81f80f80f0ffefffffffffffffeff6f66e0600e0","0f00f81f81f81f80f07feffffffffffffffff6f66e0600e0","0e01f01f81f81f00f076efffffffffffff7ff6e264060060","0e01f01f81f81f00f076efffffffffffff7ff6e264060060","0e01f01f81f81f80f076efffffffffffff7ff6e264060060"],"♦":["0701f81f01f87fc7ffffffffffe7fe3fc3f83f81f00f0040","0201f01f83f87f8ffcffdffe7ffffe3fe3fc3f81e0050020","0400c01f01f83fc7fcffeffefff7fe7fe3fc3f81f81f00c0","0601f03f83f83fc3fc7feffefffffe7fc3fc3f81f01f0050","0d00e83f87fe7feffffffffffff7ff3fe3fe2f81f80f0080","1e03f01f07fe7feffdffffffffd7ff3fe7fe3f40f81e00c0","0780fc3fe3fe7fe7feffffffffd7ff7fe3fe3ff1fe04c030","0401f01f83fc7fe7feffeffeffe7ff7fe3fe2f81f80e00a0","0700f01f83fc7fe7fe7fffffffffffffe3fc3f83e81f00a0","0601e01f01fc3fcffe7fffff7fe7fe3fc7f81f81f00f0040","0c01e03f07f87f87f8ffefffffe7fcff87fc5f03f01e0140","0300f81f83fe7fcbff7ffffefff7ff7fc1fc2f81f00a0020"]}};
  const unhex = h => [...h].map(c => parseInt(c, 16).toString(2).padStart(4, '0')).join('');
  const T = { R: {}, S: {} };
  for (const k in TILE.R) T.R[k] = TILE.R[k].map(t => ({ b: unhex(t), ar: null }));
  for (const k in TILE.S) T.S[k] = TILE.S[k].map(t => ({ b: unhex(t), ar: null }));

  /* templates for printed text: rendered once from the fonts this device has */
  let TXT = null;
  function textTemplates() {
    if (TXT) return TXT;
    TXT = { R: {}, S: {} };
    const cv = document.createElement('canvas'); cv.width = 120; cv.height = 120; const cx = cv.getContext('2d', { willReadFrequently: true });
    const fonts = ['Roboto', 'Arial', 'Helvetica', 'Verdana', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Georgia', 'sans-serif', 'serif'];
    const chars = { A: 'A', K: 'K', Q: 'Q', J: 'J', T: 'T', '9': '9', '8': '8', '7': '7', '6': '6', '5': '5', '4': '4', '3': '3', '2': '2', '1': '1', '0': '0' };
    const suits = { '♠': '♠', '♥': '♥', '♦': '♦', '♣': '♣' };
    const add = (bag, key, ch, font, weight) => {
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, 120, 120); cx.fillStyle = '#000'; cx.font = `${weight} 80px ${font}`; cx.textBaseline = 'middle'; cx.fillText(ch, 20, 60);
      const d = cx.getImageData(0, 0, 120, 120).data; const px = []; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let i = 0; i < 120 * 120; i++) if (d[i * 4] < 128) { const x = i % 120, y = (i / 120) | 0; px.push(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (!px.length) return;
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      (bag[key] = bag[key] || []).push({ b: bits(px, 120, x0, y0, w, h), ar: w / h });
    };
    for (const f of fonts) for (const wt of ['400', '700']) { for (const k in chars) add(TXT.R, k, chars[k], f, wt); for (const k in suits) add(TXT.S, k, suits[k], f, wt); }
    return TXT;
  }

  function bits(px, W, x0, y0, w, h) {
    const cnt = new Float32Array(GW * GH), area = new Float32Array(GW * GH);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) area[Math.min(GH - 1, (y * GH / h) | 0) * GW + Math.min(GW - 1, (x * GW / w) | 0)]++;
    for (const p of px) { const x = p % W - x0, y = ((p / W) | 0) - y0; cnt[Math.min(GH - 1, (y * GH / h) | 0) * GW + Math.min(GW - 1, (x * GW / w) | 0)]++; }
    let s = ''; for (let i = 0; i < GW * GH; i++) s += cnt[i] / Math.max(1, area[i]) > 0.3 ? '1' : '0';
    return s;
  }
  const ham = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
  function nearest(bag, keys, b, ar) {
    let best = null, bd = 1e9;
    for (const k of keys) for (const t of bag[k] || []) { const d = ham(b, t.b) + (ar != null && t.ar != null ? Math.abs(Math.log(ar / t.ar)) * 40 : 0); if (d < bd) { bd = d; best = k; } }
    return { k: best, d: bd };
  }

  /* ---- image → glyphs ---- */
  function raster(img, s, deep = 1) {
    const W = Math.round(img.naturalWidth * s), H = Math.round(img.naturalHeight * s);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx = cv.getContext("2d", { willReadFrequently: true });
    cx.imageSmoothingQuality = "high"; cx.drawImage(img, 0, 0, W, H);
    const d = cx.getImageData(0, 0, W, H).data;
    cv.width = cv.height = 0; // free the canvas memory at once
    const flat = flatten(d, W, H, deep);
    return { W, H, d, img, s, flat, deep };
  }
  /* a photo of a screen or of paper: the white is grey and uneven (light, shadow, the screen's own glow). Each part of
     the picture is lightened by its own paper colour (the bright value around it), so the paper becomes white and the
     print stays dark and red; with deep > 1 the grey edges of thin print are darkened too. A screenshot, already white,
     is left as it is (returns false). */
  function flatten(d, W, H, deep) {
    const N = W * H; let white = 0;
    for (let i = 0; i < N; i += 7) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; if (Math.min(r, g, b) > 215 && Math.max(r, g, b) - Math.min(r, g, b) < 40) white++; }
    if (white / (N / 7) > 0.35) return false;
    const B = Math.max(16, Math.round(W / 40)), bw = Math.ceil(W / B), bh = Math.ceil(H / B), bg = new Float32Array(bw * bh), hist = new Uint32Array(256);
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      hist.fill(0); let n = 0;
      for (let y = by * B; y < Math.min(H, by * B + B); y += 2) for (let x = bx * B; x < Math.min(W, bx * B + B); x += 2) { const i = (y * W + x) * 4; hist[Math.max(d[i], d[i + 1], d[i + 2])]++; n++; }
      // the paper is the bright majority of the block: its 80th percentile
      let k = 255, acc = 0; const want = n * 0.2; while (k > 0 && acc + hist[k] < want) acc += hist[k--];
      bg[by * bw + bx] = k;
    }
    // a block that is mostly print or a dark frame takes the paper colour of its brighter neighbours
    const bg2 = bg.slice();
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { let m = bg[by * bw + bx]; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = bx + dx, y = by + dy; if (x >= 0 && y >= 0 && x < bw && y < bh) m = Math.max(m, bg[y * bw + x]); } bg2[by * bw + bx] = m; }
    for (let y = 0; y < H; y++) {
      const fy = Math.min(bh - 1, Math.max(0, y / B - 0.5)), y0 = Math.floor(fy), y1 = Math.min(bh - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < W; x++) {
        const fx = Math.min(bw - 1, Math.max(0, x / B - 0.5)), x0 = Math.floor(fx), x1 = Math.min(bw - 1, x0 + 1), tx = fx - x0;
        const p = (bg2[y0 * bw + x0] * (1 - tx) + bg2[y0 * bw + x1] * tx) * (1 - ty) + (bg2[y1 * bw + x0] * (1 - tx) + bg2[y1 * bw + x1] * tx) * ty;
        if (p < 90) continue;   // a dark area (a frame, the desk): no paper there
        const f = 250 / p, i = (y * W + x) * 4, v = c => Math.max(0, Math.min(255, 250 - (250 - c * f) * deep));
        d[i] = v(d[i]); d[i + 1] = v(d[i + 1]); d[i + 2] = v(d[i + 2]);
      }
    }
    return true;
  }
  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const W = img.naturalWidth;
        const im = raster(img, W > 1400 ? 1400 / W : W < 520 ? 2 : 1);
        URL.revokeObjectURL(url);
        res(im);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("This file could not be opened as a picture.")); };
      img.src = url;
    });
  }
  function glyphs(im, soft) {
    const { W, H, d } = im, N = W * H;
    // 1 white, 2 dark ink, 3 red ink; "soft" accepts the grey edges of small anti-aliased print. A four-colour deck (green
    // clubs, orange diamonds, as on BridgePlay's own screens): green counts as dark ink, orange as red
    const wMin = soft === 2 ? 185 : soft ? 190 : 215, kMax = soft === 2 ? 180 : soft ? 150 : 120, rd = soft ? 50 : 70;   // 2: a camera frame (blurred thin print)
    const cls = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mn = Math.min(r, g, b), mx = Math.max(r, g, b); if (mn > wMin && mx - mn < 40) cls[i] = 1; else if (r > 120 && r - g > rd && r - b > rd - 10) cls[i] = 3; else if (mx < kMax && mx - mn < 45) cls[i] = 2; else if (g > 70 && g < 200 && g - r > 35 && g - b > 15) cls[i] = 2; }
    const lab = new Int32Array(N).fill(-1), out = [];
    const minH = Math.max(7, Math.round(W / 90));
    for (let i = 0; i < N; i++) {
      if (cls[i] < 2 || lab[i] >= 0) continue;
      const c = cls[i], st = [i], px = []; lab[i] = 1; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      while (st.length) {
        const p = st.pop(), x = p % W, y = (p / W) | 0; px.push(p);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (cls[q] === c && lab[q] < 0) { lab[q] = 1; st.push(q); } }
      }
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      const big = im.cam ? W / 2.2 : W / 6;   // a camera held close to one corner: big print
      if (h > big || w > big || px.length < 12) continue;
      let wh = 0, tot = 0;
      for (let x = x0 - 2; x <= x1 + 2; x++) for (const y of [y0 - 2, y1 + 2]) { if (x < 0 || y < 0 || x >= W || y >= H) continue; tot++; if (cls[y * W + x] === 1) wh++; }
      for (let y = y0 - 2; y <= y1 + 2; y++) for (const x of [x0 - 2, x1 + 2]) { if (x < 0 || y < 0 || x >= W || y >= H) continue; tot++; if (cls[y * W + x] === 1) wh++; }
      if (!tot || wh / tot < 0.55) continue;
      out.push({ c, x0, y0, x1, y1, w, h, px, small: h < minH });
    }
    return out;
  }
  const grow = (m, f) => { m.px = m.px.concat(f.px); m.x0 = Math.min(m.x0, f.x0); m.y0 = Math.min(m.y0, f.y0); m.x1 = Math.max(m.x1, f.x1); m.y1 = Math.max(m.y1, f.y1); m.w = m.x1 - m.x0 + 1; m.h = m.y1 - m.y0 + 1; };
  /* glue split strokes; join "1"+"0" into one glyph */
  function tidy(list, minH, noTen) {
    const frag = list.filter(o => o.h < minH && o.w >= 3), main = list.filter(o => o.h >= minH && o.w >= 2);
    for (const f of frag) { const m = main.find(o => o.c === f.c && f.x0 <= o.x1 + 2 && f.x1 >= o.x0 - 2 && f.y1 >= o.y0 - 3 && f.y0 <= o.y1 + 3); if (m) grow(m, f); }
    const L = main.sort((a, b) => a.x0 - b.x0), used = new Set(), M = [];
    for (const a of L) {
      if (used.has(a)) continue; used.add(a);
      const b = !noTen && a.w <= 0.45 * a.h ? L.find(o => !used.has(o) && o.c === a.c && o.x0 > a.x1 && o.x0 - a.x1 <= Math.max(6, 0.25 * a.h) && Math.abs(o.y0 - a.y0) <= Math.max(4, a.h * 0.15) && Math.abs(o.h - a.h) <= Math.max(5, a.h * 0.2)) : null;
      if (b) { used.add(b); const m = { ...a, px: a.px.slice() }; grow(m, b); m.ten = true; M.push(m); } else M.push(a);
    }
    return M;
  }

  /* ---- 1. card tiles (club app end-of-board screen) ---- */
  function readTiles(im) {
    const W = im.W, all = glyphs(im), M = tidy(all, Math.max(14, W / 41));
    M.sort((a, b) => a.y0 - b.y0);
    const taken = new Set(), cards = [];
    for (const r of M) {
      if (taken.has(r)) continue;
      const s = M.find(o => o !== r && !taken.has(o) && o.c === r.c && o.y0 > r.y1 - 2 && o.y0 - r.y1 < 0.7 * r.h && Math.abs((o.x0 + o.x1) / 2 - (r.x0 + r.x1) / 2) < Math.max(r.w, o.w) * 0.75 && o.h > r.h * 0.55 && o.h < r.h * 1.3);
      if (s) { taken.add(r); taken.add(s); cards.push({ r, s, cx: (r.x0 + r.x1) / 2, cy: r.y0, h: r.h, red: r.c === 3 }); }
    }
    for (const r of M) {
      if (taken.has(r)) continue;
      const nb = cards.filter(p => p.red === (r.c === 3) && Math.abs(p.cy - r.y0) <= r.h * 0.25 && Math.abs(p.h - r.h) <= r.h * 0.25).sort((a, b) => Math.abs(a.cx - r.x0) - Math.abs(b.cx - r.x0))[0];
      if (nb) { taken.add(r); cards.push({ r, s: null, borrow: nb, cx: (r.x0 + r.x1) / 2, cy: r.y0, h: r.h, red: r.c === 3 }); }
    }
    if (cards.length < 30) return null;
    for (const p of cards) {
      const rk = nearest(T.R, Object.keys(T.R), bits(p.r.px, W, p.r.x0, p.r.y0, p.r.w, p.r.h));
      p.rank = p.r.ten ? '10' : rk.k; p.rd = rk.d;
      const src = p.s || (p.borrow && p.borrow.s);
      p.suit = src ? nearest(T.S, p.red ? ['♥', '♦'] : ['♠', '♣'], bits(src.px, W, src.x0, src.y0, src.w, src.h)).k : null;
    }
    // hands by position: top row = North, bottom row = South, middle = West/East
    const ys = cards.map(p => p.cy).sort((a, b) => a - b), tol = Math.max(...cards.map(p => p.h)) * 0.6;
    const top = ys[0], bottom = ys[ys.length - 1];
    const hands = [[], [], [], []];
    for (const p of cards) {
      const seat = p.cy - top <= tol ? 0 : bottom - p.cy <= tol ? 2 : p.cx < W / 2 ? 3 : 1;
      hands[seat].push(p);
    }
    return { kind: 'tiles', hands: hands.map(h => h.map(p => ({ rank: p.rank, suit: p.suit }))) };
  }

  /* ---- 2. printed hand record ---- */
  /* the ranks of one suit are printed from high to low: pick the best strictly descending reading ("1" + "0" counts as a ten) */
  const ORD = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"];
  function tokens(gs) {
    const tok = [];
    for (let i = 0; i < gs.length; i++) {
      const g = gs[i], n = gs[i + 1];
      if (n && g.rank.k === "1" && n.rank.k === "0") { tok.push(Object.fromEntries(ORD.map(k => [k, k === "T" ? 0 : 999]))); i++; continue; }
      tok.push(Object.fromEntries(ORD.map(k => [k, k === "T" ? Math.min(g.dist.T, g.dist["1"] + 20) : g.dist[k]])));
    }
    return tok;
  }
  /* one suit across the four hands: the 13 ranks are split between the lines, each line high to low */
  function solveSuit(lines) {
    const n = lines.map(t => t.length), key = p => p.join(","), INF = 1e9;
    let cur = new Map([[key([0, 0, 0, 0]), { c: 0, p: [0, 0, 0, 0], a: [[], [], [], []] }]]);
    for (let r = 0; r < 13; r++) {
      const nxt = new Map();
      for (const st of cur.values()) for (let h = 0; h < 4; h++) {
        if (st.p[h] >= n[h]) continue;
        const c = st.c + lines[h][st.p[h]][ORD[r]], p = st.p.slice(); p[h]++;
        const k = key(p), o = nxt.get(k);
        if (!o || c < o.c) { const a = st.a.map(x => x.slice()); a[h].push(ORD[r]); nxt.set(k, { c, p, a }); }
      }
      cur = nxt;
    }
    const fin = cur.get(key(n));
    return fin ? fin.a : null;
  }
  function decode(gs) {
    const tok = [];
    for (let i = 0; i < gs.length; i++) {
      const g = gs[i], n = gs[i + 1];
      if (n && g.rank.k === "1" && n.rank.k === "0") { tok.push(Object.fromEntries(ORD.map(k => [k, k === "T" ? 0 : 999]))); i++; continue; }
      tok.push(Object.fromEntries(ORD.map(k => [k, k === "T" ? Math.min(g.dist.T, g.dist["1"] + 20) : g.dist[k]])));
    }
    const n = tok.length; if (!n) return [];
    if (n > 13) return tok.map(t => ORD.reduce((a, k) => t[k] < t[a] ? k : a, "A"));
    const INF = 1e9, dp = [...Array(n)].map(() => new Array(13).fill(INF)), from = [...Array(n)].map(() => new Array(13).fill(-1));
    for (let r = 0; r < 13; r++) dp[0][r] = tok[0][ORD[r]];
    for (let i = 1; i < n; i++) for (let r = 0; r < 13; r++) { let b = INF, bi = -1; for (let q = 0; q < r; q++) if (dp[i - 1][q] < b) { b = dp[i - 1][q]; bi = q; } if (bi >= 0) { dp[i][r] = b + tok[i][ORD[r]]; from[i][r] = bi; } }
    let r = 0; for (let q = 1; q < 13; q++) if (dp[n - 1][q] < dp[n - 1][r]) r = q;
    if (dp[n - 1][r] >= INF) return tok.map(t => ORD.reduce((a, k) => t[k] < t[a] ? k : a, "A"));
    const out = new Array(n); for (let i = n - 1; i >= 0; i--) { out[i] = ORD[r]; r = from[i][r]; }
    return out;
  }
  function readRecord(im) {
    const W = im.W, X = textTemplates();
    const raw = glyphs(im, true);
    if (raw.length < 20) return null;
    const hs = raw.map(o => o.h).sort((a, b) => a - b), medH = hs[hs.length >> 1];
    const M0 = tidy(raw, Math.max(6, medH * 0.45), true), M = [];
    // letters printed close together can touch ("KJ"): cut glyphs that are too wide at their thinnest columns
    for (const o of M0) {
      if (o.c === 3 || o.w < o.h * 0.95) { M.push(o); continue; }
      const one = o => { const b = bits(o.px, W, o.x0, o.y0, o.w, o.h), ar = o.w / o.h; return Math.min(nearest(X.R, Object.keys(X.R), b, ar).d, nearest(X.S, ["♠", "♣"], b, ar).d); };
      const cut = (o, k) => {
        const col = new Array(o.w).fill(0); for (const p of o.px) col[p % W - o.x0]++;
        const cuts = [];
        for (let i = 1; i < k; i++) { const c = Math.round(o.w * i / k), r = Math.max(1, Math.round(o.w / k * 0.35)); let b = c; for (let x = c - r; x <= c + r; x++) if (x > 0 && x < o.w && col[x] < col[b]) b = x; cuts.push(b); }
        const edges = [0, ...cuts, o.w], parts = [];
        for (let i = 0; i < k; i++) {
          const px = o.px.filter(p => { const x = p % W - o.x0; return x >= edges[i] && x < edges[i + 1]; }); if (px.length < 8) return null;
          let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (const p of px) { const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          parts.push({ c: o.c, px, x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 });
        }
        return parts;
      };
      let best = [o], bc = one(o);
      for (let k = 2; k <= Math.min(4, Math.ceil(o.w / (o.h * 0.45))); k++) {
        const parts = cut(o, k); if (!parts) continue;
        const c = parts.reduce((a, p) => a + one(p), 0) / k + 6;
        if (c < bc) { bc = c; best = parts; }
      }
      M.push(...best);
    }
    // classify every glyph as a suit symbol or a rank character
    for (const o of M) {
      const b = bits(o.px, W, o.x0, o.y0, o.w, o.h), ar = o.w / o.h;
      const su = nearest(X.S, o.c === 3 ? ['♥', '♦'] : ['♠', '♣'], b, ar), su2 = nearest(T.S, o.c === 3 ? ['♥', '♦'] : ['♠', '♣'], b, null);
      o.suit = su2.d < su.d ? su2 : su;
      o.rank = nearest(X.R, Object.keys(X.R), b, ar);
      o.dist = {}; for (const k of Object.keys(X.R)) o.dist[k] = nearest(X.R, [k], b, ar).d;
      o.isSuit = o.c === 3 ? o.suit.d < 70 : o.suit.d + 8 < o.rank.d;
    }
    // text lines, built from left to right: a glyph joins the line whose last glyph stands just before it at about the
    // same height (the nearest one). Lines are local, so West's and East's lines stay apart even in a slightly tilted
    // photo, where a line drifts up or down across the page.
    const L = M.slice().sort((a, b) => a.x0 - b.x0), lines = [];
    for (const o of L) {
      const cy = (o.y0 + o.y1) / 2;
      let ln = null, bd = 1e9;
      for (const l of lines) {
        const last = l.g[l.g.length - 1], lcy = (last.y0 + last.y1) / 2, gap = o.x0 - last.x1, dy = Math.abs(lcy - cy), h = Math.max(last.h, o.h);
        if (gap < -h * 0.3 || gap > h * 1.6 || dy > h * 0.45) continue;
        const sc = dy + Math.max(0, gap) * 0.2; if (sc < bd) { bd = sc; ln = l; }
      }
      if (ln) { ln.g.push(o); ln.h = Math.max(ln.h, o.h); } else lines.push({ cy, h: o.h, g: [o] });
    }
    // a hand line: a suit symbol followed by rank characters; one text line may hold two hands (West and East)
    const hl = [];
    for (const l of lines) {
      const g = l.g.sort((a, b) => a.x0 - b.x0);
      for (let i = 0; i < g.length; i++) {
        if (!g[i].isSuit) continue;
        // what follows the symbol closely is its ranks: a black glyph there is a rank even when it looks a little like
        // ♠ or ♣ (a blurred 7 or 8 in a photo); only a red symbol or a wide gap ends the line
        const sym = g[i], ranks = []; let last = sym, j = i + 1;
        for (; j < g.length && !(g[j].isSuit && g[j].c === 3); j++) {
          if (g[j].x0 - last.x1 > Math.max(sym.h, g[j].h) * 1.6) break;
          if (g[j].rank.d > 110) break;
          ranks.push(g[j]); last = g[j];
        }
        if (ranks.length) i = j - 1;
        hl.push({ x: sym.x0, y: (sym.y0 + sym.y1) / 2, h: sym.h, red: sym.c === 3, su: sym.suit.k, ranks: decode(ranks), toks: tokens(ranks) });
      }
    }
    // four lines under each other, two black and two red = one hand: ♠ ♥ ♦ ♣ in a hand record, ♠ ♥ ♣ ♦ on screens that
    // alternate the colours (BridgePlay's own deal view); each line's suit comes from the order, checked by its symbol
    hl.sort((a, b) => a.y - b.y);
    const used = new Set(), groups = [];
    for (const a of hl) {
      if (used.has(a)) continue;
      const col = hl.filter(o => !used.has(o) && Math.abs(o.x - a.x) < a.h * 0.8 && o.y >= a.y).sort((p, q) => p.y - q.y);
      if (col.length < 4) continue;
      const four = col.slice(0, 4), gap = four[1].y - four[0].y;
      if (gap <= 0 || four.some((o, i) => i && Math.abs((o.y - four[i - 1].y) - gap) > gap * 0.45)) continue;
      const pat = four.map(o => o.red ? 'r' : 'b').join('');
      if (pat !== 'brrb' && pat !== 'brbr') continue;
      const ord = pat === 'brrb' ? ['♠', '♥', '♦', '♣'] : ['♠', '♥', '♣', '♦'];
      // the symbols themselves, when they name four different suits of the right colours, decide the order
      const sym = four.map(o => o.su);
      const symOK = new Set(sym).size === 4 && four.every(o => (o.su === '♥' || o.su === '♦') === o.red);
      four.forEach((o, i) => { o.su = symOK ? sym[i] : ord[i]; });
      four.forEach(o => used.add(o));
      groups.push({ x: a.x, y: four[0].y, lines: four });
    }
    if (groups.length < 3) return null;
    // compass: North top, South bottom, West left, East right
    const g4 = groups.slice(0, 4), seats = [null, null, null, null];
    const byY = g4.slice().sort((a, b) => a.y - b.y);
    seats[0] = byY[0];
    if (g4.length === 4) { seats[2] = byY[3]; const mid = [byY[1], byY[2]].sort((a, b) => a.x - b.x); seats[3] = mid[0]; seats[1] = mid[1]; }
    else { const rest = byY.slice(1).sort((a, b) => a.x - b.x); if (Math.abs(rest[0].y - rest[1].y) < rest[0].lines[0].h * 2) { seats[3] = rest[0]; seats[1] = rest[1]; } else { seats[2] = byY[2]; seats[byY[1].x < byY[0].x ? 3 : 1] = byY[1]; } }
    // with all four hands found and 13 cards in a suit, choose the split that uses every rank once
    const SU = ['♠', '♥', '♦', '♣'], lineOf = (g, su) => g.lines.find(l => l.su === su);
    if (seats.every(Boolean)) for (const su of SU) {
      const L4 = seats.map(g => lineOf(g, su)); if (L4.some(l => !l)) continue;
      const ls = L4.map(l => l.toks);
      if (ls.reduce((a, t) => a + t.length, 0) !== 13) continue;
      const sol = solveSuit(ls); if (sol) L4.forEach((l, s) => { l.ranks = sol[s]; });
    }
    const box = seats.every(Boolean) ? compass(im, seats) : null;
    return { kind: 'record', ...(box || {}), hands: seats.map(g => g ? g.lines.flatMap(l => l.ranks.map(rk => ({ rank: rk === 'T' ? '10' : rk, suit: l.su }))) : null) };
  }

  /* the compass box between the four hands of a hand record: the dealer (a filled black disc with the seat letter,
     on the side of that seat) and the vulnerability (the red triangles: North/South, East/West) */
  function compass(im, seats) {
    const { W, H, d } = im, [N, E, S, Wt] = seats, h = N.lines[0].h;
    const x0 = Math.round(Wt.x + 3 * h), x1 = Math.round(E.x - 0.2 * h), y0 = Math.round(N.lines[3].y + h), y1 = Math.round(S.lines[0].y - h);
    if (x1 - x0 < 2 * h || y1 - y0 < 2 * h || x0 < 0 || y0 < 0 || x1 >= W || y1 >= H) return null;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, out = {};
    // the dealer: the biggest dark, round, well-filled shape in the box
    const dark = i => { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mx = Math.max(r, g, b); return mx < 110 && mx - Math.min(r, g, b) < 45; };
    const seen = new Uint8Array(W * H); let best = null;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x; if (seen[i] || !dark(i)) continue;
      const st = [i]; seen[i] = 1; let n = 0, a0 = x, a1 = x, b0 = y, b1 = y;
      while (st.length) { const p = st.pop(), px = p % W, py = (p / W) | 0; n++; if (px < a0) a0 = px; if (px > a1) a1 = px; if (py < b0) b0 = py; if (py > b1) b1 = py;
        for (const q of [p - 1, p + 1, p - W, p + W]) { const qx = q % W, qy = (q / W) | 0; if (qx < x0 || qx > x1 || qy < y0 || qy > y1 || seen[q] || !dark(q)) continue; seen[q] = 1; st.push(q); } }
      const w = a1 - a0 + 1, hh = b1 - b0 + 1, fill = n / (w * hh);
      if (w < 0.6 * h || w > 3 * h || Math.abs(w - hh) > 0.25 * Math.max(w, hh) || fill < 0.5 || fill > 0.92) continue;
      if (!best || n > best.n) best = { n, x: (a0 + a1) / 2, y: (b0 + b1) / 2 };
    }
    if (best) { const dx = (best.x - cx) / (x1 - x0), dy = (best.y - cy) / (y1 - y0); out.dealer = Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 0 : 2) : (dx > 0 ? 1 : 3); }
    // the vulnerability: the colour of the four triangles, halfway between the middle and each side
    const red = (px, py) => { let rr = 0, n = 0; for (let y = Math.round(py) - 3; y <= py + 3; y++) for (let x = Math.round(px) - 3; x <= px + 3; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = (y * W + x) * 4; n++; if (d[i] > 140 && d[i] - d[i + 1] > 60 && d[i] - d[i + 2] > 50) rr++; } return n && rr / n > 0.6; };
    const hx = (x1 - x0) * 0.3, hy = (y1 - y0) * 0.3;
    const ns = red(cx, cy - hy) || red(cx, cy + hy), ew = red(cx - hx, cy) || red(cx + hx, cy);
    out.vul = (ns ? 1 : 0) + (ew ? 2 : 0);
    return out;
  }
  /* ---- 3. real playing cards: the corner index (rank above suit) of each card, in a photo or a camera frame ---- */
  /* templates from the tournament cards with the Duplimate barcode (Jannersten), 12x16 bitmaps (hex) : width/height */
  const CARD = {"R":{"T":["1f030c404402402c02c02c02c02802c024064046043f80e0:0.440"],"3":["7b8f3c80c00600601c0380bc01e006006002806c06fbc3b0:0.400","3f871c40c00400401c03807801e006006006c06c0e7fc1f0:0.440"],"5":["3fe3fe2006006007f87fc60e003003003403e076067fc0f0:0.480","3fe7fc6006006007f8fbce0e006003003c06c06e0c7fc1f0:0.480"],"7":["ffe7fe00e00c0180300700600e00c00c0080180180180100:0.458","ffeffe01e0180380300600600c00c0080180180300300300:0.458"],"9":["3f871ce06c06c07c07c07e0f7ff1f3006006c0e61c7f8040:0.462","1f879c606c06c02c03c076077ff3f3002006c0e60c7f80e0:0.462"],"K":["e1ee3cc30c30ce0cc0fc0fc0fe0c60c20c38c18c1ce1fe0e:0.538","f1ee3c4384304e0ec0fc0fe0fe0e30c30c1841ce0ef0fe0e:0.538"],"Q":["7fce1ec06807803803803803803803803fe7cfee3e7ff003:0.500","3f871ee06c06c07c03c03c03c03c03c06fe6e7e73c3ff003:0.538"],"A":["0600600e00e00b01b01901181183f83fc30c604604e0fe07:0.615","0400e00e00e01a01b01301103183f83f820c60c604e0ff0f:0.640","0400e00e00e01a01b01301301183f83fc60c60c604f0f60f:0.615","0400600e00e00b00901901901183f83f820c20c604f0fe0f:0.654"]},"S":{"♥":["30879efffffffffffffff000ffe7fc3fc1f80f80f0060000:1.071","30cfbefffffffffffffff000fffffe7fc3f81f00e0060000:1.000","61cfbefffffffffffffff000ffeffc7fc3f81e00e0040000:1.000","708fbeffefffffffffffe000ffe7fc3f81f81f00e00c0000:1.071"],"♣":["0600f00f00000f00f0060000220ffefff000f9fd1f60e000:1.167","0601f01f00001f00f0060000060ffffff000f9f30f606000:1.083","0e01f01f80001f00f0060000046fffffe000f1f50fe0e000:1.083"],"♠":["0400e01e03f07f8ffeffeffefffffeffe65c0400600e0000:0.933","0400400e01f07f8ffcffefffffffffffee5c0400c00e0000:0.933","0600e01e03f87fcffefff000ffffffffef7e0400600e0000:1.000"],"♦":["0700f01f83fc7fe7feffffff7ff7fe3fc1f80f80f0060000:0.800"]}};
  const CT = { R: {}, S: {} };
  for (const g of ['R', 'S']) for (const k in CARD[g]) CT[g][k] = CARD[g][k].map(t => { const [h, ar] = t.split(':'); return { b: unhex(h), ar: +ar }; });
  const RANKS13 = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
  /* every card index in the picture: { rank, suit, x, y, h, d } (d: how far from the templates; lower is surer). A rank
     glyph with a suit glyph of the same colour just below it, about half its height: the corner of a card. Upside-down
     corners and the pips in the middle of the card do not look like that, or do not look like a rank, and are left out. */
  /* the player's own deck, taught card by card in front of the camera (Dealer → Teach the deck): its rank and suit
     shapes are used for camera frames instead of the built-in ones, which fit only some decks */
  let DECK = null;
  function setDeck(d) {
    DECK = null; if (!d || !d.R) return;
    const conv = o => { const r = {}; for (const k in o || {}) r[k] = o[k].map(t => ({ b: t.b, ar: t.ar })); return r; };
    DECK = { R: conv(d.R), S: conv(d.S) };
  }
  function readCards(im, maxD, soft) {
    const W = im.W, X = textTemplates(), lim = maxD || 70, own = im.cam && DECK;
    const raw = glyphs(im, soft === 2 ? 2 : !!soft).filter(o => o.h >= 8 && o.w >= 2);
    const M = tidy(raw, 6);
    const ranksOf = o => {
      if (o.ten && !(own && !own.R.T)) return { k: 'T', d: 0 };
      const b = bits(o.px, W, o.x0, o.y0, o.w, o.h), ar = o.w / o.h;
      const a = nearest(CT.R, Object.keys(CT.R), b, ar), t = nearest(X.R, RANKS13.concat(['0']), b, ar);
      let best = a.d <= t.d ? a : t;
      if (best.k === '0') best = { k: 'T', d: best.d };
      if (own) { const o2 = nearest(own.R, Object.keys(own.R), b, ar); if (o2.d < best.d) best = o2; }   // the taught deck, when it fits better
      return best;
    };
    const out = [];
    for (const r of M) {
      if (r.h < 10) continue;
      const s = M.find(o => o !== r && o.c === r.c && o.y0 > r.y1 - 3 && o.y0 - r.y1 < 0.6 * r.h && Math.abs((o.x0 + o.x1) / 2 - (r.x0 + r.x1) / 2) < Math.max(r.w, o.w) * 0.8 && o.h > r.h * 0.3 && o.h < r.h * 0.85);
      if (!s) continue;
      const rk = ranksOf(r); if (!RANKS13.includes(rk.k) || rk.d > lim) continue;
      const b = bits(s.px, W, s.x0, s.y0, s.w, s.h), keys = r.c === 3 ? ['♥', '♦'] : ['♠', '♣'], ar = s.w / s.h;
      const ownS = own && keys.every(k => own.S[k]);
      const su = [nearest(CT.S, keys, b, ar), nearest(X.S, keys, b, ar), nearest(T.S, keys, b, null)].concat(ownS ? [nearest(own.S, keys, b, ar)] : []).sort((p, q) => p.d - q.d)[0];
      if (su.d > lim * 1.3) continue;
      if (r.c !== 3) { const k = blackSuit(s, W); if (k) su.k = k; }
      out.push({ rank: rk.k === 'T' ? '10' : rk.k, suit: su.k, x: r.x0, y: r.y0, h: r.h, d: rk.d + su.d });
    }
    return out;
  }
  /* teaching the deck: the biggest card corner (a rank with its suit just below, the same colour) in a camera frame,
     as shapes: { r: rank bits, rar, s: suit bits, sar, red, h, ten } */
  function cornerCanvas(cv) {
    const im = fromCanvas(cv), W = im.W; let best = null;
    for (const soft of [false, true, 2]) {
      const M = tidy(glyphs(im, soft).filter(o => o.h >= 8 && o.w >= 2), 6);
      for (const r of M) {
        if (r.h < 14 || (best && r.h <= best.h)) continue;
        const s = M.find(o => o !== r && o.c === r.c && o.y0 > r.y1 - 3 && o.y0 - r.y1 < 0.6 * r.h && Math.abs((o.x0 + o.x1) / 2 - (r.x0 + r.x1) / 2) < Math.max(r.w, o.w) * 0.8 && o.h > r.h * 0.3 && o.h < r.h * 0.85);
        if (!s) continue;
        best = { r: bits(r.px, W, r.x0, r.y0, r.w, r.h), rar: r.w / r.h, s: bits(s.px, W, s.x0, s.y0, s.w, s.h), sar: s.w / s.h, red: r.c === 3, h: r.h, ten: !!r.ten };
      }
    }
    return best;
  }
  /* read twice, with strict and with soft ink (blurred or dim pictures): at each corner the surer reading; then a card
     seen twice (both upper corners) once */
  function readCardsBest(im) {
    const all = readCards(im, 70, false).concat(readCards(im, 70, true), im.cam ? readCards(im, 70, 2) : []), spots = [];
    for (const c of all.sort((a, b) => a.d - b.d)) if (!spots.some(o => Math.abs(o.x - c.x) < c.h * 0.6 && Math.abs(o.y - c.y) < c.h * 0.6)) spots.push(c);
    const by = new Map(); for (const c of spots) { const k = c.rank + c.suit; if (!by.has(k) || by.get(k).d > c.d) by.set(k, c); }
    return [...by.values()];
  }
  /* ♠ or ♣ by the outline, which small blurred symbols keep better than their inside: a spade widens steadily from its
     point (at a third of its height it is already over half its width); a club has a round top lobe, then a narrow neck
     above the side lobes */
  function blackSuit(s, W) {
    if (s.h < 7) return null;
    const rows = new Array(s.h).fill(0).map(() => [1e9, -1]);
    for (const p of s.px) { const x = p % W - s.x0, y = ((p / W) | 0) - s.y0; if (x < rows[y][0]) rows[y][0] = x; if (x > rows[y][1]) rows[y][1] = x; }
    const wd = q => { const y = Math.min(s.h - 1, Math.round(q * (s.h - 1))), w = rows[y]; return w[1] < 0 ? 0 : (w[1] - w[0] + 1) / s.w; };
    const top = (wd(0.2) + wd(0.3)) / 2, neck = Math.min(wd(0.35), wd(0.4), wd(0.45), wd(0.5));
    if (top >= 0.55 && wd(0.4) >= 0.75) return '♠';
    if (top < 0.55 && neck < 0.5) return '♣';
    return null;
  }
  /* a camera sees white card paper bluish or yellowish (its white balance, the room's light): each colour is scaled so
     the paper (the brightest few percent of the frame) comes out neutral white; then the paper counts as white */
  function whiteBalance(d, N) {
    const hs = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)], L = new Uint32Array(256); let n = 0;
    for (let i = 0; i < N; i += 3) { const k = i * 4, l = (d[k] + d[k + 1] + d[k + 2]) / 3 | 0; L[l]++; n++; }
    let t = 255, acc = 0; while (t > 0 && acc + L[t] < n * 0.05) acc += L[t--];   // the brightest 5 %: the paper
    let m = 0;
    for (let i = 0; i < N; i += 3) { const k = i * 4; if ((d[k] + d[k + 1] + d[k + 2]) / 3 >= t) { hs[0][d[k]]++; hs[1][d[k + 1]]++; hs[2][d[k + 2]]++; m++; } }
    if (m < 50 || t < 110) return;
    const med = h => { let a = 0, v = 0; while (v < 255 && a + h[v] < m / 2) a += h[v++]; return Math.max(60, v); };
    const f = [0, 1, 2].map(c => 245 / med(hs[c]));
    if (Math.max(...f) / Math.min(...f) < 1.04) return;   // already neutral
    for (let i = 0; i < N; i++) { const k = i * 4; d[k] = Math.min(255, d[k] * f[0]); d[k + 1] = Math.min(255, d[k + 1] * f[1]); d[k + 2] = Math.min(255, d[k + 2] * f[2]); }
  }
  /* a camera frame (a canvas) as a picture to read */
  function fromCanvas(cv) {
    const W = cv.width, H = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    whiteBalance(d, W * H);
    return { W, H, d, img: null, s: 1, flat: flatten(d, W, H, 1), deep: 1, cam: true };
  }
  /* a photo of cards (a file) → [card 0-51 …] with how sure each one is */
  async function readCardsFile(file) {
    const im = await loadImage(file);
    try { return readCardsBest(im).map(c => ({ c: SI[c.suit] * 13 + RI[c.rank], d: c.d, x: c.x, y: c.y })); } finally { im.d = null; if (im.img) { im.img.removeAttribute('src'); im.img = null; } }
  }
  function readCardsCanvas(cv) {
    const im = fromCanvas(cv);
    return readCardsBest(im).map(c => ({ c: SI[c.suit] * 13 + RI[c.rank], d: c.d, x: c.x, y: c.y }));
  }

  /* ---- result → card numbers (0-51) and a PBN code ---- */
  const RI = { '2': 0, '3': 1, '4': 2, '5': 3, '6': 4, '7': 5, '8': 6, '9': 7, '10': 8, J: 9, Q: 10, K: 11, A: 12 }, SI = { '♣': 0, '♦': 1, '♥': 2, '♠': 3 };
  function toCards(res) { return res.hands.map(h => h ? h.filter(c => c.rank in RI && c.suit in SI).map(c => SI[c.suit] * 13 + RI[c.rank]) : null); }
  function pbn(hands) {
    const RT = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
    return 'N:' + hands.map(h => h ? [3, 2, 1, 0].map(s => h.filter(c => ((c / 13) | 0) === s).map(c => c % 13).sort((a, b) => b - a).map(r => RT[r]).join('')).join('.') : '-').join(' ');
  }
  /* the picture is only held in memory while it is read; nothing is written anywhere and every copy is released at the end */
  async function read(file) {
    const im = await loadImage(file);
    try { return readIm(im); } finally { im.d = null; if (im.img) { im.img.removeAttribute("src"); im.img = null; } }
  }
  function readIm(im) {
    let out = null, err = null;
    try { out = readOnce(im); } catch (e) { err = e; }
    const full = r => r ? r.hands.filter(h => h && h.length === 13).length : -1;
    // a photo where a hand is missing: once more with the thin print darkened (it can break apart on grey paper)
    if (im.flat && full(out) < 4 && im.img) {
      const imD = raster(im.img, im.s, 1.3);
      try { const r = readOnce(imD); if (full(r) > full(out)) out = r; } catch (e) {}
      imD.d = null;
    }
    if (!out) throw err;
    return out;
  }
  function readOnce(im) {
    let res = readTiles(im);
    const okT = res && toCards(res).filter(h => h && h.length === 13).length >= 3;
    if (!okT) {
      // printed text: enlarge small print so that letters are about 32 pixels high, then read
      const raw = glyphs(im), hs = raw.map(o => o.h).sort((a, b) => a - b), medH = hs.length ? hs[hs.length >> 1] : 30;
      const f = Math.min(3, Math.max(1, 32 / Math.max(8, medH)));
      const im2 = f > 1.15 ? raster(im.img, im.s * f, im.deep) : im;
      const r2 = readRecord(im2); if (r2) res = r2;
      if (im2 !== im) im2.d = null;
    }
    if (!res) throw new Error('No hands found in this picture. Use the end-of-board screen of the app, or a hand record with ♠ ♥ ♦ ♣ lines.');
    const hands = toCards(res);
    return { kind: res.kind, hands, pbn: pbn(hands), dealer: res.dealer, vul: res.vul };
  }
  return { read, readCardsFile, readCardsCanvas, cornerCanvas, setDeck, _internals: { loadImage, glyphs, readTiles, readRecord, readCards, toCards, pbn } };
})();
