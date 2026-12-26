#!/usr/bin/env node
/**
 * Converts source photorealistic architectural PNG renders into self-hosted,
 * metadata-free responsive WebP assets under `public/tour/scenes/`.
 *
 * Usage:
 *   node scripts/tour/optimize-scenes.mjs <input-dir-containing-6-pngs>
 * Or pass explicit key=path pairs:
 *   node scripts/tour/optimize-scenes.mjs exterior=/path/ext.png lobby=/path/lob.png ...
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SCENES = [
  "exterior",
  "lobby",
  "lift",
  "corridor",
  "room-2sh",
  "room-3sh",
];

const OUT_DIR = path.join(process.cwd(), "public", "tour", "scenes");

const VARIANTS = [
  { suffix: "1600", width: 1600, quality: 82 },
  { suffix: "960", width: 960, quality: 79 },
];

function parseInputs(argv) {
  const map = new Map();
  if (!argv.length) {
    throw new Error(
      "Provide either an input directory or key=path arguments for: " +
        SCENES.join(", "),
    );
  }
  if (argv.length === 1 && !argv[0].includes("=")) {
    const dir = path.resolve(argv[0]);
    for (const key of SCENES) {
      const candidates = [
        path.join(dir, `${key}.png`),
        path.join(dir, `${key}.webp`),
        path.join(dir, `${key}.jpg`),
        path.join(dir, `${key}.jpeg`),
      ];
      const match = candidates.find((p) => fs.existsSync(p));
      if (!match) {
        throw new Error(`Missing source render for "${key}" in ${dir}`);
      }
      map.set(key, match);
    }
    return map;
  }

  for (const arg of argv) {
    const eq = arg.indexOf("=");
    if (eq === -1) {
      throw new Error(`Expected key=path argument, got "${arg}"`);
    }
    const key = arg.slice(0, eq).trim();
    const file = path.resolve(arg.slice(eq + 1).trim());
    if (!SCENES.includes(key)) {
      throw new Error(`Unknown scene key "${key}". Valid keys: ${SCENES.join(", ")}`);
    }
    if (!fs.existsSync(file)) {
      throw new Error(`File not found for "${key}": ${file}`);
    }
    map.set(key, file);
  }

  for (const key of SCENES) {
    if (!map.has(key)) {
      throw new Error(`Missing scene mapping for "${key}"`);
    }
  }
  return map;
}

async function main() {
  const inputs = parseInputs(process.argv.slice(2));
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let totalBytes = 0;
  let desktopBytes = 0;
  let mobileBytes = 0;

  for (const key of SCENES) {
    const srcPath = inputs.get(key);
    const meta = await sharp(srcPath).metadata();
    console.log(
      `\n[${key}] source ${meta.width}x${meta.height} (${meta.format})`,
    );

    for (const v of VARIANTS) {
      const outPath = path.join(OUT_DIR, `${key}-${v.suffix}.webp`);
      const targetWidth = Math.min(v.width, meta.width || v.width);
      // Do NOT call withMetadata() — strips EXIF, GPS, ICC, XMP, and timestamps cleanly.
      const info = await sharp(srcPath)
        .rotate()
        .resize({ width: targetWidth, withoutEnlargement: true })
        .webp({
          quality: v.quality,
          effort: 5,
          smartSubsample: true,
        })
        .toFile(outPath);

      totalBytes += info.size;
      if (v.suffix === "1600") desktopBytes += info.size;
      else mobileBytes += info.size;

      console.log(
        `  -> ${path.relative(process.cwd(), outPath)}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`,
      );
    }
  }

  console.log("\n=== Scene Asset Budget Summary ===");
  console.log(`Desktop (1600w): ${(desktopBytes / 1024).toFixed(1)} KB`);
  console.log(`Mobile  (960w):  ${(mobileBytes / 1024).toFixed(1)} KB`);
  console.log(`Total scenes:    ${(totalBytes / 1024).toFixed(1)} KB (${(totalBytes / (1024 * 1024)).toFixed(2)} MB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
