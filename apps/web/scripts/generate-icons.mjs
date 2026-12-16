// Generuje ikony PWA z jednego SVG (uruchom: pnpm --filter @fpv/web icons).
import sharp from "sharp";
import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const out = join(dirname(fileURLToPath(import.meta.url)), "../public/icons");
await mkdir(out, { recursive: true });

const BG = "#0d0e11";
const ACCENT = "#2fa8f5";
const mark = (stroke) => `
  <g stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" fill="none">
    <path d="M10 10l12 12M22 10L10 22"/>
    <circle cx="9" cy="9" r="3"/><circle cx="23" cy="9" r="3"/>
    <circle cx="9" cy="23" r="3"/><circle cx="23" cy="23" r="3"/>
  </g>`;

// Ikona standardowa: zaokrąglony kafelek w kolorze akcentu.
const standard = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="${ACCENT}"/>${mark(BG)}</svg>`;
// Maskable: pełne tło, znak w strefie bezpiecznej (~60%).
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${BG}"/><g transform="translate(6.4 6.4) scale(0.6)"><rect width="32" height="32" rx="9" fill="${ACCENT}"/>${mark(BG)}</g></svg>`;
// Apple: bez przezroczystości (iOS sam zaokrągla rogi).
const apple = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${ACCENT}"/><g transform="translate(3.2 3.2) scale(0.8)">${mark(BG)}</g></svg>`;

const render = (svg, size, file) => sharp(Buffer.from(svg), { density: 1200 }).resize(size, size).png().toFile(join(out, file));

await Promise.all([
  render(standard, 192, "icon-192.png"),
  render(standard, 512, "icon-512.png"),
  render(maskable, 512, "icon-maskable-512.png"),
  render(apple, 180, "apple-touch-icon.png"),
  writeFile(join(out, "favicon.svg"), standard),
]);
console.log("Icons written to", out);
