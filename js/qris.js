// ============================================================
// SATSET - QRIS dinamis + pembuat gambar QR (tanpa pustaka luar)
//  1) qrisDinamis(): mengubah QRIS statis menjadi QRIS yang sudah memuat nominal
//  2) buatQr() / qrKeDataUrl(): membuat gambar QR dari teks
// ============================================================
(function (root) {
  'use strict';

  // ---------- 1. QRIS ----------
  function parseTLV(s) {
    const out = [];
    let i = 0;
    while (i + 4 <= s.length) {
      const tag = s.slice(i, i + 2);
      const len = parseInt(s.slice(i + 2, i + 4), 10);
      if (!(len >= 0) || i + 4 + len > s.length) throw new Error('QRIS tidak valid');
      out.push([tag, s.slice(i + 4, i + 4 + len)]);
      i += 4 + len;
    }
    return out;
  }

  function crc16(str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let b = 0; b < 8; b++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  // statis: teks QRIS statis. nominal: angka rupiah. Hasil: teks QRIS dinamis (metode 12 + tag 54 + CRC baru)
  function qrisDinamis(statis, nominal) {
    const s = String(statis || '').trim();
    if (!/^[\x20-\x7E]+$/.test(s)) throw new Error('QRIS tidak valid');
    if (crc16(s.slice(0, -4)) !== s.slice(-4).toUpperCase()) throw new Error('CRC QRIS tidak cocok');
    const jumlah = String(Math.round(Number(nominal)));
    if (!/^[1-9]\d{0,11}$/.test(jumlah)) throw new Error('Nominal tidak valid');

    const items = parseTLV(s)
      .filter(([t]) => t !== '63' && t !== '54')
      .map(([t, v]) => [t, t === '01' ? '12' : v]);   // 11 = statis, 12 = dinamis
    let pos = -1;
    items.forEach(([t], i) => { if (t === '52' || t === '53') pos = i; });
    if (pos < 0) throw new Error('QRIS tidak valid');
    items.splice(pos + 1, 0, ['54', jumlah]);          // tag 54 (nominal) berada setelah tag 53

    const body = items.map(([t, v]) => t + String(v.length).padStart(2, '0') + v).join('') + '6304';
    return body + crc16(body);
  }

  // ---------- 2. Pembuat QR (mode byte, koreksi galat L atau M) ----------
  const ECC_PER_BLOCK = {
    L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  };
  const NUM_BLOCKS = {
    L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  };
  const FORMAT_BITS = { L: 1, M: 0 };
  const MAX_VERSION = 20;

  function rawDataModules(ver) {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const n = Math.floor(ver / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  const dataCodewords = (ver, ecl) =>
    Math.floor(rawDataModules(ver) / 8) - ECC_PER_BLOCK[ecl][ver] * NUM_BLOCKS[ecl][ver];

  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }
  function rsDivisor(degree) {
    const result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 2);
    }
    return result;
  }
  function rsRemainder(data, divisor) {
    const result = new Array(divisor.length).fill(0);
    data.forEach(b => {
      const factor = b ^ result.shift();
      result.push(0);
      divisor.forEach((c, i) => { result[i] ^= gfMul(c, factor); });
    });
    return result;
  }

  function addEccAndInterleave(data, ver, ecl) {
    const numBlocks = NUM_BLOCKS[ecl][ver];
    const eccLen = ECC_PER_BLOCK[ecl][ver];
    const raw = Math.floor(rawDataModules(ver) / 8);
    const numShort = numBlocks - (raw % numBlocks);
    const shortLen = Math.floor(raw / numBlocks);
    const blocks = [];
    const div = rsDivisor(eccLen);
    for (let i = 0, k = 0; i < numBlocks; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
      k += dat.length;
      const ecc = rsRemainder(dat, div);
      if (i < numShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const result = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((b, j) => {
        if (i !== shortLen - eccLen || j >= numShort) result.push(b[i]);
      });
    }
    return result;
  }

  function alignmentPositions(ver) {
    if (ver === 1) return [];
    const n = Math.floor(ver / 7) + 2;
    const size = ver * 4 + 17;
    const step = Math.floor((ver * 8 + n * 3 + 5) / (n * 4 - 4)) * 2;
    const result = [6];
    for (let pos = size - 7; result.length < n; pos -= step) result.splice(1, 0, pos);
    return result;
  }

  const bit = (x, i) => ((x >>> i) & 1) !== 0;

  function buatQr(text, ecl) {
    ecl = ecl === 'L' ? 'L' : 'M';
    const bytes = Array.from(new TextEncoder().encode(String(text)));

    // pilih versi terkecil yang muat
    let ver = 1;
    for (;; ver++) {
      if (ver > MAX_VERSION) throw new Error('Data terlalu panjang untuk QR');
      const countBits = ver < 10 ? 8 : 16;
      if (4 + countBits + bytes.length * 8 <= dataCodewords(ver, ecl) * 8) break;
    }
    const size = ver * 4 + 17;

    // susun bit data
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(0x4, 4);
    put(bytes.length, ver < 10 ? 8 : 16);
    bytes.forEach(b => put(b, 8));
    const capBits = dataCodewords(ver, ecl) * 8;
    put(0, Math.min(4, capBits - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xEC; bits.length < capBits; pad ^= 0xEC ^ 0x11) put(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      data.push(v);
    }
    const codewords = addEccAndInterleave(data, ver, ecl);

    // matriks
    const modules = Array.from({ length: size }, () => new Array(size).fill(false));
    const isFn = Array.from({ length: size }, () => new Array(size).fill(false));
    const setFn = (x, y, dark) => { modules[y][x] = dark; isFn[y][x] = true; };

    function drawFormat(mask) {
      const d = (FORMAT_BITS[ecl] << 3) | mask;
      let rem = d;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const bitsF = ((d << 10) | rem) ^ 0x5412;
      for (let i = 0; i <= 5; i++) setFn(8, i, bit(bitsF, i));
      setFn(8, 7, bit(bitsF, 6));
      setFn(8, 8, bit(bitsF, 7));
      setFn(7, 8, bit(bitsF, 8));
      for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(bitsF, i));
      for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(bitsF, i));
      for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(bitsF, i));
      setFn(8, size - 8, true);
    }
    function drawVersion() {
      if (ver < 7) return;
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const bitsV = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFn(a, b, bit(bitsV, i));
        setFn(b, a, bit(bitsV, i));
      }
    }
    function drawFinder(cx, cy) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          const x = cx + dx, y = cy + dy;
          if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, dist !== 2 && dist !== 4);
        }
      }
    }
    function drawAlign(cx, cy) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }

    for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    drawFinder(3, 3); drawFinder(size - 4, 3); drawFinder(3, size - 4);
    const ap = alignmentPositions(ver);
    ap.forEach((ax, i) => ap.forEach((ay, j) => {
      const sudut = (i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0);
      if (!sudut) drawAlign(ax, ay);
    }));
    drawFormat(0);
    drawVersion();

    // tempatkan data
    let k = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFn[y][x] && k < codewords.length * 8) {
            modules[y][x] = bit(codewords[k >>> 3], 7 - (k & 7));
            k++;
          }
        }
      }
    }

    // topeng (mask)
    function applyMask(mask) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let inv;
          switch (mask) {
            case 0: inv = (x + y) % 2 === 0; break;
            case 1: inv = y % 2 === 0; break;
            case 2: inv = x % 3 === 0; break;
            case 3: inv = (x + y) % 3 === 0; break;
            case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
            case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
            case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
            default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
          }
          if (!isFn[y][x] && inv) modules[y][x] = !modules[y][x];
        }
      }
    }

    function finderCount(h) {
      const n = h[1];
      const core = n > 0 && h[2] === n && h[3] === n * 3 && h[4] === n && h[5] === n;
      return (core && h[0] >= n * 4 && h[6] >= n ? 1 : 0) + (core && h[6] >= n * 4 && h[0] >= n ? 1 : 0);
    }
    function addHistory(len, h) {
      if (h[0] === 0) len += size;
      h.pop();
      h.unshift(len);
    }
    function penalty() {
      let result = 0;
      const garis = (get) => {
        for (let a = 0; a < size; a++) {
          let runColor = false, runLen = 0;
          const h = [0, 0, 0, 0, 0, 0, 0];
          for (let b = 0; b < size; b++) {
            if (get(a, b) === runColor) {
              runLen++;
              if (runLen === 5) result += 3;
              else if (runLen > 5) result++;
            } else {
              addHistory(runLen, h);
              if (!runColor) result += finderCount(h) * 40;
              runColor = get(a, b);
              runLen = 1;
            }
          }
          if (runColor) { addHistory(runLen, h); runLen = 0; }
          runLen += size;
          addHistory(runLen, h);
          result += finderCount(h) * 40;
        }
      };
      garis((a, b) => modules[a][b]);
      garis((a, b) => modules[b][a]);
      for (let y = 0; y < size - 1; y++) {
        for (let x = 0; x < size - 1; x++) {
          const c = modules[y][x];
          if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) result += 3;
        }
      }
      let dark = 0;
      modules.forEach(r => r.forEach(c => { if (c) dark++; }));
      const total = size * size;
      result += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
      return result;
    }

    let best = 0, bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      const p = penalty();
      if (p < bestScore) { bestScore = p; best = m; }
      applyMask(m);
    }
    applyMask(best);
    drawFormat(best);
    return { size, version: ver, modules };
  }

  // Gambar QR (PNG data URL) dengan area putih di sekelilingnya (quiet zone 4 modul)
  function qrKeDataUrl(text, ecl, px) {
    const qr = buatQr(text, ecl);
    const quiet = 4;
    const total = qr.size + quiet * 2;
    const skala = Math.max(2, Math.floor((px || 640) / total));
    const c = document.createElement('canvas');
    c.width = c.height = total * skala;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000000';
    for (let y = 0; y < qr.size; y++) {
      for (let x = 0; x < qr.size; x++) {
        if (qr.modules[y][x]) g.fillRect((x + quiet) * skala, (y + quiet) * skala, skala, skala);
      }
    }
    return c.toDataURL('image/png');
  }

  const api = { qrisDinamis, buatQr, qrKeDataUrl, crc16 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SatsetQRIS = api;
})(typeof window !== 'undefined' ? window : globalThis);
