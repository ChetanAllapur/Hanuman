const sharp = require("sharp");
const path = require("path");
const fs = require("fs");

const SOURCE = path.resolve(__dirname, "..", "..", "Hanuman.jpeg");
const RES_DIR = path.resolve(__dirname, "..", "android", "app", "src", "main", "res");

// Legacy icon sizes (48dp base)
const legacySizes = [
  { folder: "mipmap-mdpi", size: 48 },
  { folder: "mipmap-hdpi", size: 72 },
  { folder: "mipmap-xhdpi", size: 96 },
  { folder: "mipmap-xxhdpi", size: 144 },
  { folder: "mipmap-xxxhdpi", size: 192 },
];

// Adaptive icon foreground sizes (108dp base — full bleed)
const adaptiveSizes = [
  { folder: "mipmap-mdpi", size: 108 },
  { folder: "mipmap-hdpi", size: 162 },
  { folder: "mipmap-xhdpi", size: 216 },
  { folder: "mipmap-xxhdpi", size: 324 },
  { folder: "mipmap-xxxhdpi", size: 432 },
];

async function generate() {
  // Get source image dimensions
  const meta = await sharp(SOURCE).metadata();
  const w = meta.width;
  const h = meta.height;
  // Extract a square region starting at 15% from top
  const cropTop = Math.round(h * 0.15);
  const cropSize = Math.min(w, h - cropTop);
  console.log(`  Source: ${w}x${h}, crop at y=${cropTop}, size=${cropSize}x${cropSize}`);

  // 1) Generate legacy icons
  for (const { folder, size } of legacySizes) {
    const dir = path.join(RES_DIR, folder);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    await sharp(SOURCE)
      .extract({ left: 0, top: cropTop, width: cropSize, height: cropSize })
      .resize(size, size)
      .webp({ quality: 92 })
      .toFile(path.join(dir, "ic_launcher.webp"));

    await sharp(SOURCE)
      .extract({ left: 0, top: cropTop, width: cropSize, height: cropSize })
      .resize(size, size)
      .webp({ quality: 92 })
      .toFile(path.join(dir, "ic_launcher_round.webp"));

    console.log(`  Legacy ${folder}: ${size}x${size} ✓`);
  }

  // 2) Generate adaptive icon foreground images
  for (const { folder, size } of adaptiveSizes) {
    const dir = path.join(RES_DIR, folder);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    await sharp(SOURCE)
      .extract({ left: 0, top: cropTop, width: cropSize, height: cropSize })
      .resize(size, size)
      .webp({ quality: 92 })
      .toFile(path.join(dir, "ic_launcher_foreground.webp"));

    console.log(`  Foreground ${folder}: ${size}x${size} ✓`);
  }

  // 3) Create adaptive icon XML definitions
  const anydpiDir = path.join(RES_DIR, "mipmap-anydpi-v26");
  if (!fs.existsSync(anydpiDir)) fs.mkdirSync(anydpiDir, { recursive: true });

  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;

  fs.writeFileSync(path.join(anydpiDir, "ic_launcher.xml"), adaptiveXml);
  fs.writeFileSync(path.join(anydpiDir, "ic_launcher_round.xml"), adaptiveXml);
  console.log("  mipmap-anydpi-v26 XMLs ✓");

  // 4) Create background color resource
  const valuesDir = path.join(RES_DIR, "values");
  const colorsPath = path.join(valuesDir, "colors.xml");
  let colorsXml = fs.readFileSync(colorsPath, "utf8");

  if (!colorsXml.includes("ic_launcher_background")) {
    colorsXml = colorsXml.replace(
      "</resources>",
      '    <color name="ic_launcher_background">#1a1a2e</color>\n</resources>'
    );
    fs.writeFileSync(colorsPath, colorsXml);
    console.log("  Added ic_launcher_background color ✓");
  } else {
    console.log("  ic_launcher_background color already exists ✓");
  }

  console.log("\nAll icons generated!");
}

generate().catch(console.error);
