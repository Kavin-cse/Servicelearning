import { writeFile, stat } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const OUT_DIR = "public/tour/textures";

// ---------------------------------------------------------------------------
// Deterministic seeded PRNG & seamless periodic value/fBm noise helpers
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2Periodic(ix, iy, px, py, seed) {
  const x = ((ix % px) + px) % px;
  const y = ((iy % py) + py) % py;
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967295;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function noise2Periodic(u, v, px, py, seed) {
  const x = u * px;
  const y = v * py;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);

  const v00 = hash2Periodic(x0, y0, px, py, seed);
  const v10 = hash2Periodic(x0 + 1, y0, px, py, seed);
  const v01 = hash2Periodic(x0, y0 + 1, px, py, seed);
  const v11 = hash2Periodic(x0 + 1, y0 + 1, px, py, seed);

  const nx0 = v00 + (v10 - v00) * fx;
  const nx1 = v01 + (v11 - v01) * fx;
  return nx0 + (nx1 - nx0) * fy;
}

function fbmPeriodic(u, v, basePx, basePy, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePx;
  let py = basePy;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2Periodic(u, v, px, py, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c0, c1, t) {
  const k = clamp01(t);
  return [
    lerp(c0[0], c1[0], k),
    lerp(c0[1], c1[1], k),
    lerp(c0[2], c1[2], k),
  ];
}

// Convert seamless scalar heightfield [0..1] into OpenGL tangent-space normal RGB buffer
function heightToNormalRgb(height, w, h, strength) {
  const out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;

      const tl = height[ym * w + xm];
      const tc = height[ym * w + x];
      const tr = height[ym * w + xp];
      const ml = height[y * w + xm];
      const mr = height[y * w + xp];
      const bl = height[yp * w + xm];
      const bc = height[yp * w + x];
      const br = height[yp * w + xp];

      // Sobel filter; OpenGL tangent +Y points UP (inverted image row y)
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (tl + 2 * tc + tr - (bl + 2 * bc + br)) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * w + x) * 3;
      out[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255);
    }
  }
  return out;
}

function grayToRgb(gray, w, h) {
  const out = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const b = clampByte(gray[i] * 255);
    out[i * 3] = b;
    out[i * 3 + 1] = b;
    out[i * 3 + 2] = b;
  }
  return out;
}

async function saveRawWebp(filename, rawBuf, w, h, channels, webpOpts) {
  const buf = await sharp(rawBuf, { raw: { width: w, height: h, channels } })
    .webp(webpOpts)
    .toBuffer();
  const fullPath = join(OUT_DIR, filename);
  await writeFile(fullPath, buf);
  return buf.byteLength;
}

