// Genererer PWA-ikoner fra en SVG. Kjør: node scripts/make-icons.mjs
import sharp from "sharp";
const svg = (pad) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${pad ? 0 : 112}" fill="#059669"/>
  <text x="256" y="${pad ? 318 : 330}" font-family="Arial, Helvetica, sans-serif" font-size="${pad ? 170 : 220}" font-weight="700" fill="#fff" text-anchor="middle">kr</text>
</svg>`);
await sharp(svg(false)).resize(192).png().toFile("public/icons/icon-192.png");
await sharp(svg(false)).resize(512).png().toFile("public/icons/icon-512.png");
await sharp(svg(true)).resize(512).png().toFile("public/icons/icon-maskable-512.png");
await sharp(svg(true)).resize(180).png().toFile("public/icons/apple-touch-icon.png");
console.log("Ikoner laget");
