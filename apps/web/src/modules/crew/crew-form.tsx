"use client";

import { CREW_NOTE_MAX } from "@fpv/core";
import type { City, CrewEntry } from "@fpv/db";
import { Handshake, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, fieldAria } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { useMessage } from "@/modules/auth/form-parts";
import { communityErrorKey } from "@/modules/community/errors";
import { CityPicker } from "./city-picker";

/** Własny wpis „Szukam ekipy”: domyślnie wyłączony, widoczny dopiero po zapisaniu przez użytkownika. */
export function CrewForm({ initial, suggestion }: { initial: CrewEntry | null; suggestion: City | null }) {
  const t = useTranslations("crew");
  const msg = useMessage();
  const router = useRouter();
  const [entry, setEntry] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [city, setCity] = useState<City | null>(initial?.city ?? suggestion);
  const [note, setNote] = useState(initial?.note ?? "");
  const [cityError, setCityError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"saved" | "disabled" | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(next: CrewEntry | null) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const db = await loadBrowserClient();
      // Bez miasta funkcja usuwa wpis (wyłączenie).
      const { error: err } = db ? await db.rpc("set_crew", { p_city: (next?.city.id ?? null) as number, p_note: next?.note ?? undefined }) : { error: {} };
      if (err) return setError(communityErrorKey(err));
      setEntry(next);
      setEditing(false);
      setDone(next ? "saved" : "disabled");
      router.refresh();
    } catch {
      setError("community.errors.generic");
    } finally {
      setBusy(false);
    }
  }

  const showForm = !entry || editing;
  return (
    <Card className="space-y-4 p-5" data-testid="crew-mine">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Handshake className="size-5 text-accent" aria-hidden />
          {entry ? t("mineOn", { city: entry.city.name }) : t("mineOff")}
        </h2>
        {entry && !editing && (
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => save(null)}>
              {t("disable")}
            </Button>
          </div>
        )}
      </div>
      {entry && !editing && entry.note && <p className="text-sm whitespace-pre-line break-words">{entry.note}</p>}
      {done && !editing && <Alert variant="success">{t(done)}</Alert>}
      {error && <Alert variant="danger">{msg(error)}</Alert>}
      {showForm && (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setCityError(!city);
            if (city) void save({ city, note: note.trim() || null });
          }}
        >
          <Field id="crewCity" label={t("city")} hint={t("cityHint")} error={cityError && !city ? t("cityRequired") : null}>
            <CityPicker id="crewCity" value={city} onChange={setCity} error={cityError && !city ? t("cityRequired") : null} />
          </Field>
          <Field id="crewNote" label={t("note")} hint={t("noteHint", { max: CREW_NOTE_MAX })}>
            <Textarea {...fieldAria("crewNote", null, true)} rows={2} maxLength={CREW_NOTE_MAX} placeholder={t("notePlaceholder")} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-xs text-muted-foreground">{t("privacy")}</p>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="animate-spin" aria-hidden />}
              {entry ? t("save") : t("enable")}
            </Button>
            {editing && (
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                {t("cancel")}
              </Button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}