// ---------------------------------------------------------------------------
// 1. Vitrified Cream Marble Tiles (1024x1024, 2x2 grid per repeat)
//    Matches lobby/corridor/room architectural renders
// ---------------------------------------------------------------------------
async function buildTileMarble() {
  const W = 1024;
  const H = 1024;
  const diff = Buffer.alloc(W * H * 3);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  const groutHalf = 2.0; // fine 4px vitrified joint at 1024px
  const bevelWidth = 5.5;
  const tileSize = W / 2;

  const tileOffsets = [
    { ox: 0.13, oy: 0.27, tone: 0.0, rot: 0.42 },
    { ox: 0.61, oy: 0.84, tone: -0.018, rot: -0.35 },
    { ox: 0.44, oy: 0.09, tone: 0.012, rot: 0.22 },
    { ox: 0.79, oy: 0.52, tone: -0.008, rot: 0.68 },
  ];

  for (let y = 0; y < H; y++) {
    const ty = Math.floor(y / tileSize);
    const ly = y - ty * tileSize;
    const distY = Math.min(ly, tileSize - 1 - ly);

    for (let x = 0; x < W; x++) {
      const tx = Math.floor(x / tileSize);
      const lx = x - tx * tileSize;
      const distX = Math.min(lx, tileSize - 1 - lx);
      const edgeDist = Math.min(distX, distY);

      const tile = tileOffsets[ty * 2 + tx];
      const uLocal = lx / tileSize;
      const vLocal = ly / tileSize;

      // Smooth non-wrapping rotated coordinates per tile so veins never jump/seam inside a tile
      const cosR = Math.cos(tile.rot);
      const sinR = Math.sin(tile.rot);
      const ru = (uLocal - 0.5) * cosR - (vLocal - 0.5) * sinR + tile.ox + 1.5;
      const rv = (uLocal - 0.5) * sinR + (vLocal - 0.5) * cosR + tile.oy + 1.5;

      const warp = fbmPeriodic(ru, rv, 3, 3, 4, 11);
      const warp2 = fbmPeriodic(ru + 0.37, rv + 0.19, 5, 5, 3, 29);

      // Soft warm cream-champagne base clouding
      const cloud = fbmPeriodic(ru, rv, 2, 2, 4, 43);
      // Organic thin diagonal veining (Calacatta/Crema Marfil inspired)
      const veinField = Math.abs(Math.sin((ru * 1.45 + rv * 0.95 + warp * 1.45) * Math.PI));
      const primaryVein = Math.pow(clamp01(1 - veinField * 4.2), 3.0);
      const veinField2 = Math.abs(Math.sin((ru * 2.8 - rv * 1.7 + warp2 * 1.25) * Math.PI));
      const fineVein = Math.pow(clamp01(1 - veinField2 * 6.8), 3.6) * 0.48;
      const micro = fbmPeriodic(x / W, y / H, 16, 16, 2, 71);

      // Base warm cream vitrified tone (#e9e1d2 .. #dfd2bd)
      let r = 234 + (cloud - 0.5) * 18 + tile.tone * 255 + (micro - 0.5) * 4;
      let g = 224 + (cloud - 0.5) * 18 + tile.tone * 240 + (micro - 0.5) * 4;
      let b = 205 + (cloud - 0.5) * 17 + tile.tone * 215 + (micro - 0.5) * 4;

      // Blend warm taupe-gold veining
      r = lerp(r, 179, primaryVein * 0.42);
      g = lerp(g, 163, primaryVein * 0.42);
      b = lerp(b, 141, primaryVein * 0.42);

      r = lerp(r, 200, fineVein * 0.35);
      g = lerp(g, 186, fineVein * 0.35);
      b = lerp(b, 166, fineVein * 0.35);

      let hVal = 0.88 + (cloud - 0.5) * 0.03 - primaryVein * 0.025 + (micro - 0.5) * 0.015;
      let rgVal = 0.16 + (cloud - 0.5) * 0.04 + primaryVein * 0.09 + fineVein * 0.04;

      if (edgeDist < groutHalf) {
        // Recessed warm-greige cement grout
        const gn = noise2Periodic(x / W, y / H, 48, 48, 83);
        r = 166 + (gn - 0.5) * 14;
        g = 158 + (gn - 0.5) * 14;
        b = 144 + (gn - 0.5) * 13;
        hVal = 0.14 + (gn - 0.5) * 0.05;
        rgVal = 0.88 + (gn - 0.5) * 0.05;
      } else if (edgeDist < bevelWidth) {
        const bt = smoothstep((edgeDist - groutHalf) / (bevelWidth - groutHalf));
        r = lerp(188, r, bt);
        g = lerp(179, g, bt);
        b = lerp(164, b, bt);
        hVal = lerp(0.32, hVal, bt);
        rgVal = lerp(0.46, rgVal, bt);
      }

      const idx = y * W + x;
      diff[idx * 3] = clampByte(r);
      diff[idx * 3 + 1] = clampByte(g);
      diff[idx * 3 + 2] = clampByte(b);
      height[idx] = hVal;
      rough[idx] = clamp01(rgVal);
    }
  }

  const nor = heightToNormalRgb(height, W, H, 2.2);
  const rgRgb = grayToRgb(rough, W, H);
  return {
    "tile_marble_diff.webp": await saveRawWebp("tile_marble_diff.webp", diff, W, H, 3, { quality: 84 }),
    "tile_marble_nor.webp": await saveRawWebp("tile_marble_nor.webp", nor, W, H, 3, { quality: 82 }),
    "tile_marble_rough.webp": await saveRawWebp("tile_marble_rough.webp", rgRgb, W, H, 3, { quality: 78 }),
  };
}

