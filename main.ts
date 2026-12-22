// Fastest Phone Normalizer — one pass over the raw input bytes.
// Why bytes, not strings: the input is guaranteed ASCII, so decoding
// it, splitting it into 50k line strings and regexing each line would
// allocate far more than the answer is worth. Here the whole file is
// read once into a Buffer and scanned left to right exactly once.
// Digits of the current line collect as values 0-9 in a reused
// 64-byte scratch array (a line holds at most 64 characters), noise
// bytes are skipped in place, and answers are written straight into
// a preallocated output Buffer, so the hot loop allocates nothing.
// The digit test comes first because most bytes are digits; a line
// already known INVALID (bad character, bad extension tail) jumps
// to its LF with Buffer.indexOf, a native memchr, instead of
// walking the rest byte by byte in JS.
// Calling codes are prefix-free, so the first one, two or three
// digits pick at most one row: two flat Int32 tables (100 and 1000
// entries) give O(1) lookup with no hashing and no string keys.
// Each packed row holds code length, trunk flag and a bitmask of
// allowed national lengths, so length validation — including
// Nigeria's non-contiguous 8-or-10 — is a single bit test.
// Trade-off: the output buffer is sized 8x the input (the worst
// case is empty lines answering INVALID), trading a few MB of
// untouched memory for never having to grow or copy it.
// require, not import: with no package.json beside it, an import
// makes Node reparse this file as an ES module at every start.
const { readFileSync, readdirSync, writeFileSync } = require("node:fs");

