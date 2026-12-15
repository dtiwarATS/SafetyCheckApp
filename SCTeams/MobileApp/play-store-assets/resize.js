const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = __dirname;
const RAW = path.join(ROOT, "raw");
const ASSETS_SRC = path.resolve(
  "C:\\Users\\Admin\\.cursor\\projects\\d-Projects-Git\\assets"
);

const TARGETS = [
  {
    srcCandidates: ["raw-icon.png"],
    out: "01-app-icon-512.png",
    width: 512,
    height: 512,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-feature.png"],
    out: "02-feature-graphic-1024x500.png",
    width: 1024,
    height: 500,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-phone-01-home.png"],
    out: "03-phone-01-home.png",
    width: 1080,
    height: 1920,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-phone-02-response.png"],
    out: "03-phone-02-response.png",
    width: 1080,
    height: 1920,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-phone-03-incidents.png"],
    out: "03-phone-03-incidents.png",
    width: 1080,
    height: 1920,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-phone-04-sos-chat.png"],
    out: "03-phone-04-sos-chat.png",
    width: 1080,
    height: 1920,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-tablet7-01-home.png"],
    out: "04-tablet7-01-home.png",
    width: 1200,
    height: 1920,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-tablet7-02-response.png"],
    out: "04-tablet7-02-response.png",
    width: 1200,
    height: 1920,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-tablet7-03-incidents.png"],
    out: "04-tablet7-03-incidents.png",
    width: 1200,
    height: 1920,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-tablet7-04-sos-chat.png"],
    out: "04-tablet7-04-sos-chat.png",
    width: 1200,
    height: 1920,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-tablet10-01-home.png"],
    out: "05-tablet10-01-home.png",
    width: 1600,
    height: 2560,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-tablet10-02-response.png"],
    out: "05-tablet10-02-response.png",
    width: 1600,
    height: 2560,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-tablet10-03-incidents.png"],
    out: "05-tablet10-03-incidents.png",
    width: 1600,
    height: 2560,
    fit: "cover",
  },
  {
    srcCandidates: ["raw-tablet10-04-sos-chat.png"],
    out: "05-tablet10-04-sos-chat.png",
    width: 1600,
    height: 2560,
    fit: "cover",
  },
];

function resolveSrc(name) {
  const inRaw = path.join(RAW, name);
  if (fs.existsSync(inRaw)) return inRaw;
  const inAssets = path.join(ASSETS_SRC, name);
  if (fs.existsSync(inAssets)) return inAssets;
  return null;
}

async function run() {
  fs.mkdirSync(RAW, { recursive: true });

  // Copy any raw sources from cursor assets into raw/
  for (const t of TARGETS) {
    for (const candidate of t.srcCandidates) {
      const src = resolveSrc(candidate);
      if (src && path.dirname(src) !== RAW) {
        fs.copyFileSync(src, path.join(RAW, candidate));
      }
    }
  }

  const results = [];
  for (const t of TARGETS) {
    let src = null;
    for (const candidate of t.srcCandidates) {
      src = resolveSrc(candidate);
      if (src) break;
    }
    if (!src) {
      results.push({ out: t.out, status: "MISSING_SRC" });
      continue;
    }

    const outPath = path.join(ROOT, t.out);
    await sharp(src)
      .resize(t.width, t.height, { fit: t.fit, position: "centre" })
      .png({ compressionLevel: 9 })
      .toFile(outPath);

    const meta = await sharp(outPath).metadata();
    results.push({
      out: t.out,
      status: "OK",
      width: meta.width,
      height: meta.height,
    });
  }

  console.log(JSON.stringify(results, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