// ---------------------------------------------------------------------------
// 2. Exterior Bengaluru Granite / Sandstone Ashlar Cladding (1024x1024)
//    Matches exterior-960.webp warm split-face plinth blocks
// ---------------------------------------------------------------------------
async function buildStoneFacade() {
  const W = 1024;
  const H = 1024;
  const diff = Buffer.alloc(W * H * 3);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  const rows = 8; // 8 horizontal courses per repeat
  const rowH = H / rows;
  const rng = mulberry32(20261225);

  // Deterministic running-bond block widths summing cleanly to W
  const rowLayouts = [];
  for (let r = 0; r < rows; r++) {
    const cols = r % 2 === 0 ? 4 : 4;
    const raw = [];
    let sum = 0;
    for (let c = 0; c < cols; c++) {
      const val = 0.78 + rng() * 0.44;
      raw.push(val);
      sum += val;
    }
    const shift = Math.floor((r % 2 === 0 ? 0.0 : 0.42 + rng() * 0.16) * W);
    const bounds = [];
    let acc = 0;
    for (let c = 0; c < cols; c++) {
      const bw = c === cols - 1 ? W - acc : Math.round((raw[c] / sum) * W);
      bounds.push({
        start: acc,
        width: bw,
        tone: (rng() - 0.5) * 0.13,
        warm: (rng() - 0.5) * 0.06,
        relief: 0.72 + rng() * 0.24,
        seed: Math.floor(rng() * 10000),
      });
      acc += bw;
    }
    rowLayouts.push({ shift, bounds });
  }

  const mortarHalf = 4.0;
  const bevelSpan = 10.5;

  for (let y = 0; y < H; y++) {
    const rowIdx = Math.floor(y / rowH);
    const ly = y - rowIdx * rowH;
    const dyEdge = Math.min(ly, rowH - 1 - ly);
    const layout = rowLayouts[rowIdx];

    for (let x = 0; x < W; x++) {
      const sx = (x + layout.shift) % W;
      let block = layout.bounds[0];
      let lx = 0;
      for (const b of layout.bounds) {
        if (sx >= b.start && sx < b.start + b.width) {
          block = b;
          lx = sx - b.start;
          break;
        }
      }
      const dxEdge = Math.min(lx, block.width - 1 - lx);
      const u = x / W;
      const v = y / H;

      // Subtle organic mortar irregularity
      const wobble = (fbmPeriodic(u, v, 24, 24, 2, 19) - 0.5) * 3.0;
      const edgeDist = Math.min(dxEdge, dyEdge) + wobble * 0.4;

      // Split-face layered granite/sandstone texture
      const coarse = fbmPeriodic(u + block.seed * 0.013, v + block.seed * 0.007, 10, 14, 4, 101);
      const chiseled = fbmPeriodic(u, v, 28, 42, 3, 131);
      const speckle = noise2Periodic(u, v, 128, 128, 157);
      const darkMica = speckle < 0.09 ? -18 : speckle > 0.92 ? 12 : 0;

      // Warm Bengaluru granite-sandstone palette (#c2b7a6 .. #9c9180)
      let r = 179 + block.tone * 190 + block.warm * 140 + (coarse - 0.5) * 32 + (chiseled - 0.5) * 18 + darkMica;
      let g = 169 + block.tone * 180 + block.warm * 95 + (coarse - 0.5) * 30 + (chiseled - 0.5) * 16 + darkMica;
      let b = 152 + block.tone * 165 - block.warm * 40 + (coarse - 0.5) * 28 + (chiseled - 0.5) * 15 + darkMica;

      let hVal = block.relief * (0.68 + coarse * 0.28 + chiseled * 0.16);
      let rgVal = 0.78 + (1 - coarse) * 0.1 + (chiseled - 0.5) * 0.06;

      if (edgeDist < mortarHalf) {
        const mn = noise2Periodic(u, v, 96, 96, 179);
        r = 122 + (mn - 0.5) * 18;
        g = 115 + (mn - 0.5) * 17;
        b = 104 + (mn - 0.5) * 16;
        hVal = 0.08 + (mn - 0.5) * 0.06;
        rgVal = 0.94 + (mn - 0.5) * 0.04;
      } else if (edgeDist < bevelSpan) {
        const t = smoothstep((edgeDist - mortarHalf) / (bevelSpan - mortarHalf));
        r = lerp(136, r, t);
        g = lerp(128, g, t);
        b = lerp(115, b, t);
        hVal = lerp(0.18, hVal, t);
        rgVal = lerp(0.91, rgVal, t);
      }

      const idx = y * W + x;
      diff[idx * 3] = clampByte(r);
      diff[idx * 3 + 1] = clampByte(g);
      diff[idx * 3 + 2] = clampByte(b);
      height[idx] = clamp01(hVal);
      rough[idx] = clamp01(rgVal);
    }
  }

  const nor = heightToNormalRgb(height, W, H, 5.2);
  const rgRgb = grayToRgb(rough, W, H);
  return {
    "stone_facade_diff.webp": await saveRawWebp("stone_facade_diff.webp", diff, W, H, 3, { quality: 82 }),
    "stone_facade_nor.webp": await saveRawWebp("stone_facade_nor.webp", nor, W, H, 3, { quality: 82 }),
    "stone_facade_rough.webp": await saveRawWebp("stone_facade_rough.webp", rgRgb, W, H, 3, { quality: 78 }),
  };
}

