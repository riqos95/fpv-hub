// Generuje ikony PWA z jednego wzoru SVG (kolory = tokeny motywu z globals.css).
// Użycie: node scripts/generate-icons.mjs   (wymaga sharp, zależności testów e2e)
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(path.join(root, "apps/web/package.json"));
const sharp = require("sharp");
const out = path.join(root, "apps/web/public/icons");

const ACCENT = "#fa9947"; // --accent: oklch(0.77 0.15 58)
const INK = "#2a140a"; // --accent-foreground: oklch(0.22 0.04 45)

const glyph = `<g stroke="${INK}" stroke-width="2.4" stroke-linecap="round" fill="none">
    <path d="M10 10l12 12M22 10L10 22"/>
    <circle cx="9" cy="9" r="3"/><circle cx="23" cy="9" r="3"/>
    <circle cx="9" cy="23" r="3"/><circle cx="23" cy="23" r="3"/>
  </g>`;
// Zwykła ikona: zaokrąglony kwadrat z przezroczystymi rogami.
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="${ACCENT}"/>
  ${glyph}</svg>`;
// Pełne tło (iOS i Android same przycinają kształt); znak w strefie bezpiecznej (maskable: 80%).
const fullBleed = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${ACCENT}"/>
  <g transform="translate(16 16) scale(${scale}) translate(-16 -16)">${glyph}</g></svg>`;

await writeFile(path.join(out, "favicon.svg"), `${rounded}\n`);
const png = (svg, size, file) => sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(path.join(out, file));
await png(rounded, 192, "icon-192.png");
await png(rounded, 512, "icon-512.png");
await png(fullBleed(0.7), 512, "icon-maskable-512.png");
await png(fullBleed(0.85), 180, "apple-touch-icon.png");
console.log("icons written to", out);
