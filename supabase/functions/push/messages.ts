/** Teksty powiadomień na telefonie (język urządzenia zapisany w subskrypcji). */
type Locale = "pl" | "en";

const TITLES: Record<string, Record<Locale, (actor: string) => string>> = {
  comment: { pl: (a) => `${a} skomentował(a) Twój post`, en: (a) => `${a} commented on your post` },
  commentBuild: { pl: (a) => `${a} skomentował(a) Twój build`, en: (a) => `${a} commented on your build` },
  commentArticle: { pl: (a) => `${a} skomentował(a) Twój artykuł`, en: (a) => `${a} commented on your article` },
  commentSpot: { pl: (a) => `${a} skomentował(a) Twoją miejscówkę`, en: (a) => `${a} commented on your spot` },
  reply: { pl: (a) => `${a} odpowiedział(a) na Twój komentarz`, en: (a) => `${a} replied to your comment` },
  follow: { pl: (a) => `${a} zaczyna Cię obserwować`, en: (a) => `${a} started following you` },
  mention: { pl: (a) => `${a} oznaczył(a) Cię w poście`, en: (a) => `${a} mentioned you in a post` },
  mentionComment: { pl: (a) => `${a} oznaczył(a) Cię w komentarzu`, en: (a) => `${a} mentioned you in a comment` },
  message: { pl: (a) => `${a}: nowa wiadomość prywatna`, en: (a) => `${a}: new private message` },
  new_user: { pl: (a) => `Nowy użytkownik: ${a}`, en: (a) => `New user: ${a}` },
  test: { pl: () => "Powiadomienia działają 👍", en: () => "Notifications work 👍" },
};
/** Nazwy rang (kolejność jak w packages/core/src/constants/ranks.ts; funkcja jest wdrażana osobno). */
export const RANK_NAMES: Record<Locale, readonly string[]> = {
  pl: ["Rekrut", "Szeregowy pilot", "Kapral", "Sierżant", "Chorąży", "Porucznik", "Kapitan", "Major", "Pułkownik", "Generał przestworzy"],
  en: ["Recruit", "Airman", "Corporal", "Sergeant", "Warrant Officer", "Lieutenant", "Captain", "Major", "Colonel", "Sky General"],
};
const TEST_BODY = { pl: "Tak dowiesz się o nowych komentarzach i odpowiedziach.", en: "This is how you’ll hear about new comments and replies." };
// Bez treści wiadomości: ekran blokady może zobaczyć ktoś inny.
const MESSAGE_BODY = { pl: "Dotknij, aby przeczytać.", en: "Tap to read." };
const NEW_USER_BODY = { pl: "Zajrzyj na profil i przywitaj się.", en: "Visit the profile and say hello." };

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
    body: d.type === "test" ? TEST_BODY[l] : d.type === "new_user" ? NEW_USER_BODY[l] : d.type === "message" ? MESSAGE_BODY[l] : (d.snippet ?? ""),
    url: `/${l}${d.path}`,
  };
}
