import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function inRoundedRect(x, y, rx, ry, rw, rh, r) {
  if (x < rx || x > rx + rw || y < ry || y > ry + rh) return false;
  const cx = x < rx + r ? rx + r : x > rx + rw - r ? rx + rw - r : x;
  const cy = y < ry + r ? ry + r : y > ry + rh - r ? ry + rh - r : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function drawIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const bg = [78, 56, 68, 255]; // #4e3844 plum-noir
  const border = [237, 228, 211, 255]; // #ede4d3 champagne-border
  const indigo = [244, 198, 207, 255]; // #f4c6cf blush-pink
  const green = [217, 21, 96, 255]; // #d91560 wcag-rose

  const scale = maskable ? 0.62 : 0.86;
  const offset = (1 - scale) / 2;
  const bars = [
    { x: 0.24, y: 0.42, w: 0.09, h: 0.24, color: indigo },
    { x: 0.37, y: 0.26, w: 0.09, h: 0.48, color: green },
    { x: 0.50, y: 0.18, w: 0.09, h: 0.64, color: green },
    { x: 0.63, y: 0.34, w: 0.09, h: 0.36, color: indigo },
  ].map((b) => ({
    x: (offset + b.x * scale) * size,
    y: (offset + b.y * scale) * size,
    w: b.w * scale * size,
    h: b.h * scale * size,
    r: (b.w * scale * size) / 2,
    color: b.color,
  }));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let col = bg;
      if (!maskable) {
        const pad = size * 0.06;
        const outer = inRoundedRect(x, y, pad, pad, size - pad * 2, size - pad * 2, size * 0.18);
        const inner = inRoundedRect(
          x,
          y,
          pad + size * 0.025,
          pad + size * 0.025,
          size - (pad + size * 0.025) * 2,
          size - (pad + size * 0.025) * 2,
          size * 0.16,
        );
        if (outer && !inner) col = border;
      }
      for (const b of bars) {
        if (inRoundedRect(x, y, b.x, b.y, b.w, b.h, b.r)) {
          col = b.color;
          break;
        }
      }
      const idx = (y * size + x) * 4;
      buf[idx] = col[0];
      buf[idx + 1] = col[1];
      buf[idx + 2] = col[2];
      buf[idx + 3] = col[3];
    }
  }
  return encodePng(size, size, buf);
}

fs.writeFileSync(path.join(outDir, 'icon-192.png'), drawIcon(192, false));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), drawIcon(512, false));
fs.writeFileSync(path.join(outDir, 'icon-512-maskable.png'), drawIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), drawIcon(180, false));
console.log('Generated PWA icons in', outDir);
