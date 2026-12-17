/**
 * Bezpieczny parser podzbioru Markdown dla bazy wiedzy.
 *
 * Wynik to drzewo (AST) zwykłych obiektów, które aplikacja zamienia na elementy React.
 * Nigdy nie produkujemy HTML-a ani nie przepuszczamy surowego HTML z treści: znaczniki
 * w tekście są zwykłym tekstem (React je escapuje). Linki tylko http(s), mailto i ścieżki
 * względne; obrazy tylko z adresów dozwolonych przez wywołującego (nasz bucket).
 *
 * Obsługiwane: nagłówki (#), akapity, listy (-, *, 1.), listy zadań ([ ] / [x]), cytaty (>),
 * bloki kodu (```), linia pozioma (---), **pogrubienie**, *kursywa*, `kod`, [link](url),
 * ![obraz](url), ucieczki znakiem \.
 */

export type MdInline =
  | { type: "text"; text: string }
  | { type: "strong"; children: MdInline[] }
  | { type: "em"; children: MdInline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; external: boolean; children: MdInline[] }
  | { type: "image"; src: string; alt: string };

export type MdListItem = { checked: boolean | null; children: MdInline[] };

export type MdBlock =
  | { type: "heading"; level: 2 | 3 | 4; id: string; children: MdInline[] }
  | { type: "paragraph"; children: MdInline[] }
  | { type: "list"; ordered: boolean; start: number; items: MdListItem[] }
  | { type: "blockquote"; children: MdBlock[] }
  | { type: "code"; lang: string | null; text: string }
  | { type: "hr" };

export type MdOptions = {
  /** Czy obraz z tego adresu może być wyświetlony (domyślnie: żaden). */
  isAllowedImage?: (src: string) => boolean;
};

const MAX_INLINE_DEPTH = 6;
const MAX_QUOTE_DEPTH = 3;
/** Jak daleko szukamy znacznika zamykającego (ochrona przed kwadratowym czasem na złośliwym tekście). */
const MAX_SCAN = 1000;

function findWithin(s: string, needle: string, from: number): number {
  const end = s.indexOf(needle, from);
  return end >= 0 && end - from <= MAX_SCAN ? end : -1;
}

// ----------------------------------------------------------------------------- adresy

