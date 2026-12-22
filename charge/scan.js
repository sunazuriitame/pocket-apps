// JANコード(EAN-13 / EAN-8 / UPC-A)の読み取り。外部ライブラリなし。
const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(s => [...s].map(Number));
const G = L.map(a => [...a].reverse());
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function checksumOk(code) {
  const d = [...code].map(Number), c = d.pop();
  const sum = d.reverse().reduce((t, v, i) => t + v * (i % 2 ? 1 : 3), 0);
  return (10 - sum % 10) % 10 === c;
}
// 明るさの変化が最大になる位置(小数)を、明→暗と暗→明が交互に並ぶ形で返す
function findEdges(l) {
  const n = l.length, d = new Float32Array(n);
  let top = 0;
  for (let i = 1; i < n - 1; i++) { d[i] = l[i + 1] - l[i - 1]; top = Math.max(top, Math.abs(d[i])); }
  const min = Math.max(10, top * 0.12), out = [];
  for (let i = 2; i < n - 2; i++) {
    const a = Math.abs(d[i]);
    if (a < min || a < Math.abs(d[i - 1]) || a <= Math.abs(d[i + 1])) continue;
    const p = Math.abs(d[i - 1]), q = Math.abs(d[i + 1]), k = p - 2 * a + q;
    const e = { x: i + (k ? (p - q) / (2 * k) : 0), dark: d[i] < 0, a }, last = out[out.length - 1];
    if (last && last.dark === e.dark) { if (a > last.a) out[out.length - 1] = e; } else out.push(e);
  }
  return out;
}
function digit(w, i, allowG) {
  const a = w[i], b = w[i + 1], c = w[i + 2], e = w[i + 3], m = (a + b + c + e) / 7;
  let best = null, second = 9;
  for (const [set, name] of allowG ? [[L, 'L'], [G, 'G']] : [[L, 'L']]) for (let v = 0; v < 10; v++) {
    const p = set[v];
    // 同じ向きのエッジ間の距離はピンボケに強いので重く見る
    const err = ((a + b) / m - p[0] - p[1]) ** 2 + ((b + c) / m - p[1] - p[2]) ** 2 +
      0.25 * ((a / m - p[0]) ** 2 + (b / m - p[1]) ** 2 + (c / m - p[2]) ** 2 + (e / m - p[3]) ** 2);
    if (!best || err < best.err) { if (best) second = best.err; best = { v, name, err }; } else if (err < second) second = err;
  }
  return best.err < 0.7 && second - best.err > 0.05 ? best : null;
}
function decodeWidths(w, half) {
  const count = half * 8 + 11, mods = half * 14 + 11;
  for (let s = 0; s + count <= w.length; s++) {
    if (!w.bar(s)) continue;
    let total = 0;
    for (let i = 0; i < count; i++) total += w[s + i];
    const m = total / mods, mid = s + 3 + half * 4, end = mid + 5 + half * 4;
    const near = (i, k, n) => { let t = 0; for (let j = 0; j < k; j++) t += w[i + j]; return Math.abs(t / m - n) < n * 0.3; };
    if (m < 1 || !near(s, 3, 3) || !near(mid, 5, 5) || !near(end, 3, 3)) continue;
    // 両端の余白
    if ((s > 0 && w[s - 1] < 4 * m) || (s + count < w.length && w[s + count] < 4 * m)) continue;
    let code = '', par = '', ok = true;
    for (let k = 0; k < half * 2 && ok; k++) {
      const i = k < half ? s + 3 + k * 4 : mid + 5 + (k - half) * 4;
      const r = near(i, 4, 7) && digit(w, i, half === 6 && k < half);
      if (!r) ok = false; else { code += r.v; if (k < half) par += r.name; }
    }
    if (!ok) continue;
    if (half === 6) { const f = PARITY.indexOf(par); if (f < 0) continue; code = f + code; }
    if (checksumOk(code) && +code) return code;
  }
  return null;
}
function decodeLine(l) {
  const e = findEdges(l);
  if (e.length < 44) return null;
  const w = [];
  for (let i = 1; i < e.length; i++) w.push(e[i].x - e[i - 1].x);
  const r = [...w].reverse();
  w.bar = i => e[i].dark;
  r.bar = i => e[w.length - 1 - i].dark;
  return decodeWidths(w, 6) || decodeWidths(r, 6) || decodeWidths(w, 4) || decodeWidths(r, 4);
}
// 画像全体から複数の線で読み、2本以上で一致した番号だけを返す
function decodeImage({ data, width: W, height: H }) {
  const seen = {};
  const scan = (len, across, at) => {
    for (let k = 1; k < 16; k++) {
      const c = Math.round(across * k / 16), l = new Float32Array(len);
      for (let i = 0; i < len; i++) {
        let t = 0;
        for (let j = -1; j <= 1; j++) { const o = at(i, Math.min(across - 1, Math.max(0, c + j))) * 4; t += data[o] * 0.3 + data[o + 1] * 0.6 + data[o + 2] * 0.1; }
        l[i] = t / 3;
      }
      const code = decodeLine(l);
      // 192で始まるのは書籍の2段目(値段と分類)なので商品番号ではない
      if (code && !code.startsWith('192') && (seen[code] = (seen[code] || 0) + 1) >= 2) return code;
    }
    return null;
  };
  return scan(W, H, (i, c) => c * W + i) || scan(H, W, (i, c) => i * W + c);
}