// ---------------------------------------------------------------------------
// 3. Vertical Warm Walnut Wood Slats (512x512, seamless)
//    Matches lobby wall & exterior balcony louvers
// ---------------------------------------------------------------------------
async function buildSlatWalnut() {
  const W = 512;
  const H = 512;
  const diff = Buffer.alloc(W * H * 3);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  const slatCount = 12;
  const slatPitch = W / slatCount;
  const rng = mulberry32(88421);
  const slatMeta = Array.from({ length: slatCount }, () => ({
    tone: (rng() - 0.5) * 0.14,
    phase: rng() * 10,
    grainFreq: 3.5 + rng() * 2.5,
  }));

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const sIdx = Math.floor(x / slatPitch);
      const lx = (x - sIdx * slatPitch) / slatPitch; // 0..1 across pitch
      const meta = slatMeta[sIdx];

      // Slat face spans [0.16 .. 0.84], shadow channel occupies outer 16% on each side
      const distCenter = Math.abs(lx - 0.5) * 2; // 0 center, 1 channel seam
      const slatEdge = 0.68;
      const bevelStart = 0.58;

      const idx = y * W + x;
      if (distCenter > slatEdge) {
        // Deep matte recessed black-walnut backing channel
        const gn = noise2Periodic(u, v, 32, 8, 211);
        diff[idx * 3] = clampByte(24 + gn * 8);
        diff[idx * 3 + 1] = clampByte(17 + gn * 6);
        diff[idx * 3 + 2] = clampByte(13 + gn * 5);
        height[idx] = 0.04;
        rough[idx] = 0.94;
        continue;
      }

      // Vertical walnut grain inside slat (smooth continuous fiber streaks, zero blocky spots)
      const warp = fbmPeriodic(u * 2 + meta.phase * 0.1, v, 6, 3, 3, 223);
      const ring = Math.sin((lx * meta.grainFreq + warp * 2.1 + meta.phase) * Math.PI * 2) * 0.5 + 0.5;
      const fiber = fbmPeriodic(u, v, 96, 4, 3, 241);
      const microFiber = fbmPeriodic(u, v, 192, 8, 2, 257);
      const poreSoft = Math.pow(clamp01(1 - microFiber), 3.2) * 0.22;

      // Rich warm walnut (#6e472b .. #472b18)
      const grainT = clamp01(ring * 0.42 + fiber * 0.42 + (microFiber - 0.5) * 0.18 - poreSoft);
      let r = lerp(80, 134, grainT) + meta.tone * 110;
      let g = lerp(49, 86, grainT) + meta.tone * 78;
      let b = lerp(31, 52, grainT) + meta.tone * 52;

      let hVal = 0.88 + (fiber - 0.5) * 0.045 - poreSoft * 0.08;
      let rgVal = 0.42 + (1 - grainT) * 0.18 + poreSoft * 0.24;

      if (distCenter > bevelStart) {
        const bt = smoothstep((distCenter - bevelStart) / (slatEdge - bevelStart));
        // Subtle chamfered corner darkening & height drop
        const shade = lerp(1.0, 0.42, bt);
        r *= shade;
        g *= shade;
        b *= shade;
        hVal = lerp(hVal, 0.16, bt);
        rgVal = lerp(rgVal, 0.72, bt);
      }

      diff[idx * 3] = clampByte(r);
      diff[idx * 3 + 1] = clampByte(g);
      diff[idx * 3 + 2] = clampByte(b);
      height[idx] = clamp01(hVal);
      rough[idx] = clamp01(rgVal);
    }
  }

  const nor = heightToNormalRgb(height, W, H, 7.5);
  const rgRgb = grayToRgb(rough, W, H);
  return {
    "slat_walnut_diff.webp": await saveRawWebp("slat_walnut_diff.webp", diff, W, H, 3, { quality: 84 }),
    "slat_walnut_nor.webp": await saveRawWebp("slat_walnut_nor.webp", nor, W, H, 3, { quality: 84 }),
    "slat_walnut_rough.webp": await saveRawWebp("slat_walnut_rough.webp", rgRgb, W, H, 3, { quality: 78 }),
  };
}

// ---------------------------------------------------------------------------
// 4. Clean Satin Indian Teak / Honey Walnut Furniture Wood (512x512)
//    Replaces distressed barnwood so beds/wardrobes/lift panels look refined
// ---------------------------------------------------------------------------
async function buildFurnitureWood() {
  const W = 512;
  const H = 512;
  const diff = Buffer.alloc(W * H * 3);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const warp = fbmPeriodic(u, v, 3, 2, 4, 307);
      const wave = Math.sin((u * 6.0 + warp * 1.5 + Math.sin(v * Math.PI * 2) * 0.06) * Math.PI * 2) * 0.5 + 0.5;
      const fine = fbmPeriodic(u, v, 72, 4, 3, 317);
      const microFiber = fbmPeriodic(u, v, 160, 6, 2, 349);
      const band = fbmPeriodic(u, v, 5, 1, 2, 331);
      const poreSoft = Math.pow(clamp01(1 - microFiber), 3.4) * 0.24;

      // Satin Indian teak / warm medium walnut (#9f6b3e .. #613c21)
      const t = clamp01(wave * 0.36 + fine * 0.38 + band * 0.22 + (microFiber - 0.5) * 0.1 - poreSoft);
      const r = lerp(102, 174, t);
      const g = lerp(64, 118, t);
      const b = lerp(37, 71, t);

      const idx = y * W + x;
      diff[idx * 3] = clampByte(r);
      diff[idx * 3 + 1] = clampByte(g);
      diff[idx * 3 + 2] = clampByte(b);
      height[idx] = 0.55 + (fine - 0.5) * 0.18 + (wave - 0.5) * 0.12 - poreSoft * 0.35;
      rough[idx] = clamp01(0.36 + (1 - t) * 0.16 + poreSoft * 0.32);
    }
  }

  const nor = heightToNormalRgb(height, W, H, 1.8);
  const rgRgb = grayToRgb(rough, W, H);
  return {
    "wood_diff.webp": await saveRawWebp("wood_diff.webp", diff, W, H, 3, { quality: 84 }),
    "wood_nor.webp": await saveRawWebp("wood_nor.webp", nor, W, H, 3, { quality: 82 }),
    "wood_rough.webp": await saveRawWebp("wood_rough.webp", rgRgb, W, H, 3, { quality: 78 }),
  };
}