/** Bezpieczny adres linku albo null (np. `javascript:`, `data:`, `//host`). */
export function safeHref(raw: string): { href: string; external: boolean } | null {
  const url = raw.trim();
  if (!url || /[\s<>"]/.test(url) || url.length > 2000) return null;
  if (url.startsWith("#")) return { href: url, external: false };
  if (url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\")) return { href: url, external: false };
  if (/^https?:\/\/[^/\\]/i.test(url)) return { href: url, external: true };
  if (/^mailto:[^@\s]+@[^@\s]+$/i.test(url)) return { href: url, external: true };
  return null;
}

// ----------------------------------------------------------------------------- inline

const ESCAPABLE = new Set("\\`*_{}[]()#+-.!>|~");

function pushText(out: MdInline[], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.type === "text") last.text += text;
  else out.push({ type: "text", text });
}

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** Indeks nawiasu zamykającego `close` dla otwierającego na pozycji `open` (z zagnieżdżeniem). */
function matching(s: string, open: number, o: string, close: string): number {
  let depth = 0;
  const limit = Math.min(s.length, open + MAX_SCAN);
  for (let i = open; i < limit; i++) {
    const c = s[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === o) depth++;
    else if (c === close && --depth === 0) return i;
  }
  return -1;
}

export function parseInline(s: string, opts: MdOptions = {}, depth = 0): MdInline[] {
  const out: MdInline[] = [];
  if (depth > MAX_INLINE_DEPTH) {
    pushText(out, s);
    return out;
  }
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;

    if (c === "\\" && i + 1 < s.length && ESCAPABLE.has(s[i + 1]!)) {
      pushText(out, s[i + 1]!);
      i += 2;
      continue;
    }

    if (c === "`") {
      const end = findWithin(s, "`", i + 1);
      if (end > i + 1) {
        out.push({ type: "code", text: s.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Obraz ![alt](src) i link [tekst](href).
    if ((c === "!" && s[i + 1] === "[") || c === "[") {
      const open = c === "!" ? i + 1 : i;
      const closeBracket = matching(s, open, "[", "]");
      if (closeBracket > 0 && s[closeBracket + 1] === "(") {
        const closeParen = matching(s, closeBracket + 1, "(", ")");
        if (closeParen > 0) {
          const label = s.slice(open + 1, closeBracket);
          const target = s.slice(closeBracket + 2, closeParen).trim();
          if (c === "!") {
            if (/^https:\/\/\S+$/i.test(target) && opts.isAllowedImage?.(target)) {
              out.push({ type: "image", src: target, alt: label.trim() });
            } else {
              pushText(out, label);
            }
            i = closeParen + 1;
            continue;
          }
          const link = safeHref(target);
          const children = parseInline(label, opts, depth + 1);
          if (link && label.trim()) out.push({ type: "link", ...link, children });
          else for (const ch of children) ch.type === "text" ? pushText(out, ch.text) : out.push(ch);
          i = closeParen + 1;
          continue;
        }
      }
    }

    // **pogrubienie** / __pogrubienie__
    if ((c === "*" || c === "_") && s[i + 1] === c && (c === "*" || !isWordChar(s[i - 1]))) {
      const marker = c + c;
      // Zamknięcie `__` nie może stać w środku słowa (jak w CommonMark): `a.__b__c` to zwykły tekst.
      let end = findWithin(s, marker, i + 2);
      while (end > 0 && c === "_" && isWordChar(s[end + 2])) end = end - i > MAX_SCAN ? -1 : findWithin(s, marker, end + 1);
      if (end > i + 2 && s[i + 2] !== " " && s[end - 1] !== " ") {
        out.push({ type: "strong", children: parseInline(s.slice(i + 2, end), opts, depth + 1) });
        i = end + 2;
        continue;
      }
    }

    // *kursywa* / _kursywa_ (podkreślenie tylko na granicy słowa: snake_case zostaje tekstem).
    if ((c === "*" || c === "_") && s[i + 1] !== c && s[i + 1] !== " " && (c === "*" || !isWordChar(s[i - 1]))) {
      let end = -1;
      const limit = Math.min(s.length, i + MAX_SCAN);
      for (let j = i + 1; j < limit; j++) {
        if (s[j] === "\\") {
          j++;
          continue;
        }
        if (s[j] === c && s[j - 1] !== " " && s[j + 1] !== c && (c === "*" || !isWordChar(s[j + 1]))) {
          end = j;
          break;
        }
      }
      if (end > i + 1) {
        out.push({ type: "em", children: parseInline(s.slice(i + 1, end), opts, depth + 1) });
        i = end + 1;
        continue;
      }
    }

    pushText(out, c);
    i++;
  }
  return out;
}

// ----------------------------------------------------------------------------- bloki

const RE_FENCE = /^\s{0,3}(```|~~~)\s*([\w+-]{0,20})\s*$/;
const RE_HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const RE_QUOTE = /^\s{0,3}>\s?/;
const RE_UL = /^\s{0,3}[-*+]\s+(.*)$/;
const RE_OL = /^\s{0,3}(\d{1,9})[.)]\s+(.*)$/;
const RE_TASK = /^\[([ xX])\]\s+(.*)$/;

function startsBlock(line: string): boolean {
  return RE_FENCE.test(line) || RE_HEADING.test(line) || RE_HR.test(line) || RE_QUOTE.test(line) || RE_UL.test(line) || RE_OL.test(line);
}

/** Identyfikator kotwicy z tekstu nagłówka (polskie znaki → ASCII). */
export function slugify(text: string, max = 100): string {
  const map: Record<string, string> = { ł: "l", Ł: "l", ß: "ss", æ: "ae", ø: "o", đ: "d" };
  const ascii = text
    .replace(/[łŁßæøđ]/g, (ch) => map[ch] ?? ch)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  let slug = ascii.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (slug.length > max) slug = slug.slice(0, max).replace(/-[^-]*$/, "") || slug.slice(0, max);
  return slug.replace(/-+$/, "");
}

function plain(nodes: MdInline[]): string {
  return nodes
    .map((n) => (n.type === "text" || n.type === "code" ? n.text : n.type === "image" ? n.alt : plain(n.children)))
    .join("");
}

function parseBlocks(lines: string[], opts: MdOptions, ids: Map<string, number>, quoteDepth: number): MdBlock[] {
  const blocks: MdBlock[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = RE_FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s{0,3}${fence[1]}\\s*$`).test(lines[i]!)) body.push(lines[i++]!);
      i++; // zamknięcie (albo koniec dokumentu)
      blocks.push({ type: "code", lang: fence[2] || null, text: body.join("\n") });
      continue;
    }

    const heading = RE_HEADING.exec(line);
    if (heading) {
      const children = parseInline(heading[2]!, opts);
      const level = Math.min(Math.max(heading[1]!.length, 2), 4) as 2 | 3 | 4;
      const base = slugify(plain(children), 60) || "sekcja";
      const n = ids.get(base) ?? 0;
      ids.set(base, n + 1);
      blocks.push({ type: "heading", level, id: n ? `${base}-${n}` : base, children });
      i++;
      continue;
    }

    if (RE_HR.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    if (RE_QUOTE.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && lines[i]!.trim() && (RE_QUOTE.test(lines[i]!) || !startsBlock(lines[i]!))) {
        inner.push(lines[i]!.replace(RE_QUOTE, ""));
        i++;
      }
      if (quoteDepth >= MAX_QUOTE_DEPTH) {
        blocks.push({ type: "paragraph", children: parseInline(inner.join(" "), opts) });
      } else {
        blocks.push({ type: "blockquote", children: parseBlocks(inner, opts, ids, quoteDepth + 1) });
      }
      continue;
    }

    const ul = RE_UL.exec(line);
    const ol = ul ? null : RE_OL.exec(line);
    if (ul || ol) {
      const ordered = !!ol;
      const itemRe = ordered ? RE_OL : RE_UL;
      const texts: string[] = [];
      while (i < lines.length) {
        const l = lines[i]!;
        const m = itemRe.exec(l);
        if (m) {
          texts.push((ordered ? m[2] : m[1])!);
        } else if (l.trim() && /^\s+/.test(l) && !startsBlock(l) && texts.length) {
          texts[texts.length - 1] += " " + l.trim(); // kontynuacja punktu
        } else {
          break;
        }
        i++;
      }
      const items = texts.map((t) => {
        const task = RE_TASK.exec(t);
        return task
          ? { checked: task[1] !== " ", children: parseInline(task[2]!, opts) }
          : { checked: null, children: parseInline(t, opts) };
      });
      blocks.push({ type: "list", ordered, start: ordered ? Number(ol![1]) : 1, items });
      continue;
    }

    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && (para.length === 0 || !startsBlock(lines[i]!))) {
      para.push(lines[i]!.trim());
      i++;
    }
    blocks.push({ type: "paragraph", children: parseInline(para.join(" "), opts) });
  }
  return blocks;
}

