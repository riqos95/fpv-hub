import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { Children, Fragment, isValidElement, type ReactNode } from "react";

/**
 * Obrazki podglądu linków (Open Graph, 1200×630) generowane przez serwer strony
 * (next/og, bez zewnętrznych usług). Kolory jak w ciemnym motywie aplikacji.
 */

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const C = {
  bg: "#150f0c",
  surface: "#221915",
  border: "#3a2c24",
  fg: "#f6eee7",
  muted: "#bba99b",
  accent: "#f19a3e",
};

// Figtree (licencja OFL, assets/og/OFL.txt): ten sam krój co w aplikacji, z polskimi znakami.
// Pliki TTF w repozytorium (satori nie czyta WOFF2); dołączane do funkcji przez outputFileTracingIncludes.
let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 800; style: "normal" }[]> | null = null;
function loadFonts() {
  fonts ??= Promise.all(
    (
      [
        ["Figtree-Regular.ttf", 400],
        ["Figtree-ExtraBold.ttf", 800],
      ] as const
    ).map(async ([file, weight]) => ({
      name: "Figtree",
      data: await readFile(join(process.cwd(), "assets/og", file)),
      weight,
      style: "normal" as const,
    })),
  );
  return fonts;
}

const ATTR_KEEP_CASE = new Set(["viewBox"]);

function escapeAttr(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** Prosta serializacja rysunku SVG (elementy, fragmenty, tablice, komponenty bez hooków). */
export function svgMarkup(node: ReactNode, colors: Record<string, string>): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return escapeAttr(String(node));
  if (Array.isArray(node)) return node.map((n) => svgMarkup(n, colors)).join("");
  if (!isValidElement(node)) return "";
  const { type } = node;
  const props = (node.props ?? {}) as Record<string, unknown> & { children?: ReactNode };
  if (type === Fragment) return Children.toArray(props.children).map((n) => svgMarkup(n, colors)).join("");
  if (typeof type === "function") return svgMarkup((type as (p: unknown) => ReactNode)(props), colors);
  if (typeof type !== "string") return "";
  const attrs = Object.entries(props)
    .filter(([k, v]) => k !== "children" && v !== undefined && v !== null && typeof v !== "function" && typeof v !== "object")
    .map(([k, v]) => {
      const name = ATTR_KEEP_CASE.has(k) ? k : k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
      const value = colors[String(v)] ?? String(v);
      return ` ${name}="${escapeAttr(value)}"`;
    })
    .join("");
  const inner = Children.toArray(props.children).map((n) => svgMarkup(n, colors)).join("");
  return `<${type}${attrs}>${inner}</${type}>`;
}

/** Rysunek (np. typu części) jako obraz data:URI do osadzenia w karcie. */
export function svgDataUri(content: ReactNode, viewBox: string, accentVar: string): string {
  const body = svgMarkup(content, { currentColor: C.fg, [accentVar]: C.accent });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" color="${C.fg}">${body}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function clamp(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export type OgCardProps = {
  /** Nazwa serwisu w nagłówku karty. */
  site: string;
  /** Mały napis nad tytułem (np. „Build FPV”). */
  kicker?: string;
  title: string;
  subtitle?: string | null;
  chips?: (string | null | undefined | false)[];
  /** Obraz po prawej (data:URI). */
  art?: string;
  /** Adres strony w stopce (bez protokołu). */
  host?: string;
};

export async function ogCard({ site, kicker, title, subtitle, chips = [], art, host }: OgCardProps): Promise<ImageResponse> {
  const list = chips.filter((c): c is string => typeof c === "string" && c.trim() !== "").slice(0, 5);
  const titleText = clamp(title, 90);
  const titleSize = titleText.length > 60 ? 58 : titleText.length > 34 ? 68 : 80;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: `radial-gradient(900px 520px at 100% 0%, rgba(241,154,62,0.22), ${C.bg} 70%)`,
          backgroundColor: C.bg,
          color: C.fg,
          fontFamily: "Figtree",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              width: 52,
              height: 52,
              borderRadius: 16,
              backgroundColor: C.accent,
              color: C.bg,
              alignItems: "center",
              justifyContent: "center",
              fontSize: 26,
              fontWeight: 800,
            }}
          >
            {initials(site)}
          </div>
          <div style={{ display: "flex", fontSize: 32, fontWeight: 800, letterSpacing: -0.5 }}>{site}</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 18 }}>
            {kicker && (
              <div style={{ display: "flex", fontSize: 28, fontWeight: 800, color: C.accent, textTransform: "uppercase", letterSpacing: 2 }}>
                {kicker}
              </div>
            )}
            <div style={{ display: "flex", fontSize: titleSize, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5 }}>{titleText}</div>
            {subtitle && <div style={{ display: "flex", fontSize: 30, color: C.muted, lineHeight: 1.3 }}>{clamp(subtitle, 120)}</div>}
          </div>
          {art && (
            <div
              style={{
                display: "flex",
                width: 320,
                height: 260,
                borderRadius: 32,
                border: `2px solid ${C.border}`,
                backgroundColor: C.surface,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- obraz w karcie OG (satori), nie na stronie */}
              <img src={art} width={272} height={204} alt="" />
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {list.map((chip) => (
              <div
                key={chip}
                style={{
                  display: "flex",
                  fontSize: 26,
                  padding: "8px 20px",
                  borderRadius: 999,
                  border: `2px solid ${C.border}`,
                  backgroundColor: C.surface,
                  color: C.fg,
                }}
              >
                {clamp(chip, 32)}
              </div>
            ))}
          </div>
          {host && <div style={{ display: "flex", fontSize: 24, color: C.muted }}>{host}</div>}
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}

/** Wspólne dane kart: nazwa serwisu i adres w stopce. */
export function ogHost(siteUrl: string): string {
  return siteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
}