// ---------------------------------------------------------------------------
// 5. Espresso Vertical-Grain Laminated Room Doors (512x512)
//    Matches corridor-960.webp sleek dark doors
// ---------------------------------------------------------------------------
async function buildEspressoDoor() {
  const W = 512;
  const H = 512;
  const diff = Buffer.alloc(W * H * 3);
  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const warp = fbmPeriodic(u, v, 4, 2, 3, 401);
      const streak = fbmPeriodic(u, v, 84, 3, 3, 419);
      const micro = fbmPeriodic(u, v, 180, 6, 2, 443);
      const broad = fbmPeriodic(u, v, 6, 2, 2, 431);
      const ring = Math.sin((u * 7.0 + warp * 1.15) * Math.PI * 2) * 0.5 + 0.5;
      const poreSoft = Math.pow(clamp01(1 - micro), 3.4) * 0.18;

      const t = clamp01(ring * 0.28 + streak * 0.48 + broad * 0.24 - poreSoft);
      // Deep warm espresso-walnut (#3f2e24 .. #695041)
      const r = lerp(56, 98, t);
      const g = lerp(42, 74, t);
      const b = lerp(33, 59, t);

      const idx = y * W + x;
      diff[idx * 3] = clampByte(r);
      diff[idx * 3 + 1] = clampByte(g);
      diff[idx * 3 + 2] = clampByte(b);
      height[idx] = 0.5 + (streak - 0.5) * 0.24 - poreSoft * 0.28;
    }
  }

  const nor = heightToNormalRgb(height, W, H, 1.5);
  return {
    "espresso_door_diff.webp": await saveRawWebp("espresso_door_diff.webp", diff, W, H, 3, { quality: 84 }),
    "espresso_door_nor.webp": await saveRawWebp("espresso_door_nor.webp", nor, W, H, 3, { quality: 80 }),
  };
}

// ---------------------------------------------------------------------------
// 6. Dark Granite Lift Floor (512x512, honed-polished charcoal-green veined)
//    Matches lift-960.webp
// ---------------------------------------------------------------------------
async function buildGraniteDark() {
  const W = 512;
  const H = 512;
  const diff = Buffer.alloc(W * H * 3);
  const rough = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const warp = fbmPeriodic(u, v, 4, 4, 4, 503);
      const cloud = fbmPeriodic(u, v, 8, 8, 4, 521);
      const fine = fbmPeriodic(u, v, 32, 32, 3, 541);
      const speck = noise2Periodic(u, v, 128, 128, 563);

      const veinField = Math.abs(Math.sin((u * 2.5 + v * 1.8 + warp * 1.6) * Math.PI));
      const vein = Math.pow(clamp01(1 - veinField * 5.2), 3.0);
      const vein2Field = Math.abs(Math.sin((u * 4.0 - v * 3.0 + fine * 0.9) * Math.PI));
      const vein2 = Math.pow(clamp01(1 - vein2Field * 8.0), 3.6) * 0.55;

      const glint = speck > 0.93 ? 28 : speck < 0.08 ? -10 : 0;

      // Deep charcoal-emerald-slate granite (#232927 .. #454d4a)
      let r = 34 + cloud * 24 + (fine - 0.5) * 14 + glint;
      let g = 39 + cloud * 27 + (fine - 0.5) * 15 + glint;
      let b = 37 + cloud * 25 + (fine - 0.5) * 14 + glint;

      r = lerp(r, 146, vein * 0.45 + vein2 * 0.35);
      g = lerp(g, 152, vein * 0.45 + vein2 * 0.35);
      b = lerp(b, 148, vein * 0.45 + vein2 * 0.35);

      const idx = y * W + x;
      diff[idx * 3] = clampByte(r);
      diff[idx * 3 + 1] = clampByte(g);
      diff[idx * 3 + 2] = clampByte(b);
      rough[idx] = clamp01(0.14 + (1 - cloud) * 0.08 + vein * 0.09 + (speck > 0.93 ? -0.06 : 0));
    }
  }

  const rgRgb = grayToRgb(rough, W, H);
  return {
    "granite_dark_diff.webp": await saveRawWebp("granite_dark_diff.webp", diff, W, H, 3, { quality: 84 }),
    "granite_dark_rough.webp": await saveRawWebp("granite_dark_rough.webp", rgRgb, W, H, 3, { quality: 78 }),
  };
}

