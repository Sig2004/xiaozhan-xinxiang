import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(__dirname, "src");
const cardsMetaPath = path.join(srcDir, "cards-meta.js");

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(cardsMetaPath, "utf8"), sandbox);
const allMeta = sandbox.window.XINXIANG_CARDS_META || [];

const availableCards = [];
const missingCards = [];
let totalAssetBytes = 0;

for (const card of allMeta) {
  const absPath = path.join(__dirname, card.file.replace(/\//g, path.sep));
  if (fs.existsSync(absPath) && fs.statSync(absPath).size > 5000) {
    totalAssetBytes += fs.statSync(absPath).size;
    availableCards.push({
      id: card.id,
      name: card.name,
      image: "./" + card.file.replace(/\\/g, "/"),
      scene: card.scene,
      monologue: card.monologue,
      nextSecond: card.nextSecond
    });
  } else {
    missingCards.push(`${card.id} (${card.name})`);
  }
}

const cardBackHeroPath = path.join(__dirname, "assets", "card-back-hero.jpg");
const cardBackSidePath = path.join(__dirname, "assets", "card-back-side.jpg");
const cardBacks = {
  hero: "data:image/jpeg;base64," + fs.readFileSync(cardBackHeroPath).toString("base64"),
  side: "data:image/jpeg;base64," + fs.readFileSync(cardBackSidePath).toString("base64")
};

const cardsDataCode =
  "window.XINXIANG_CARD_BACKS = " + JSON.stringify(cardBacks) + ";\n" +
  "window.XINXIANG_IMAGE_CARDS = " + JSON.stringify(availableCards) + ";\n";

fs.writeFileSync(path.join(srcDir, "cards-data.js"), cardsDataCode, "utf8");
console.log(`Cards ready on disk: ${availableCards.length} / ${allMeta.length} (${(totalAssetBytes / 1024).toFixed(1)} KB total across lazy assets)`);
if (missingCards.length > 0) {
  console.log(`Pending cards (${missingCards.length}):`, missingCards.slice(0, 8).join(", "), missingCards.length > 8 ? "..." : "");
}

const srcHtmlPath = path.join(srcDir, "index.html");
if (fs.existsSync(srcHtmlPath)) {
  const html = fs.readFileSync(srcHtmlPath, "utf8");
  const marker = '<script src="./cards-data.js"></script>';
  if (!html.includes(marker)) {
    throw new Error("Expected cards-data.js script tag in src/index.html");
  }
  const bundled = html.replace(marker, `<script>\n${cardsDataCode}</script>`);
  const rootIndexPath = path.join(__dirname, "index.html");
  fs.writeFileSync(rootIndexPath, bundled, "utf8");
  console.log(`Bundled fast app -> ${rootIndexPath} (${(Buffer.byteLength(bundled) / 1024).toFixed(1)} KB)`);
}
