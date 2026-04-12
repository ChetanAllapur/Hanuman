/**
 * Builds launcher icons from assets/hanuman-app-icon-source.png
 * - Legacy mipmaps: ic_launcher / ic_launcher_round
 * - Adaptive (API 26+): ic_launcher_foreground + mipmap-anydpi-v26 XML
 *
 * Fills the square (no letterboxing / dark side borders): fit "cover".
 * Slight center zoom: render cover at ~12% larger, then crop — figure reads larger.
 * Crop is shifted up to ~25% of icon height so the subject sits lower in the frame.
 * Adaptive background stays @color/ic_launcher_adaptive_bg for mask falloff.
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const SOURCE = path.join(ROOT, "assets", "hanuman-app-icon-source.png");
const MIPMAP = path.join(ROOT, "android", "app", "src", "main", "res");

/** >1 = mild zoom (crop outer ring of a full cover). */
const ZOOM = 1.12;
/** Move content down in the icon: raise crop window by up to this fraction of side (clamped). */
const SLIDE_DOWN = 0.25;

const MASTER = 1024;
const LEGACY = [
  { folder: "mipmap-mdpi", size: 48 },
  { folder: "mipmap-hdpi", size: 72 },
  { folder: "mipmap-xhdpi", size: 96 },
  { folder: "mipmap-xxhdpi", size: 144 },
  { folder: "mipmap-xxxhdpi", size: 192 },
];
const ADAPTIVE_FG = [
  { folder: "mipmap-mdpi", size: 108 },
  { folder: "mipmap-hdpi", size: 162 },
  { folder: "mipmap-xhdpi", size: 216 },
  { folder: "mipmap-xxhdpi", size: 324 },
  { folder: "mipmap-xxxhdpi", size: 432 },
];

function zoomedCoverSquare(side) {
  const inner = Math.max(side + 1, Math.ceil(side * ZOOM));
  const inset = Math.floor((inner - side) / 2);
  const slide = Math.min(inset, Math.round(side * SLIDE_DOWN));
  const top = Math.max(0, inset - slide);
  const left = inset;
  return sharp(SOURCE)
    .resize(inner, inner, { fit: "cover", position: "centre" })
    .extract({ left, top, width: side, height: side });
}

async function main() {
  if (!fs.existsSync(SOURCE)) {
    console.error("Missing:", SOURCE);
    process.exit(1);
  }

  const expoIconPath = path.join(ROOT, "assets", "icon.png");
  await zoomedCoverSquare(MASTER).png({ compressionLevel: 9 }).toFile(expoIconPath);
  console.log("Wrote", path.relative(ROOT, expoIconPath));

  for (const { folder, size } of LEGACY) {
    const dir = path.join(MIPMAP, folder);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const base = path.join(dir, "ic_launcher");
    await zoomedCoverSquare(size).webp({ quality: 92 }).toFile(`${base}.webp`);
    await zoomedCoverSquare(size).webp({ quality: 92 }).toFile(`${base}_round.webp`);
    console.log("Wrote legacy", folder, size);
  }

  for (const { folder, size } of ADAPTIVE_FG) {
    const dir = path.join(MIPMAP, folder);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const out = path.join(dir, "ic_launcher_foreground.webp");
    await zoomedCoverSquare(size).webp({ quality: 92 }).toFile(out);
    console.log("Wrote adaptive fg", folder, size);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
