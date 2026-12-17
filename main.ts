import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

type RGB = [number, number, number];

const W = 1024;
const H = 1024;
const CX = 512;
const CY = 512;

const hex = (s: string): RGB => [
  parseInt(s.slice(0, 2), 16),
  parseInt(s.slice(2, 4), 16),
  parseInt(s.slice(4, 6), 16),
];

const C = {
  bg: hex('090D1A'),
  navy: hex('0A1028'),
  sky: hex('121C46'),
  cream: hex('F4EBD0'),
  orange: hex('E8562A'),
  mustard: hex('F2B33D'),
  sea: hex('0B3A4C'),
  wave: hex('1E8A86'),
  rock: hex('070C1E'),
};

const FONT: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
};

const inCircle = (x: number, y: number, cx: number, cy: number, r: number): boolean => {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
};

const inTrap = (
  x: number,
  y: number,
  topY: number,
  botY: number,
  topHalf: number,
  botHalf: number,
  exp = 0,
): boolean => {
  if (y < topY - exp || y > botY + exp) return false;
  const t = Math.min(1, Math.max(0, (y - topY) / (botY - topY)));
  return Math.abs(x - CX) <= topHalf + (botHalf - topHalf) * t + exp;
};

const star4 = (dx: number, dy: number, radius: number): boolean => {
  return Math.sqrt(Math.abs(dx) / radius) + Math.sqrt(Math.abs(dy) / radius) <= 1;
};

// Arc text metrics: band radii 397..446, 7px cells, 5x7 glyphs, 6-cell advance.
const BAND_IN = 397;
const BAND_OUT = 446;
const CELL = 7;
const ADV = 6;
const R_MID = (BAND_IN + BAND_OUT) / 2;

const arcText = (dx: number, dy: number, r: number, text: string, top: boolean): boolean => {
  if (r < BAND_IN || r > BAND_OUT) return false;
  const cols = text.length * ADV - 1;
  let u: number;
  let row: number;
  if (top) {
    let dphi = Math.atan2(dy, dx) + Math.PI / 2;
    if (dphi > Math.PI) dphi -= Math.PI * 2;
    if (dphi < -Math.PI) dphi += Math.PI * 2;
    u = dphi * R_MID;
    row = Math.floor((BAND_OUT - r) / CELL);
  } else {
    const dphi = Math.atan2(dy, dx) - Math.PI / 2;
    u = -dphi * R_MID;
    row = Math.floor((r - BAND_IN) / CELL);
  }
  const col = Math.floor(u / CELL + cols / 2);
  if (col < 0 || col >= cols) return false;
  const ci = Math.floor(col / ADV);
  const cc = col - ci * ADV;
  if (cc >= 5 || row < 0 || row >= 7) return false;
  const g = FONT[text[ci]];
  if (!g) return false;
  return g[row][cc] === '1';
};

const INNER_STARS: Array<[number, number, 'dot' | 'spark', number]> = [
  [262, 248, 'spark', 15],
  [306, 198, 'dot', 4],
  [242, 268, 'dot', 3],
  [292, 208, 'spark', 8],
  [396, 206, 'dot', 3],
  [444, 250, 'dot', 3],
  [368, 180, 'dot', 3],
  [500, 170, 'dot', 3],
  [566, 226, 'dot', 3],
  [604, 300, 'dot', 3],
  [628, 186, 'spark', 14],
  [686, 232, 'dot', 4],
  [742, 300, 'spark', 10],
  [760, 250, 'dot', 3],
  [706, 296, 'dot', 3],
  [804, 440, 'dot', 3],
  [200, 500, 'dot', 3],
  [300, 520, 'dot', 3],
];

