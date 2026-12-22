/** Teksty powiadomień na telefonie (język urządzenia zapisany w subskrypcji). */
type Locale = "pl" | "en";

const TITLES: Record<string, Record<Locale, (actor: string) => string>> = {
  comment: { pl: (a) => `${a} skomentował(a) Twój post`, en: (a) => `${a} commented on your post` },
  commentBuild: { pl: (a) => `${a} skomentował(a) Twój build`, en: (a) => `${a} commented on your build` },
  commentArticle: { pl: (a) => `${a} skomentował(a) Twój artykuł`, en: (a) => `${a} commented on your article` },
  commentSpot: { pl: (a) => `${a} skomentował(a) Twoją miejscówkę`, en: (a) => `${a} commented on your spot` },
  reply: { pl: (a) => `${a} odpowiedział(a) na Twój komentarz`, en: (a) => `${a} replied to your comment` },
  follow: { pl: (a) => `${a} zaczyna Cię obserwować`, en: (a) => `${a} started following you` },
  test: { pl: () => "Powiadomienia działają 👍", en: () => "Notifications work 👍" },
};
/** Nazwy rang (kolejność jak w packages/core/src/constants/ranks.ts; funkcja jest wdrażana osobno). */
export const RANK_NAMES: Record<Locale, readonly string[]> = {
  pl: ["Rekrut", "Szeregowy pilot", "Kapral", "Sierżant", "Chorąży", "Porucznik", "Kapitan", "Major", "Pułkownik", "Generał przestworzy"],
  en: ["Recruit", "Airman", "Corporal", "Sergeant", "Warrant Officer", "Lieutenant", "Captain", "Major", "Colonel", "Sky General"],
};
const TEST_BODY = { pl: "Tak dowiesz się o nowych komentarzach i odpowiedziach.", en: "This is how you’ll hear about new comments and replies." };

export type PushData = { type: string; actor: string | null; snippet: string | null; path: string };

/** Treść dla service workera (public/sw.js); null dla typów, których nie wysyłamy na telefon. */
export function buildMessage(d: PushData, locale: string) {
  const l: Locale = locale === "en" ? "en" : "pl";
  if (d.type === "rank") {
    const name = RANK_NAMES[l][Number(d.snippet?.slice(5))];
    if (!name) return null;
    return {
      title: l === "pl" ? `Awans! Twoja nowa ranga: ${name}` : `Promoted! Your new rank: ${name}`,
      body: l === "pl" ? "Zobacz, ile brakuje do następnej." : "See how far the next one is.",
      url: `/${l}${d.path}`,
    };
  }
  const title = TITLES[d.type]?.[l];
  if (!title) return null;
  return {
    title: title(d.actor ?? (l === "pl" ? "Ktoś" : "Someone")),
    body: d.type === "test" ? TEST_BODY[l] : (d.snippet ?? ""),
    url: `/${l}${d.path}`,
  };
}
