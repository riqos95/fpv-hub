// Stałe i pomocnicze funkcje społeczności bez zod: używa ich każda strona z postami, więc muszą być lekkie.
/** Kategorie postów (zgodne z CHECK w bazie). „news” zarezerwowane na aktualności z panelu admina. */
export const POST_CATEGORIES = ["discussion", "question", "flight", "build", "tips", "news"] as const;
export type PostCategory = (typeof POST_CATEGORIES)[number];
/** Kategorie, które użytkownik może wybrać przy dodawaniu posta. */
export const USER_POST_CATEGORIES = ["discussion", "question", "flight", "build", "tips"] as const satisfies readonly PostCategory[];

export const REACTION_KINDS = ["like", "fire", "wow", "helpful"] as const;
export type ReactionKind = (typeof REACTION_KINDS)[number];

export const REPORT_REASONS = ["spam", "abuse", "nsfw", "dangerous", "illegal", "misinformation", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_TARGETS = ["post", "comment", "profile", "build", "review", "spot"] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const FEED_SORTS = ["new", "top"] as const;
export type FeedSort = (typeof FEED_SORTS)[number];

/** Najdłuższa wiadomość prywatna (ten sam limit w bazie). */
export const MESSAGE_BODY_MAX = 2000;

export const COMMUNITY_LIMITS = {
  postBodyMax: 5000,
  commentBodyMax: 2000,
  reportDetailsMax: 1000,
  pageSize: 20,
  searchMin: 2,
  searchMax: 40,
  /** Okno „popularnych” postów. */
  topWindowDays: 30,
} as const;

/**
 * Limity mediów (plan Free: 1 GB storage i 5 GB transferu miesięcznie).
 * Zdjęcia kompresowane w przeglądarce do WebP (Safari na iPhonie: JPEG).
 * Filmy do 1 GB są zmniejszane na urządzeniu (WebCodecs: maks. 1280 px, 30 kl./s, bitrate dobrany do długości),
 * więc w storage zostaje plik do ~18 MB. Bucket nadal przyjmuje najwyżej 20 MB na plik.
 * Te same limity wymusza baza (liczba plików, typy) i bucket.
 */
export const POST_MEDIA_LIMITS = {
  maxImages: 4,
  maxVideos: 1,
  imageMaxInputBytes: 15 * 1024 * 1024,
  imageMaxUploadBytes: 2 * 1024 * 1024,
  imageMaxSide: 1600,
  imageQuality: 0.82,
  imageAcceptedTypes: ["image/jpeg", "image/png", "image/webp"] as const,
  /** Największy plik wysyłany do storage (limit bucketu). */
  videoMaxBytes: 20 * 1024 * 1024,
  /** Największy film, jaki można wybrać — przed wysyłką jest zmniejszany. */
  videoMaxInputBytes: 1024 * 1024 * 1024,
  /** Docelowy rozmiar po zmniejszeniu (zapas pod limitem bucketu). */
  videoTargetBytes: 18 * 1024 * 1024,
  /** Mniejsze filmy w rozdzielczości do `videoMaxSide` są wysyłane bez zmian. */
  videoKeepOriginalBytes: 8 * 1024 * 1024,
  videoMaxSide: 1280,
  videoMaxFps: 30,
  videoMaxBitrate: 2_500_000,
  videoMinBitrate: 250_000,
  videoAudioBitrate: 96_000,
  videoMaxSeconds: 120,
  videoAcceptedTypes: ["video/mp4", "video/webm", "video/quicktime"] as const,
} as const;

const VIDEO_EXT: Record<(typeof POST_MEDIA_LIMITS.videoAcceptedTypes)[number], string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export function isAcceptedPostImage(type: string): boolean {
  return (POST_MEDIA_LIMITS.imageAcceptedTypes as readonly string[]).includes(type);
}

export function isAcceptedPostVideo(type: string): boolean {
  return (POST_MEDIA_LIMITS.videoAcceptedTypes as readonly string[]).includes(type);
}

export function videoExtension(type: string): string | null {
  return isAcceptedPostVideo(type) ? VIDEO_EXT[type as keyof typeof VIDEO_EXT] : null;
}

/** Ścieżka pliku posta: <autor>/<post>/<plik> (wymuszane też przez RLS i trigger w bazie). */
export function postMediaPath(userId: string, postId: string, index: number, ext: string): string {
  return `${userId}/${postId}/${index}-${Date.now()}.${ext}`;
}

/** Wymiary po przeskalowaniu tak, by dłuższy bok nie przekraczał `maxSide` (bez powiększania). */
export function scaleToFit(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const k = maxSide / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** Sprawdza wybrane pliki posta; zwraca klucz błędu i18n albo null. */
export function validatePostFiles(files: readonly { type: string; size: number }[]): string | null {
  const images = files.filter((f) => isAcceptedPostImage(f.type));
  const videos = files.filter((f) => isAcceptedPostVideo(f.type));
  if (images.length + videos.length !== files.length) return "media.type";
  if (images.length > POST_MEDIA_LIMITS.maxImages) return "media.tooManyImages";
  if (videos.length > POST_MEDIA_LIMITS.maxVideos) return "media.tooManyVideos";
  if (images.some((f) => f.size > POST_MEDIA_LIMITS.imageMaxInputBytes)) return "media.imageTooLarge";
  if (videos.some((f) => f.size > POST_MEDIA_LIMITS.videoMaxInputBytes)) return "media.videoTooLarge";
  return null;
}

/**
 * Bitrate obrazu (bit/s) dla zmniejszanego filmu, tak by obraz i dźwięk zmieściły się w `targetBytes`.
 * Ograniczony z góry (wyżej nie widać różnicy przy 720p) i z dołu (null: film za długi na ten rozmiar).
 */
export function videoTargetBitrate(
  durationSeconds: number,
  targetBytes: number = POST_MEDIA_LIMITS.videoTargetBytes,
  withAudio = true,
): number | null {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return null;
  const total = (targetBytes * 8 * 0.95) / durationSeconds; // 5% na kontener
  const video = Math.floor(total - (withAudio ? POST_MEDIA_LIMITS.videoAudioBitrate : 0));
  if (video < POST_MEDIA_LIMITS.videoMinBitrate) return null;
  return Math.min(video, POST_MEDIA_LIMITS.videoMaxBitrate);
}

/** Czy film trzeba zmniejszyć przed wysyłką (za duży plik albo rozdzielczość). */
export function videoNeedsCompression(size: number, width: number, height: number): boolean {
  if (size > POST_MEDIA_LIMITS.videoKeepOriginalBytes) return true;
  return Math.max(width, height) > POST_MEDIA_LIMITS.videoMaxSide;
}

export type TextToken = { type: "text"; value: string } | { type: "mention"; value: string; username: string } | { type: "link"; value: string; href: string };

const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;

/**
 * Dzieli tekst użytkownika na zwykły tekst i linki http(s). Renderowane jako tekst React
 * (bez HTML), więc nie ma ryzyka XSS; inne schematy (javascript:, data:) nie są linkowane.
 * `mentions`: nicki oznaczone w treści (z bazy); tylko one stają się linkami do profili.
 */
export function tokenizeText(text: string, mentions: readonly string[] = []): TextToken[] {
  const out: TextToken[] = [];
  const pushText = (value: string) => out.push(...(mentions.length ? splitMentions(value, mentions) : [{ type: "text" as const, value }]));
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index ?? 0;
    let url = m[0];
    // Interpunkcja na końcu zdania nie należy do linku.
    const trail = /[.,;:!?)\]]+$/.exec(url)?.[0] ?? "";
    if (trail) url = url.slice(0, -trail.length);
    if (start > last) pushText(text.slice(last, start));
    out.push({ type: "link", value: url, href: url });
    last = start + url.length;
  }
  if (last < text.length) pushText(text.slice(last));
  return out;
}