// ---------------------------------------------------------------------------
// 7. Brushed Stainless Steel (512x512, vertical directional grain)
//    Lift doors, frames, fixtures & handrails
// ---------------------------------------------------------------------------
async function buildBrushedSteel() {
  const W = 512;
  const H = 512;
  const diff = Buffer.alloc(W * H * 3);
  const rough = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      // Vertical brushing: ultra-high frequency X, long low frequency Y
      const streakA = noise2Periodic(u, v, 256, 4, 607);
      const streakB = noise2Periodic(u, v, 128, 12, 619);
      const sheen = Math.sin(u * Math.PI * 2) * 0.5 + 0.5;
      const band = fbmPeriodic(u, v, 6, 2, 2, 631);

      const val = 0.72 + (streakA - 0.5) * 0.14 + (streakB - 0.5) * 0.09 + (band - 0.5) * 0.08 + (sheen - 0.5) * 0.05;
      const idx = y * W + x;
      diff[idx * 3] = clampByte(val * 242);
      diff[idx * 3 + 1] = clampByte(val * 245);
      diff[idx * 3 + 2] = clampByte(val * 249);
      rough[idx] = clamp01(0.26 + (streakA - 0.5) * 0.14 + (streakB - 0.5) * 0.08 + (1 - band) * 0.05);
    }
  }

  const rgRgb = grayToRgb(rough, W, H);
  return {
    "brushed_steel_diff.webp": await saveRawWebp("brushed_steel_diff.webp", diff, W, H, 3, { quality: 84 }),
    "brushed_steel_rough.webp": await saveRawWebp("brushed_steel_rough.webp", rgRgb, W, H, 3, { quality: 78 }),
  };
}

// ---------------------------------------------------------------------------
// 8. Woven Cotton Fabric Normal & Roughness (512x512, seamless plain weave)
// ---------------------------------------------------------------------------
async function buildFabricMaps() {
  const W = 512;
  const H = 512;
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      // Fine warp/weft basket weave (~64 threads per repeat)
      const warp = Math.sin(u * Math.PI * 128);
      const weft = Math.sin(v * Math.PI * 128);
      const checker = (Math.floor(u * 64) + Math.floor(v * 64)) & 1;
      const thread = checker === 0 ? warp * 0.65 + weft * 0.35 : weft * 0.65 + warp * 0.35;
      const slub = fbmPeriodic(u, v, 16, 16, 3, 701);

      const idx = y * W + x;
      height[idx] = 0.5 + thread * 0.25 + (slub - 0.5) * 0.15;
      rough[idx] = clamp01(0.87 + (1 - (thread * 0.5 + 0.5)) * 0.09 + (slub - 0.5) * 0.04);
    }
  }

  const nor = heightToNormalRgb(height, W, H, 1.9);
  const rgRgb = grayToRgb(rough, W, H);
  return {
    "fabric_nor.webp": await saveRawWebp("fabric_nor.webp", nor, W, H, 3, { quality: 82 }),
    "fabric_rough.webp": await saveRawWebp("fabric_rough.webp", rgRgb, W, H, 3, { quality: 76 }),
  };
}

// ---------------------------------------------------------------------------
// 9. Refined Floral Cotton Bedsheets (512x512, seamless wrapped SVG motifs)
//    - bedsheet_2sh.webp: muted lilac-grey botanical print (matches room-2sh render!)
//    - bedsheet_3sh.webp: cream & saffron-ochre botanical block-print (matches room-3sh render!)
// ---------------------------------------------------------------------------
function wrapMotif(href, x, y, scale, rot) {
  const out = [];
  for (const dx of [-512, 0, 512]) {
    for (const dy of [-512, 0, 512]) {
      const tx = x + dx;
      const ty = y + dy;
      if (tx >= -80 && tx <= 592 && ty >= -80 && ty <= 592) {
        out.push(`<use href="#${href}" transform="translate(${tx},${ty}) scale(${scale}) rotate(${rot})"/>`);
      }
    }
  }
  return out.join("");
}