export function parseMarkdown(source: string, opts: MdOptions = {}): MdBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  return parseBlocks(lines, opts, new Map(), 0);
}

/** Spis treści: nagłówki poziomu 2 i 3. */
export function markdownToc(blocks: readonly MdBlock[]): { id: string; level: 2 | 3; text: string }[] {
  return blocks.flatMap((b) =>
    b.type === "heading" && b.level <= 3 ? [{ id: b.id, level: b.level as 2 | 3, text: plain(b.children) }] : [],
  );
}

/** Czysty tekst (np. do zajawki i wyszukiwania). */
export function markdownToPlainText(source: string): string {
  const walk = (blocks: MdBlock[]): string[] =>
    blocks.flatMap((b) => {
      switch (b.type) {
        case "heading":
        case "paragraph":
          return [plain(b.children)];
        case "list":
          return b.items.map((it) => plain(it.children));
        case "blockquote":
          return walk(b.children);
        case "code":
          return [b.text];
        default:
          return [];
      }
    });
  return walk(parseMarkdown(source)).join(" ").replace(/\s+/g, " ").trim();
}

/** Szacowany czas czytania w minutach (~200 słów/min), co najmniej 1. */
export function readingMinutes(source: string): number {
  const words = markdownToPlainText(source).split(" ").filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
