// Genera los iconos PNG de la PWA a partir de la misma geometría del logo (sin dependencias nativas).
import { PNG } from "pngjs";
import fs from "node:fs";

const ORANGE = [0xf4, 0x9b, 0x45], CREAM = [0xff, 0xf8, 0xed], BROWN = [0x51, 0x3d, 0x32], GREEN = [0x43, 0x8b, 0x68], SAND = [0xf2, 0xd7, 0xb5];

function draw(size, { maskable = false } = {}) {
  const png = new PNG({ width: size, height: size });
  const s = size / 64;
  const pad = maskable ? 0.18 : 0; // zona segura para iconos maskable
  const k = (1 - 2 * pad);
  const map = (x, y) => [(x / s - pad * 64) / k, (y / s - pad * 64) / k];
  const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  const inTri = (x, y, [ax, ay], [bx, by], [cx, cy]) => {
    const d = (px, py, qx, qy, rx, ry) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
    const d1 = d(x, y, ax, ay, bx, by), d2 = d(x, y, bx, by, cx, cy), d3 = d(x, y, cx, cy, ax, ay);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  };
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const [x, y] = map(px + 0.5, py + 0.5);
    let c = null;
    // fondo: cuadrado redondeado (en maskable, todo el lienzo)
    const r = 18, inside = x >= 0 && y >= 0 && x <= 64 && y <= 64;
    const corner = (cx, cy) => inCircle(x, y, cx, cy, r);
    const rounded = inside && ((x >= r && x <= 64 - r) || (y >= r && y <= 64 - r) || corner(r, r) || corner(64 - r, r) || corner(r, 64 - r) || corner(64 - r, 64 - r));
    if (maskable || rounded) c = ORANGE;
    if (inTri(x, y, [17, 26], [21, 12], [29, 22])) c = BROWN;
    if (inTri(x, y, [47, 21], [55, 24], [45, 30]) || inCircle(x, y, 51, 27, 4.2)) c = BROWN;
    if (inCircle(x, y, 32, 31, 15)) c = CREAM;
    if (inCircle(x, y, 26.5, 29, 2.2) || inCircle(x, y, 37.5, 29, 2.2)) c = BROWN;
    if (y >= 35 && y <= 37.2 && Math.abs((x - 32) ** 2 / 9 + (y - 35) - 2) < 0.9 && x > 29 && x < 35) c = BROWN;
    if (y >= 46 && y <= 56 && inCircle(x, y, 32, 30, 26) && y >= 46) c = GREEN;
    if (inCircle(x, y, 26, 45, 2.5) || inCircle(x, y, 32, 44, 2.5) || inCircle(x, y, 38, 45, 2.5)) c = SAND;
    const i = (py * size + px) * 4;
    if (c) { png.data[i] = c[0]; png.data[i + 1] = c[1]; png.data[i + 2] = c[2]; png.data[i + 3] = 255; }
    else png.data[i + 3] = 0;
  }
  return PNG.sync.write(png);
}

fs.mkdirSync("public/icons", { recursive: true });
fs.writeFileSync("public/icons/icon-192.png", draw(192));
fs.writeFileSync("public/icons/icon-512.png", draw(512));
fs.writeFileSync("public/icons/icon-maskable-512.png", draw(512, { maskable: true }));
fs.writeFileSync("public/icons/apple-touch-icon.png", draw(180, { maskable: true }));
console.log("Iconos generados");