// Rows: calling code, trunk-0 flag, national-length bitmask (bit n
// set means a national number of n digits is allowed).
const ROWS: number[] = [
  1,0,1024, 20,1,1792, 27,1,512, 30,0,1024, 31,1,512, 32,1,768,
  33,1,512, 34,0,512, 39,0,4032, 40,1,512, 41,1,512, 44,1,1536,
  45,0,256, 46,1,896, 47,0,256, 48,0,512, 49,1,4032, 51,1,768,
  52,0,1024, 55,1,3072, 56,0,512, 60,1,1792, 61,1,512, 64,1,1792,
  65,0,256, 66,1,768, 81,1,1536, 82,1,1792, 84,1,1536, 86,1,3072,
  90,1,1024, 91,1,1024, 92,1,1536, 94,1,512, 212,1,512, 234,1,1280,
  254,1,512, 351,0,512, 353,1,896, 380,1,512, 420,0,512, 852,0,256,
  886,1,768, 966,1,512, 971,1,768, 972,1,768,
];
// Packed row: codeLen | trunk<<2 | mask<<3. Two-digit codes live in
// T2, three-digit codes in T3; code 1 is handled inline.
const T2 = new Int32Array(100);
const T3 = new Int32Array(1000);
for (let i = 0; i < ROWS.length; i += 3) {
  const code = ROWS[i];
  if (code < 10) continue;
  const packed = (code < 100 ? 2 : 3) | (ROWS[i + 1] << 2) | (ROWS[i + 2] << 3);
  if (code < 100) T2[code] = packed; else T3[code] = packed;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = readdirSync(inDir).find((f) => f.endsWith(".in")) as string;
const buf = readFileSync(inDir + "/" + name);
const out = Buffer.allocUnsafe(buf.length * 8 + 16);
const dig = new Uint8Array(64);
let op = 0;
let pos = 0;
const len = buf.length;

while (pos < len) {
  let nd = 0;          // digits collected for this line
  let plus = 0;
  let bad = 0;
  let tail = 0;        // scan stopped at a letter / '#' at i
  let i = pos;
  // Scan the number part until LF, CR, or the first letter / '#'
  // (which starts the extension tail).
  for (;;) {
    if (i >= len) break;
    const c = buf[i];
    if (c >= 48 && c <= 57) { dig[nd++] = c - 48; i++; continue; }
    if (c === 10) { i++; break; }
    if (c === 13) { i += 2; break; } // CR of a CR LF line end
    if (c === 32 || c === 9 || c === 45 || c === 46 || c === 47 ||
        c === 40 || c === 41) { i++; continue; } // noise
    if (c === 43) { // '+': only one, and no digit before it
      if (plus || nd) { bad = 1; break; }
      plus = 1; i++; continue;
    }
    if (c === 35 || ((c | 32) >= 97 && (c | 32) <= 122)) { tail = 1; break; }
    bad = 1; break; // any other character
  }
  if (tail) {
    // Extension tail starting at i: marker, blanks, 1-6 digits,
    // blanks, end of line. Markers: x, ext, ext., extension, #.
    let q = i;
    const c0 = buf[q] | 32;
    if (buf[q] === 35) q++;
    else if (c0 === 120) q++; // x
    else if (c0 === 101 && q + 2 < len &&
             (buf[q + 1] | 32) === 120 && (buf[q + 2] | 32) === 116) {
      q += 3; // ext
      if (q < len && buf[q] === 46) q++; // ext.
      else if (q + 5 < len &&
               (buf[q] | 32) === 101 && (buf[q + 1] | 32) === 110 &&
               (buf[q + 2] | 32) === 115 && (buf[q + 3] | 32) === 105 &&
               (buf[q + 4] | 32) === 111 && (buf[q + 5] | 32) === 110) {
        q += 6; // extension
      }
    } else bad = 1;
    if (!bad) {
      while (q < len && (buf[q] === 32 || buf[q] === 9)) q++;
      let extDigits = 0;
      while (q < len && buf[q] >= 48 && buf[q] <= 57) { q++; extDigits++; }
      while (q < len && (buf[q] === 32 || buf[q] === 9)) q++;
      if (extDigits < 1 || extDigits > 6) bad = 1;
      else if (q < len && buf[q] !== 10 && buf[q] !== 13) bad = 1;
      i = q;
    }
  }
  // Advance past this line: a clean scan already sits past the LF,
  // a good extension tail sits on it, a bad line skips to it.
  if (bad) {
    const nl = buf.indexOf(10, i < len ? i : len);
    pos = nl < 0 ? len : nl + 1;
  } else if (tail) pos = i >= len ? len : i + (buf[i] === 13 ? 2 : 1);
  else pos = i;

  // Decide the answer from dig[0..nd) and plus.
  let start = -1;   // index of first calling-code digit, -1 = INVALID
  let codeLen = 0;
  let natStart = 0; // index of first national digit
  if (!bad && nd > 0) {
    if (plus) start = 0;
    else if (dig[0] === 0) {
      if (nd >= 2 && dig[1] === 0) start = 2;
      else if (nd >= 3 && dig[1] === 1 && dig[2] === 1) start = 3;
    } else if (nd === 10 && dig[0] >= 2) {
      // North American national number: answer is +1 and the digits.
      out[op++] = 43; out[op++] = 49;
      for (let k = 0; k < 10; k++) out[op++] = dig[k] + 48;
      out[op++] = 10;
      continue;
    } else start = 0;
  }
  if (start >= 0) {
    const rem = nd - start;
    let packed = 0;
    let code = 0;
    if (rem >= 1 && dig[start] === 1) { code = 1; packed = 1 | (1024 << 3); }
    else if (rem >= 2 && (packed = T2[dig[start] * 10 + dig[start + 1]])) {
      code = dig[start] * 10 + dig[start + 1];
    } else if (rem >= 3 && (packed = T3[dig[start] * 100 + dig[start + 1] * 10 + dig[start + 2]])) {
      code = dig[start] * 100 + dig[start + 1] * 10 + dig[start + 2];
    }
    if (packed) {
      codeLen = packed & 3;
      natStart = start + codeLen;
      if ((packed & 4) && natStart < nd && dig[natStart] === 0) natStart++;
      const natLen = nd - natStart;
      const mask = packed >> 3;
      if (natLen >= 6 && natLen <= 11 && (mask & (1 << natLen)) &&
          (code === 39 || dig[natStart] !== 0) &&
          (code !== 1 || dig[natStart] >= 2)) {
        out[op++] = 43;
        for (let k = start; k < start + codeLen; k++) out[op++] = dig[k] + 48;
        for (let k = natStart; k < nd; k++) out[op++] = dig[k] + 48;
        out[op++] = 10;
        continue;
      }
    }
  }
  out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65;
  out[op++] = 76; out[op++] = 73; out[op++] = 68; out[op++] = 10;
}
writeFileSync(outDir + "/" + name.slice(0, -3) + ".out", out.subarray(0, op));