const innerColor = (x: number, y: number, dx: number, dy: number): RGB => {
  let c: RGB = C.sky;

  // Sweeping beacon beams, apex at the lantern.
  const bx = x - CX;
  const by = y - 368;
  const adx = Math.abs(bx);
  if (adx > 0 && Math.abs(by) <= adx * 0.24) c = C.orange;
  if (adx > 0 && Math.abs(by) <= adx * 0.085) c = C.mustard;

  // Crescent moon.
  if (inCircle(x, y, 342, 286, 64) && !inCircle(x, y, 366, 268, 57)) c = C.cream;

  // Stars.
  for (const [sx, sy, kind, size] of INNER_STARS) {
    if (kind === 'dot') {
      if (inCircle(x, y, sx, sy, size)) {
        c = C.cream;
        break;
      }
    } else if (star4(x - sx, y - sy, size)) {
      c = C.cream;
      break;
    }
  }

  // Horizon, sea, waves.
  if (y >= 644) {
    c = y < 650 ? C.cream : C.sea;
    if (y >= 684) {
      const k = Math.floor((y - 684) / 26);
      if ((y - 684) % 26 < 5) {
        const offset = (k % 2) * 28;
        if ((((x + offset) % 56) + 56) % 56 < 28) c = C.wave;
      }
    }
  }

  // Lighthouse reflection on the water.
  const lx = Math.abs(x - CX);
  if (
    (y >= 730 && y < 738 && lx <= 40) ||
    (y >= 748 && y < 754 && lx <= 28) ||
    (y >= 764 && y < 769 && lx <= 18) ||
    (y >= 778 && y < 782 && lx <= 10)
  ) {
    c = C.cream;
  }

  // Rocky outcrop.
  if (y >= 660 && y <= 716) {
    const hw = 78 + ((128 - 78) * (y - 660)) / 56;
    if (lx <= hw) c = C.rock;
  }

  // Lighthouse silhouette outline.
  const inTowerExp = inTrap(x, y, 408, 670, 34, 64, 6);
  const inDeckExp = y >= 386 && y <= 414 && lx <= 52;
  const inLanternExp = y >= 338 && y <= 398 && lx <= 34;
  const inRoofExp = y >= 286 && y <= 352 && lx <= (58 * (y - 286)) / 66;
  const inPoleExp = y >= 262 && y <= 300 && lx <= 9;
  if (
    inTowerExp ||
    inDeckExp ||
    inLanternExp ||
    inRoofExp ||
    inPoleExp ||
    inCircle(x, y, CX, 260, 15)
  ) {
    c = C.navy;
  }

  // Roof, finial, lantern, deck.
  if (y >= 292 && y <= 346 && lx <= (46 * (y - 292)) / 54) c = C.orange;
  if (y >= 264 && y <= 294 && lx <= 4) c = C.mustard;
  if (inCircle(x, y, CX, 260, 9)) c = C.mustard;
  if (y >= 344 && y <= 392 && lx <= 28) c = C.mustard;
  if (inCircle(x, y, CX, 368, 15)) c = C.cream;
  if (y >= 392 && y <= 408 && lx <= 46) c = C.cream;

  // Tower body with bands, porthole and door.
  if (inTrap(x, y, 408, 670, 34, 64, 0)) {
    c = C.cream;
    if ((y >= 442 && y < 492) || (y >= 566 && y < 616)) c = C.orange;
    if (inCircle(x, y, CX, 530, 11)) c = C.navy;
    if (inCircle(x, y, CX, 530, 6)) c = C.mustard;
  }
  if (y >= 630 && y <= 670 && lx <= 13) c = C.navy;
  if (inCircle(x, y, CX, 630, 13) && y <= 630) c = C.navy;

  return c;
};

const polar = (deg: number, r: number): [number, number] => {
  const rad = (deg * Math.PI) / 180;
  return [Math.cos(rad) * r, Math.sin(rad) * r];
};

const RING_STARS: Array<[number, number]> = [-162, -18, 152, 28].map((deg) => polar(deg, R_MID));

const data = new Uint8Array(W * H * 3);

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let c: RGB = C.bg;
    const dx = x - CX;
    const dy = y - CY;
    const rr = dx * dx + dy * dy;
    const outer = 484;
    if (rr <= outer * outer) {
      const r = Math.sqrt(rr);
      if (r > 474) {
        c = C.cream;
      } else if (r > 452) {
        c = C.orange;
      } else if (r > 448) {
        c = C.cream;
      } else if (r > 396) {
        c = C.navy;
        if (arcText(dx, dy, r, 'NIGHT SHIFT OPERATOR', true)) {
          c = C.cream;
        } else if (arcText(dx, dy, r, 'AUTONOMOUS AI', false)) {
          c = C.cream;
        } else {
          for (const [sx, sy] of RING_STARS) {
            if (star4(dx - sx, dy - sy, 12)) {
              c = C.mustard;
              break;
            }
          }
        }
      } else if (r > 388) {
        c = C.orange;
      } else {
        c = innerColor(x, y, dx, dy);
      }
    }
    const p = (y * W + x) * 3;
    data[p] = c[0];
    data[p + 1] = c[1];
    data[p + 2] = c[2];
  }
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}

const crc32 = (buf: Uint8Array): number => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const makeChunk = (type: string, body: Uint8Array): Uint8Array => {
  const out = new Uint8Array(12 + body.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  dv.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
};

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const encodePng = (width: number, height: number, rgb: Uint8Array): Uint8Array => {
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  const rowStride = width * 3 + 1;
  const raw = new Uint8Array(rowStride * height);
  for (let y = 0; y < height; y++) {
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * rowStride + 1);
  }
  const chunks = [
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw, { level: 9 })),
    makeChunk('IEND', new Uint8Array(0)),
  ];
  const total = chunks.reduce((n, ch) => n + ch.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const ch of chunks) {
    png.set(ch, off);
    off += ch.length;
  }
  return png;
};

mkdirSync('/output', { recursive: true });
writeFileSync('/output/entry.png', encodePng(W, H, data));