/** Oznaczenia @nick: tylko nicki z listy zapisanej przez bazę (private.mentioned_usernames, te same zasady). */
function splitMentions(text: string, known: readonly string[]): TextToken[] {
  const out: TextToken[] = [];
  let last = 0;
  for (const m of text.matchAll(/@([a-z0-9_]{3,24})(?![a-z0-9_])/gi)) {
    const start = m.index ?? 0;
    const username = m[1]!.toLowerCase();
    // Bez lookbehind w wyrażeniu: starsze iPhone'y (iOS < 16.4) go nie obsługują.
    if (!known.includes(username) || /[a-z0-9_@/]/i.test(text.charAt(start - 1))) continue;
    if (start > last) out.push({ type: "text", value: text.slice(last, start) });
    out.push({ type: "mention", value: m[0], username });
    last = start + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

/** Oznaczenie wpisywane tuż przed kursorem („@”, „@ri”): pozycja znaku @ i wpisany początek nicku. */
export function mentionQuery(value: string, caret: number): { start: number; text: string } | null {
  const m = /(?:^|[^a-z0-9_@/])@([a-z0-9_]{0,24})$/i.exec(value.slice(0, caret));
  return m ? { start: caret - m[1]!.length - 1, text: m[1]!.toLowerCase() } : null;
}

/**
 * Miniatury zdjęć (posty, buildy, miejscówki): drugi, mały plik zapisywany przy wysyłce obok oryginału.
 * Listy i karty pobierają miniaturę zamiast pełnego zdjęcia 1600 px (mniej transferu z planu Free,
 * szybsze ładowanie). Bez płatnych transformacji obrazów po stronie serwera.
 */
export const THUMBNAIL_LIMITS = {
  maxSide: 640,
  quality: 0.75,
  maxUploadBytes: 300 * 1024,
} as const;

/** Czy zdjęcie o tych wymiarach potrzebuje miniatury (mniejsze niż miniatura — nie). */
export function needsThumbnail(width: number, height: number): boolean {
  return Math.max(width, height) > THUMBNAIL_LIMITS.maxSide;
}

/** Wymiary miniatury dla zdjęcia o podanych wymiarach. */
export function thumbnailSize(width: number, height: number): { width: number; height: number } {
  return scaleToFit(width, height, THUMBNAIL_LIMITS.maxSide);
}

/** Ścieżka miniatury: ten sam folder co oryginał, sufiks "-t" (np. a/b/1-123.webp → a/b/1-123-t.jpg). */
export function thumbnailPath(path: string, ext: "webp" | "jpg"): string {
  return `${path.replace(/\.[^./]+$/, "")}-t.${ext}`;
}

/**
 * Atrybut srcset dla zdjęcia z miniaturą: przeglądarka sama wybierze mniejszy plik, gdy wystarczy
 * (z uwzględnieniem gęstości ekranu i `sizes`). Bez miniatury lub wymiarów — undefined (tylko src).
 */
export function imageSrcSet(input: {
  fullUrl: string;
  thumbUrl: string | null;
  width: number | null;
  height: number | null;
}): string | undefined {
  const { fullUrl, thumbUrl, width, height } = input;
  if (!thumbUrl || !width || !height) return undefined;
  const thumb = thumbnailSize(width, height);
  return `${thumbUrl} ${thumb.width}w, ${fullUrl} ${width}w`;
}
