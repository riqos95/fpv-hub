import { describe, expect, it } from "vitest";
import { markdownToc, markdownToPlainText, parseInline, parseMarkdown, readingMinutes, safeHref, slugify } from "./markdown";

const BUCKET = "https://example.supabase.co/storage/v1/object/public/article-media/";
const opts = { isAllowedImage: (src: string) => src.startsWith(BUCKET) };

describe("safeHref", () => {
  it("accepts http(s), mailto, relative and anchors", () => {
    expect(safeHref("https://betaflight.com/docs")).toEqual({ href: "https://betaflight.com/docs", external: true });
    expect(safeHref("/pl/techlab")).toEqual({ href: "/pl/techlab", external: false });
    expect(safeHref("#sekcja")).toEqual({ href: "#sekcja", external: false });
    expect(safeHref("mailto:a@b.pl")?.external).toBe(true);
  });
  it("rejects dangerous schemes and protocol-relative urls", () => {
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x", "//evil.com", "/\\evil.com", "http:/x", "https://a b", ""]) {
      expect(safeHref(bad)).toBeNull();
    }
  });
});

describe("parseInline", () => {
  it("parses emphasis, code and links", () => {
    expect(parseInline("a **b** *c* `d` [e](https://x.pl)")).toEqual([
      { type: "text", text: "a " },
      { type: "strong", children: [{ type: "text", text: "b" }] },
      { type: "text", text: " " },
      { type: "em", children: [{ type: "text", text: "c" }] },
      { type: "text", text: " " },
      { type: "code", text: "d" },
      { type: "text", text: " " },
      { type: "link", href: "https://x.pl", external: true, children: [{ type: "text", text: "e" }] },
    ]);
  });
  it("keeps raw HTML as plain text", () => {
    expect(parseInline('<img src=x onerror="alert(1)">')).toEqual([{ type: "text", text: '<img src=x onerror="alert(1)">' }]);
  });
  it("turns unsafe links into text", () => {
    expect(parseInline("[klik](javascript:alert(1))")).toEqual([{ type: "text", text: "klik" }]);
  });
  it("leaves snake_case and lone markers alone", () => {
    expect(parseInline("set_motor_dir and 2 * 3 = 6")).toEqual([{ type: "text", text: "set_motor_dir and 2 * 3 = 6" }]);
    expect(parseInline("cena \\*promocyjna\\*")).toEqual([{ type: "text", text: "cena *promocyjna*" }]);
    expect(parseInline("window.__xss = 1 i window.__xss = 2")).toEqual([{ type: "text", text: "window.__xss = 1 i window.__xss = 2" }]);
    expect(parseInline("__mocno__ tak")[0]).toMatchObject({ type: "strong" });
  });
  it("allows images only from the allowed bucket", () => {
    expect(parseInline(`![schemat](${BUCKET}u/a.webp)`, opts)).toEqual([{ type: "image", src: `${BUCKET}u/a.webp`, alt: "schemat" }]);
    expect(parseInline("![x](https://evil.com/a.png)", opts)).toEqual([{ type: "text", text: "x" }]);
    expect(parseInline(`![x](${BUCKET}a.webp)`)).toEqual([{ type: "text", text: "x" }]);
  });
  it("handles pathological input quickly", () => {
    const evil = "*a ".repeat(20000) + "[".repeat(20000) + "**".repeat(10000) + "__a".repeat(10000);
    const t = Date.now();
    parseInline(evil);
    expect(Date.now() - t).toBeLessThan(1500);
  });
});

describe("parseMarkdown", () => {
  it("parses blocks", () => {
    const md = [
      "# Tytuł",
      "",
      "Akapit w",
      "dwóch liniach.",
      "",
      "- jeden",
      "- dwa",
      "  ciąg dalszy",
      "",
      "3. trzy",
      "4. cztery",
      "",
      "> cytat",
      "",
      "```bash",
      "diff all",
      "```",
      "",
      "---",
      "- [ ] zadanie",
      "- [x] zrobione",
    ].join("\n");
    const blocks = parseMarkdown(md);
    expect(blocks.map((b) => b.type)).toEqual(["heading", "paragraph", "list", "list", "blockquote", "code", "hr", "list"]);
    expect(blocks[0]).toMatchObject({ level: 2, id: "tytul" });
    expect(blocks[1]).toEqual({ type: "paragraph", children: [{ type: "text", text: "Akapit w dwóch liniach." }] });
    expect(blocks[2]).toMatchObject({ ordered: false, items: [{ checked: null }, { children: [{ text: "dwa ciąg dalszy" }] }] });
    expect(blocks[3]).toMatchObject({ ordered: true, start: 3 });
    expect(blocks[5]).toEqual({ type: "code", lang: "bash", text: "diff all" });
    expect(blocks[7]).toMatchObject({ items: [{ checked: false }, { checked: true }] });
  });
  it("gives unique heading ids and a table of contents", () => {
    const blocks = parseMarkdown("## Plan artykułu\n## Plan artykułu\n### Łączenie\n#### Szczegół");
    expect(markdownToc(blocks)).toEqual([
      { id: "plan-artykulu", level: 2, text: "Plan artykułu" },
      { id: "plan-artykulu-1", level: 2, text: "Plan artykułu" },
      { id: "laczenie", level: 3, text: "Łączenie" },
    ]);
  });
  it("does not interpret markdown inside code blocks", () => {
    expect(parseMarkdown("```\n# nie nagłówek\n**x**\n```")).toEqual([{ type: "code", lang: null, text: "# nie nagłówek\n**x**" }]);
  });
  it("limits blockquote nesting", () => {
    const blocks = parseMarkdown("> > > > > głęboko");
    expect(JSON.stringify(blocks).length).toBeLessThan(400);
  });
});

describe("helpers", () => {
  it("slugify transliterates Polish", () => {
    expect(slugify("Żółć gęślą jaźń: Łódź!")).toBe("zolc-gesla-jazn-lodz");
    expect(slugify("  ---  ")).toBe("");
    expect(slugify("a".repeat(50) + " " + "b".repeat(80), 100)).toBe("a".repeat(50));
  });
  it("plain text and reading time", () => {
    expect(markdownToPlainText("## Nagłówek\n\n**Pogrubione** i [link](https://x.pl).")).toBe("Nagłówek Pogrubione i link.");
    expect(readingMinutes("słowo ".repeat(1000))).toBe(5);
    expect(readingMinutes("")).toBe(1);
  });
});