async function buildBedsheets() {
  // Subtle cotton weave overlay blended over SVG motifs
  const W = 512;
  const H = 512;
  const weaveBuf = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const wv = ((x % 4 < 2) ^ (y % 4 < 2)) ? 255 : 225;
      const grain = (noise2Periodic(x / W, y / H, 64, 64, 809) - 0.5) * 16;
      const v = clampByte(wv + grain);
      const idx = (y * W + x) * 4;
      weaveBuf[idx] = v;
      weaveBuf[idx + 1] = v;
      weaveBuf[idx + 2] = v;
      weaveBuf[idx + 3] = 28; // ultra-subtle cotton weave modulation
    }
  }

  // 2-sharing: muted dusty lilac-grey all-over botanical print matching room-2sh-960.webp
  const motifs2 = [
    [54, 60, 0.92, 12],
    [146, 36, 0.72, -48],
    [226, 86, 0.84, 36],
    [320, 52, 0.96, -24],
    [418, 84, 0.78, 52],
    [486, 26, 0.68, -14],
    [98, 148, 0.76, 68],
    [192, 178, 0.9, -34],
    [292, 144, 0.72, 24],
    [388, 186, 0.88, -46],
    [474, 152, 0.74, 18],
    [42, 242, 0.84, -18],
    [142, 272, 0.94, 42],
    [252, 256, 0.78, -58],
    [348, 286, 0.9, 14],
    [442, 264, 0.76, -28],
    [76, 366, 0.88, 54],
    [182, 344, 0.74, -16],
    [278, 378, 0.96, 28],
    [396, 352, 0.82, -42],
    [486, 384, 0.72, 62],
    [38, 464, 0.8, -22],
    [136, 456, 0.92, 14],
    [234, 474, 0.78, -52],
    [336, 454, 0.86, 32],
    [438, 468, 0.9, -16],
  ];
  const sheet2Svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" fill="#9f939e"/>
    <rect width="512" height="512" fill="#aba0a9" opacity="0.35"/>
    <defs>
      <g id="bot2">
        <path d="M-2,24 C-3,6 0,-12 2,-28" stroke="#dfd8dc" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        <ellipse cx="-11" cy="-6" rx="6" ry="12" transform="rotate(-48 -11 -6)" fill="#e7e1e5" opacity="0.88"/>
        <ellipse cx="12" cy="-12" rx="5.5" ry="11" transform="rotate(42 12 -12)" fill="#e2dbe0" opacity="0.82"/>
        <ellipse cx="-13" cy="11" rx="5" ry="10.5" transform="rotate(-62 -13 11)" fill="#d6ced4" opacity="0.78"/>
        <ellipse cx="11" cy="7" rx="5.2" ry="10.5" transform="rotate(56 11 7)" fill="#ded7dc" opacity="0.8"/>
        <ellipse cx="2" cy="-26" rx="4.5" ry="9" transform="rotate(6 2 -26)" fill="#eae4e8" opacity="0.9"/>
        <circle cx="-18" cy="-18" r="2.2" fill="#ebe5ea" opacity="0.72"/>
        <circle cx="19" cy="-2" r="1.8" fill="#e5dfe4" opacity="0.7"/>
        <path d="M-22,2 Q-12,-4 -4,-16" stroke="#c8bcc7" stroke-width="1.4" fill="none" opacity="0.7"/>
        <circle cx="-22" cy="2" r="4.2" fill="#dfd6de" opacity="0.78"/>
      </g>
    </defs>
    ${motifs2.map(([x, y, s, r]) => wrapMotif("bot2", x, y, s, r)).join("")}
  </svg>`;

  // 3-sharing: warm cream & subtle saffron-ochre botanical block print matching room-3sh-960.webp
  const motifs3 = [
    [68, 70, 0.92, 0],
    [196, 70, 0.85, 18],
    [324, 70, 0.92, -12],
    [452, 70, 0.85, 24],
    [132, 198, 0.9, -18],
    [260, 198, 0.96, 8],
    [388, 198, 0.88, -22],
    [4, 198, 0.88, 14],
    [68, 326, 0.95, 12],
    [196, 326, 0.86, -15],
    [324, 326, 0.92, 22],
    [452, 326, 0.86, -8],
    [132, 454, 0.9, 16],
    [260, 454, 0.88, -20],
    [388, 454, 0.94, 10],
    [4, 454, 0.9, -14],
  ];
  const sheet3Svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" fill="#ebe5d8"/>
    <rect width="512" height="512" fill="#e5decb" opacity="0.35"/>
    <defs>
      <g id="bot3">
        <path d="M0,18 L0,-14" stroke="#8a8668" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <ellipse cx="0" cy="-14" rx="4.2" ry="7.5" fill="#c79543" opacity="0.88"/>
        <ellipse cx="-7" cy="-9" rx="3.8" ry="6.8" transform="rotate(-48 -7 -9)" fill="#d6ac5a" opacity="0.85"/>
        <ellipse cx="7" cy="-9" rx="3.8" ry="6.8" transform="rotate(48 7 -9)" fill="#c79543" opacity="0.85"/>
        <ellipse cx="-8" cy="-1" rx="3.5" ry="6" transform="rotate(-76 -8 -1)" fill="#b88435" opacity="0.78"/>
        <ellipse cx="8" cy="-1" rx="3.5" ry="6" transform="rotate(76 8 -1)" fill="#b88435" opacity="0.78"/>
        <circle cx="0" cy="-6" r="2.6" fill="#7a5429" opacity="0.82"/>
        <ellipse cx="-7" cy="9" rx="3.5" ry="6.5" transform="rotate(-45 -7 9)" fill="#8e946c" opacity="0.78"/>
        <ellipse cx="7" cy="9" rx="3.5" ry="6.5" transform="rotate(45 7 9)" fill="#8e946c" opacity="0.78"/>
        <circle cx="24" cy="24" r="2" fill="#d3b272" opacity="0.6"/>
        <circle cx="-24" cy="-22" r="1.8" fill="#c7b590" opacity="0.6"/>
      </g>
    </defs>
    ${motifs3.map(([x, y, s, r]) => wrapMotif("bot3", x, y, s, r)).join("")}
  </svg>`;

  const weavePng = await sharp(weaveBuf, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();

  const s2 = await sharp(Buffer.from(sheet2Svg))
    .composite([{ input: weavePng, blend: "overlay" }])
    .webp({ quality: 84 })
    .toBuffer();
  const s3 = await sharp(Buffer.from(sheet3Svg))
    .composite([{ input: weavePng, blend: "overlay" }])
    .webp({ quality: 84 })
    .toBuffer();

  await writeFile(join(OUT_DIR, "bedsheet_2sh.webp"), s2);
  await writeFile(join(OUT_DIR, "bedsheet_3sh.webp"), s3);
  return {
    "bedsheet_2sh.webp": s2.byteLength,
    "bedsheet_3sh.webp": s3.byteLength,
  };
}

