/**
 * Tryb awaryjny: gdy baza nie odpowiada albo Supabase wstrzyma projekt po przekroczeniu limitu (HTTP 402),
 * proxy podstawia strony z zapisanej kopii (/backup). Działa samo i samo się wyłącza.
 */
export type Outage = "quota" | "down" | null;

/** `null` = brak odpowiedzi (sieć, limit czasu). 4xx inne niż 402 to odpowiedź działającej bazy. */
export function classifyOutage(status: number | null): Outage {
  if (status === 402) return "quota";
  return status === null || status >= 500 ? "down" : null;
}

/** Działy, które nie potrzebują bazy. */
const WORKS_OFFLINE = new Set(["techlab", "cheatsheet", "checklist", "quiz", "install", "ranks"]);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Dokąd skierować ścieżkę (bez języka) w trakcie awarii: `null` = strona działa bez bazy.
 * `status` 503 mówi wyszukiwarkom, że to przerwa, a nie nowa treść strony.
 */
export function backupPath(path: string): { path: string; status: 200 | 503 } | null {
  const [section = "", item, ...rest] = path.split("/").filter(Boolean);
  if (!section) return { path: "/backup", status: 200 };
  if (WORKS_OFFLINE.has(section) && !item) return null;
  if (section === "knowledge" || section === "components") {
    if (!item) return { path: `/backup/${section}`, status: 200 };
    if (!rest.length && (section === "knowledge" ? SLUG : UUID).test(item) && item !== "new") return { path: `/backup/${section}/${item}`, status: 200 };
  }
  return { path: "/backup", status: 503 };
}

const HEALTHY_MS = 60_000;
const OUTAGE_MS = 20_000;
/** Po dłuższej ciszy na serwerze zapamiętany stan nic nie znaczy: czekamy na nowy. */
const EXPIRED_MS = 300_000;
const TIMEOUT_MS = 2_500;

/** Pamięta stan bazy między żądaniami; po czasie odświeża go w tle, żeby nie spowalniać stron. */
export function createOutageMonitor(probe: () => Promise<number | null>, now: () => number = Date.now) {
  let state: { outage: Outage; at: number } | null = null;
  let running: Promise<void> | null = null;

  function check() {
    running ??= (async () => {
      let outage = classifyOutage(await probe());
      // Pojedyncze potknięcie sieci nie może włączyć trybu awaryjnego.
      if (outage === "down") outage = classifyOutage(await probe());
      state = { outage, at: now() };
    })().finally(() => {
      running = null;
    });
    return running;
  }

  return async function current(background: (p: Promise<void>) => void): Promise<Outage> {
    if (!state || now() - state.at > EXPIRED_MS) await check();
    else if (now() - state.at > (state.outage ? OUTAGE_MS : HEALTHY_MS)) background(check());
    return state?.outage ?? null;
  };
}

/** Najmniejsze możliwe zapytanie: jedno id z publicznej tabeli. */
export function supabaseProbe(env: { url: string; anonKey: string }) {
  return async () => {
    try {
      const res = await fetch(`${env.url}/rest/v1/article_categories?select=id&limit=1`, {
        headers: { apikey: env.anonKey },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      await res.body?.cancel();
      return res.status;
    } catch {
      return null;
    }
  };
}
