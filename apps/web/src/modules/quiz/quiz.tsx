"use client";

import {
  QUIZ_MODE_IDS,
  QUIZ_MODES,
  type QuizItem,
  type QuizMode,
  correctShownIndex,
  drawQuiz,
  isCorrectChoice,
  scoreQuiz,
} from "@fpv/core";
import { ArrowRight, BookOpen, CheckCircle2, ExternalLink, RotateCcw, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { ShareButton } from "@/modules/shared/share-button";

type Phase =
  | { kind: "menu" }
  | { kind: "run"; mode: QuizMode; items: QuizItem[]; index: number; answers: (number | null)[] }
  | { kind: "result"; mode: QuizMode; items: QuizItem[]; answers: (number | null)[] };

const OFFICIAL_URL = "https://drony.gov.pl";

/** Teksty pytania z tłumaczeń (klucze dynamiczne: quiz.q.<id>). */
function useQuestionText() {
  const t = useTranslations("quiz");
  return (id: string) => ({
    q: t(`q.${id}.q` as never),
    answers: t.raw(`q.${id}.a` as never) as string[],
    why: t(`q.${id}.why` as never),
  });
}

export function Quiz() {
  const t = useTranslations("quiz");
  const [phase, setPhase] = useState<Phase>({ kind: "menu" });
  const rootRef = useRef<HTMLDivElement>(null);

  // Po zmianie ekranu (nowe pytanie, wynik): fokus i widok na początek quizu.
  const screenKey = phase.kind === "run" ? `run-${phase.index}` : phase.kind;
  useEffect(() => {
    if (screenKey === "menu") return;
    const el = rootRef.current?.querySelector<HTMLElement>("[data-quiz-focus]");
    el?.focus({ preventScroll: true });
    if (rootRef.current && rootRef.current.getBoundingClientRect().top < 0) rootRef.current.scrollIntoView({ block: "start" });
  }, [screenKey]);

  function start(mode: QuizMode) {
    // Losowanie w obsłudze kliknięcia (nie w renderze): bez rozjazdu SSR/hydratacji.
    const items = drawQuiz(mode);
    setPhase({ kind: "run", mode, items, index: 0, answers: items.map(() => null) });
  }

  return (
    <div ref={rootRef} className="scroll-mt-24" data-testid="quiz">
      {phase.kind === "menu" && <Menu onStart={start} />}
      {phase.kind === "run" && (
        <Run
          phase={phase}
          onAnswer={(choice) => {
            const answers = [...phase.answers];
            answers[phase.index] = choice;
            setPhase({ ...phase, answers });
          }}
          onNext={() =>
            phase.index + 1 < phase.items.length
              ? setPhase({ ...phase, index: phase.index + 1 })
              : setPhase({ kind: "result", mode: phase.mode, items: phase.items, answers: phase.answers })
          }
          onQuit={() => setPhase({ kind: "menu" })}
        />
      )}
      {phase.kind === "result" && (
        <Result phase={phase} onRetry={() => start(phase.mode)} onMenu={() => setPhase({ kind: "menu" })} />
      )}
      <p className="sr-only" aria-live="polite">
        {phase.kind === "run" ? t("progress", { current: phase.index + 1, total: phase.items.length }) : ""}
      </p>
    </div>
  );
}

function Menu({ onStart }: { onStart: (mode: QuizMode) => void }) {
  const t = useTranslations("quiz");
  return (
    <div className="grid gap-4 md:grid-cols-3" data-testid="quiz-menu">
      {QUIZ_MODE_IDS.map((mode) => (
        <Card key={mode} className="flex flex-col gap-3 p-5">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">{t(`modes.${mode}.title`)}</h2>
            <Badge variant="muted">{t("questionsCount", { count: Math.min(QUIZ_MODES[mode].count, QUIZ_MODES[mode].bank.length) })}</Badge>
          </div>
          <p className="flex-1 text-sm text-muted-foreground">{t(`modes.${mode}.body`)}</p>
          <Button type="button" onClick={() => onStart(mode)} data-testid={`quiz-start-${mode}`}>
            {t("start")}
            <ArrowRight aria-hidden />
          </Button>
        </Card>
      ))}
    </div>
  );
}

function Run({
  phase,
  onAnswer,
  onNext,
  onQuit,
}: {
  phase: Extract<Phase, { kind: "run" }>;
  onAnswer: (choice: number) => void;
  onNext: () => void;
  onQuit: () => void;
}) {
  const t = useTranslations("quiz");
  const text = useQuestionText();
  const item = phase.items[phase.index]!;
  const q = text(item.id);
  const chosen = phase.answers[phase.index] ?? null;
  const answered = chosen !== null;
  const correctIdx = correctShownIndex(item);
  const ok = answered && isCorrectChoice(item, chosen);
  const last = phase.index + 1 === phase.items.length;
  const progress = Math.round(((phase.index + (answered ? 1 : 0)) / phase.items.length) * 100);

  return (
    <Card className="space-y-5 p-5 md:p-6" data-testid="quiz-run" data-question={item.id}>
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <span data-testid="quiz-progress">{t("progress", { current: phase.index + 1, total: phase.items.length })}</span>
        <Button type="button" variant="ghost" size="sm" onClick={onQuit} data-testid="quiz-quit">
          {t("quit")}
        </Button>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-label={t("progressLabel")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
      >
        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
      </div>

      <h2 tabIndex={-1} data-quiz-focus className="text-lg font-semibold leading-snug outline-none md:text-xl" data-testid="quiz-question">
        {q.q}
      </h2>

      <div role="group" aria-label={t("answersLabel")} className="grid gap-2">
        {item.order.map((src, shown) => {
          const isChosen = chosen === shown;
          const state = !answered ? "idle" : shown === correctIdx ? "correct" : isChosen ? "wrong" : "idle";
          return (
            <button
              key={src}
              type="button"
              disabled={answered}
              onClick={() => onAnswer(shown)}
              aria-pressed={isChosen}
              data-testid="quiz-answer"
              data-state={state}
              className={cn(
                "flex items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors",
                state === "idle" && "border-border bg-surface/70 enabled:hover:border-accent/60 enabled:hover:bg-surface-2",
                state === "correct" && "border-success/60 bg-success/10",
                state === "wrong" && "border-danger/60 bg-danger/10",
                answered && state === "idle" && "opacity-70",
              )}
            >
              <span className="mt-px font-semibold text-muted-foreground">{String.fromCharCode(65 + shown)}</span>
              <span className="flex-1">{q.answers[src]}</span>
              {state === "correct" && <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />}
              {state === "wrong" && <XCircle className="size-4 shrink-0 text-danger" aria-hidden />}
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="space-y-3" data-testid="quiz-feedback" data-correct={ok}>
          <Alert variant={ok ? "success" : "danger"}>
            <p className="font-semibold">{ok ? t("correct") : t("wrong")}</p>
            {!ok && <p>{t("correctAnswer", { answer: q.answers[0]! })}</p>}
            <p>{q.why}</p>
            {item.see && (
              <Link href={`/cheatsheet#${item.see}`} className="inline-flex items-center gap-1 text-accent hover:underline">
                <BookOpen className="size-3.5" aria-hidden />
                {t("seeCheatsheet")}
              </Link>
            )}
          </Alert>
          <div className="flex justify-end">
            <Button type="button" onClick={onNext} data-testid="quiz-next">
              {last ? t("finish") : t("next")}
              <ArrowRight aria-hidden />
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function Result({
  phase,
  onRetry,
  onMenu,
}: {
  phase: Extract<Phase, { kind: "result" }>;
  onRetry: () => void;
  onMenu: () => void;
}) {
  const t = useTranslations("quiz");
  const text = useQuestionText();
  const result = scoreQuiz(phase.items, phase.answers);
  const mistakes = phase.items
    .map((item, i) => ({ item, answer: phase.answers[i] ?? null }))
    .filter(({ item, answer }) => answer === null || !isCorrectChoice(item, answer));

  return (
    <div className="space-y-6" data-testid="quiz-result" data-passed={result.passed}>
      <Card className="space-y-4 p-6 text-center">
        <h2 tabIndex={-1} data-quiz-focus className="text-sm font-semibold uppercase tracking-wide text-muted-foreground outline-none">
          {t("result.title")} · {t(`modes.${phase.mode}.title`)}
        </h2>
        <p className={cn("text-5xl font-bold", result.passed ? "text-success" : "text-warning")} data-testid="quiz-percent">
          {result.percent}%
        </p>
        <p className="text-muted-foreground" data-testid="quiz-score">
          {t("result.score", { correct: result.correct, total: result.total })}
        </p>
        <p className="font-semibold">{result.passed ? t("result.passed") : t("result.failed")}</p>
        <p className="text-xs text-muted-foreground">{t("result.estimate")}</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button type="button" onClick={onRetry} data-testid="quiz-retry">
            <RotateCcw aria-hidden />
            {t("result.retry")}
          </Button>
          <Button type="button" variant="secondary" onClick={onMenu} data-testid="quiz-menu-button">
            {t("result.otherMode")}
          </Button>
          <ShareButton
            size="default"
            title={t("title")}
            text={t("result.shareText", { mode: t(`modes.${phase.mode}.title`), percent: result.percent })}
          />
        </div>
        <a
          href={OFFICIAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-accent hover:underline"
        >
          {t("result.official")}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </Card>

      <section className="space-y-3" aria-labelledby="quiz-mistakes-title">
        <h3 id="quiz-mistakes-title" className="text-lg font-semibold tracking-tight">
          {t("result.mistakes")}
        </h3>
        {mistakes.length === 0 ? (
          <Alert variant="success">{t("result.noMistakes")}</Alert>
        ) : (
          <ul className="space-y-3" data-testid="quiz-mistakes">
            {mistakes.map(({ item, answer }) => {
              const q = text(item.id);
              return (
                <li key={item.id}>
                  <Card className="space-y-2 p-4 text-sm">
                    <p className="font-semibold">{q.q}</p>
                    {answer !== null && (
                      <p className="text-danger">{t("result.yourAnswer", { answer: q.answers[item.order[answer]!]! })}</p>
                    )}
                    <p className="text-success">{t("correctAnswer", { answer: q.answers[0]! })}</p>
                    <p className="text-muted-foreground">{q.why}</p>
                    {item.see && (
                      <Link href={`/cheatsheet#${item.see}`} className="inline-flex items-center gap-1 text-accent hover:underline">
                        <BookOpen className="size-3.5" aria-hidden />
                        {t("seeCheatsheet")}
                      </Link>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