// ---------------------------------------------------------------------------
// 10. Pleated Sheer Linen Curtain Texture (512x512, seamless horizontal)
// ---------------------------------------------------------------------------
async function buildCurtainPleat() {
  const W = 512;
  const H = 512;
  const diff = Buffer.alloc(W * H * 3);
  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      // 8 soft draped pleats horizontally + subtle secondary pinch fold
      const pleat = Math.sin(u * Math.PI * 16) * 0.5 + 0.5;
      const pinch = Math.sin((u * 8 + Math.sin(v * Math.PI * 2) * 0.03) * Math.PI * 2) * 0.5 + 0.5;
      const slubX = noise2Periodic(u, v, 128, 16, 907);
      const slubY = noise2Periodic(u, v, 16, 128, 919);
      const linen = (slubX * 0.5 + slubY * 0.5 - 0.5) * 0.14;

      const fold = pleat * 0.72 + pinch * 0.28;
      // Soft sheer ivory (#ece8df in peaks .. #c9c3b6 in valleys)
      const lum = lerp(204, 244, fold) + linen * 45;

      const idx = y * W + x;
      diff[idx * 3] = clampByte(lum);
      diff[idx * 3 + 1] = clampByte(lum - 3);
      diff[idx * 3 + 2] = clampByte(lum - 9);
      height[idx] = clamp01(fold * 0.85 + 0.07 + linen * 0.35);
    }
  }

  const nor = heightToNormalRgb(height, W, H, 4.2);
  return {
    "curtain_pleat_diff.webp": await saveRawWebp("curtain_pleat_diff.webp", diff, W, H, 3, { quality: 82 }),
    "curtain_pleat_nor.webp": await saveRawWebp("curtain_pleat_nor.webp", nor, W, H, 3, { quality: 80 }),
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const sizes = {
  ...(await buildTileMarble()),
  ...(await buildStoneFacade()),
  ...(await buildSlatWalnut()),
  ...(await buildFurnitureWood()),
  ...(await buildEspressoDoor()),
  ...(await buildGraniteDark()),
  ...(await buildBrushedSteel()),
  ...(await buildFabricMaps()),
  ...(await buildBedsheets()),
  ...(await buildCurtainPleat()),
};

let totalNew = 0;
console.log("Generated PBR texture maps:");
for (const [name, bytes] of Object.entries(sizes).sort()) {
  totalNew += bytes;
  console.log(`  ${name.padEnd(28)} ${(bytes / 1024).toFixed(1).padStart(6)} KB`);
}
console.log(`Generated subset total: ${(totalNew / 1024).toFixed(1)} KB`);

// Report existing untouched Poly Haven maps kept intact
const kept = [
  "concrete_diff.webp",
  "concrete_nor.webp",
  "concrete_rough.webp",
  "marble_diff.webp",
  "marble_nor.webp",
  "marble_rough.webp",
  "plaster_diff.webp",
  "plaster_nor.webp",
  "plaster_rough.webp",
];
let totalKept = 0;
for (const name of kept) {
  const s = await stat(join(OUT_DIR, name));
  totalKept += s.size;
}
console.log(
  `Kept Poly Haven maps total: ${(totalKept / 1024).toFixed(1)} KB | All textures combined: ${((totalNew + totalKept) / 1024).toFixed(1)} KB`,
);
