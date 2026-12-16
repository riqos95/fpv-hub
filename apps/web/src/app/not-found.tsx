import { DEFAULT_LOCALE } from "@fpv/i18n";
import messages from "../../messages/pl.json";

// 404 dla ścieżek poza obsługiwanymi językami (np. /en przy wyłączonym angielskim).
export default function GlobalNotFound() {
  const t = messages.notFound;
  return (
    <html lang={DEFAULT_LOCALE}>
      <body className="grid min-h-dvh place-items-center bg-background p-6 text-center text-foreground">
        <div className="space-y-3">
          <h1 className="text-2xl font-semibold">{t.title}</h1>
          <p className="text-muted-foreground">{t.description}</p>
          <a className="inline-block text-accent underline-offset-4 hover:underline" href={`/${DEFAULT_LOCALE}`}>
            {t.back}
          </a>
        </div>
      </body>
    </html>
  );
}
