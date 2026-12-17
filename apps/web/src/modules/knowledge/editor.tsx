"use client";

import {
  ARTICLE_LEVELS,
  ARTICLE_LIMITS,
  articleImagePath,
  articleSchema,
  fieldErrors,
  imageExtension,
  isAcceptedPostImage,
  parseMarkdown,
  slugify,
} from "@fpv/core";
import { ARTICLE_MEDIA_BUCKET } from "@fpv/db";
import { Bold, Code, Heading2, ImagePlus, Italic, Link2, List, Loader2, Quote, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { getBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { useMessage } from "@/modules/auth/form-parts";
import { compressPostImage } from "@/modules/community/media";
import { deleteArticleAction, saveArticleAction } from "./actions";
import { MarkdownView, articleImagePrefix } from "./markdown-view";

export type ArticleEditorInitial = {
  id: string | null;
  title: string;
  slug: string;
  categoryId: string;
  level: string;
  excerpt: string;
  body: string;
  published: boolean;
};

type Category = { id: string; name: string };

export function ArticleEditor({
  initial,
  categories,
  supabaseUrl,
}: {
  initial: ArticleEditorInitial;
  categories: Category[];
  supabaseUrl: string;
}) {
  const t = useTranslations("knowledge.editor");
  const tk = useTranslations("knowledge");
  const msg = useMessage();
  const router = useRouter();
  const uid = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [categoryId, setCategoryId] = useState(initial.categoryId || categories[0]?.id || "");
  const [level, setLevel] = useState(initial.level || "beginner");
  const [excerpt, setExcerpt] = useState(initial.excerpt);
  const [body, setBody] = useState(initial.body);
  const [publish, setPublish] = useState(initial.published);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "upload" | "delete" | null>(null);

  const prefix = articleImagePrefix(supabaseUrl);
  const deferredBody = useDeferredValue(body);
  const blocks = useMemo(() => parseMarkdown(deferredBody, { isAllowedImage: (s) => s.startsWith(prefix) }), [deferredBody, prefix]);
  const autoSlug = slugify(title, ARTICLE_LIMITS.slugMax);

  /** Wstawia znaczniki wokół zaznaczenia (albo na początku linii dla bloków). */
  function wrap(before: string, after = "", placeholder = "") {
    const el = bodyRef.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const selected = body.slice(s, e) || placeholder;
    const next = body.slice(0, s) + before + selected + after + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, s + before.length + selected.length);
    });
  }
  function linePrefix(p: string) {
    const el = bodyRef.current;
    if (!el) return;
    const s = el.selectionStart;
    const lineStart = body.lastIndexOf("\n", s - 1) + 1;
    setBody(body.slice(0, lineStart) + p + body.slice(lineStart));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + p.length, s + p.length);
    });
  }

  async function uploadImage(file: File) {
    setFormError(null);
    if (!isAcceptedPostImage(file.type)) return setFormError("knowledge.editor.imageType");
    const supabase = getBrowserClient();
    if (!supabase) return setFormError("auth.errors.notConfigured");
    setBusy("upload");
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("auth.errors.sessionExpired");
      // Kompresja na urządzeniu: mniejszy plik i usunięte metadane EXIF (np. GPS).
      const out = await compressPostImage(file).catch(() => null);
      if (!out) throw new Error("community.errors.imageDecode");
      const path = articleImagePath(auth.user.id, imageExtension(out.type) ?? "webp", crypto.randomUUID());
      const { error } = await supabase.storage
        .from(ARTICLE_MEDIA_BUCKET)
        .upload(path, out.blob, { contentType: out.type, upsert: false, cacheControl: "31536000" });
      if (error) throw new Error("knowledge.editor.uploadFailed");
      wrap(`\n![`, `](${prefix}${path})\n`, t("imageAlt"));
    } catch (err) {
      setFormError(err instanceof Error && err.message ? err.message : "community.errors.generic");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const input = { title, slug, categoryId, level, excerpt, body, publish };
    const parsed = articleSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy("save");
    const res = await saveArticleAction(input, initial.id);
    if (!res.ok) {
      if (res.fieldErrors) setErrors(res.fieldErrors);
      setFormError(res.error ?? null);
      setBusy(null);
      return;
    }
    router.push(`/knowledge/${res.slug}`);
    router.refresh();
  }

  async function remove() {
    if (!initial.id || !window.confirm(t("deleteConfirm"))) return;
    setBusy("delete");
    const res = await deleteArticleAction(initial.id);
    if (!res.ok) {
      setFormError(res.error);
      setBusy(null);
      return;
    }
    router.push("/knowledge");
    router.refresh();
  }

  const err = (key: string) => (errors[key] ? msg(`validation.${errors[key]}`) : null);
  const id = (k: string) => `${uid}-${k}`;
  const tool = "grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-foreground";

  return (
    <form onSubmit={submit} className="space-y-5" data-testid="article-editor" noValidate>
      <Card>
        <CardContent className="space-y-4 pt-5">
          <Field id={id("title")} label={t("title")} error={err("title")}>
            <Input
              {...fieldAria(id("title"), err("title"))}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={ARTICLE_LIMITS.titleMax}
              required
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id={id("slug")} label={t("slug")} hint={t("slugHint")} error={err("slug")}>
              <Input
                {...fieldAria(id("slug"), err("slug"), true)}
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                maxLength={ARTICLE_LIMITS.slugMax}
                placeholder={autoSlug}
              />
            </Field>
            <Field id={id("category")} label={t("category")} error={err("categoryId")}>
              <Select {...fieldAria(id("category"), err("categoryId"))} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id={id("level")} label={t("level")} error={err("level")}>
              <Select {...fieldAria(id("level"), err("level"))} value={level} onChange={(e) => setLevel(e.target.value)}>
                {ARTICLE_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {tk(`levels.${l}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field id={id("excerpt")} label={t("excerpt")} hint={t("excerptHint")} error={err("excerpt")}>
            <Textarea
              {...fieldAria(id("excerpt"), err("excerpt"), true)}
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              maxLength={ARTICLE_LIMITS.excerptMax}
              rows={2}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-0.5" role="toolbar" aria-label={t("toolbar")}>
              <button type="button" className={tool} onClick={() => linePrefix("## ")} title={t("tools.heading")} aria-label={t("tools.heading")}>
                <Heading2 className="size-4" aria-hidden />
              </button>
              <button type="button" className={tool} onClick={() => wrap("**", "**", t("tools.boldText"))} title={t("tools.bold")} aria-label={t("tools.bold")}>
                <Bold className="size-4" aria-hidden />
              </button>
              <button type="button" className={tool} onClick={() => wrap("*", "*", t("tools.italicText"))} title={t("tools.italic")} aria-label={t("tools.italic")}>
                <Italic className="size-4" aria-hidden />
              </button>
              <button type="button" className={tool} onClick={() => linePrefix("- ")} title={t("tools.list")} aria-label={t("tools.list")}>
                <List className="size-4" aria-hidden />
              </button>
              <button type="button" className={tool} onClick={() => linePrefix("> ")} title={t("tools.quote")} aria-label={t("tools.quote")}>
                <Quote className="size-4" aria-hidden />
              </button>
              <button type="button" className={tool} onClick={() => wrap("`", "`", "kod")} title={t("tools.code")} aria-label={t("tools.code")}>
                <Code className="size-4" aria-hidden />
              </button>
              <button type="button" className={tool} onClick={() => wrap("[", "](https://)", t("tools.linkText"))} title={t("tools.link")} aria-label={t("tools.link")}>
                <Link2 className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                className={tool}
                onClick={() => fileRef.current?.click()}
                disabled={busy === "upload"}
                title={t("tools.image")}
                aria-label={t("tools.image")}
              >
                {busy === "upload" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                tabIndex={-1}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadImage(f);
                }}
                data-testid="article-image-input"
              />
            </div>
            <div className="flex rounded-md border border-border p-0.5 text-xs lg:hidden" role="tablist">
              {(["write", "preview"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  onClick={() => setTab(k)}
                  className={cn("rounded px-3 py-1 font-medium", tab === k ? "bg-accent-soft text-accent" : "text-muted-foreground")}
                >
                  {t(`tabs.${k}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className={cn(tab === "preview" && "hidden lg:block")}>
              <Field id={id("body")} label={t("body")} hint={t("bodyHint")} error={err("body")}>
                <Textarea
                  {...fieldAria(id("body"), err("body"), true)}
                  ref={bodyRef}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={ARTICLE_LIMITS.bodyMax}
                  rows={24}
                  className="min-h-[28rem] font-mono text-sm leading-6"
                  spellCheck
                />
              </Field>
              <p className="mt-1 text-right text-xs text-muted-foreground tabular-nums">
                {`${body.length.toLocaleString()} / ${ARTICLE_LIMITS.bodyMax.toLocaleString()}`}
              </p>
            </div>
            <div className={cn("space-y-1.5", tab === "write" && "hidden lg:block")}>
              <p className="text-sm font-medium">{t("preview")}</p>
              <div className="min-h-[28rem] rounded-md border border-border bg-surface p-4" data-testid="article-preview">
                {body.trim() ? <MarkdownView blocks={blocks} /> : <p className="text-sm text-muted-foreground">{t("previewEmpty")}</p>}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={publish}
              onChange={(e) => setPublish(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--color-accent)]"
              data-testid="article-publish"
            />
            <span>
              <span className="font-medium">{t("publish")}</span>
              <span className="block text-xs text-muted-foreground">{t("publishHint")}</span>
            </span>
          </label>
          {formError && <Alert variant="danger">{msg(formError)}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!!busy} data-testid="article-save">
              {busy === "save" ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
              {busy === "save" ? t("saving") : t("save")}
            </Button>
            <Button asChild variant="ghost">
              <Link href={initial.id ? `/knowledge/${initial.slug}` : "/knowledge"}>{t("cancel")}</Link>
            </Button>
            {initial.id && (
              <Button type="button" variant="ghost" className="ml-auto text-danger" onClick={remove} disabled={!!busy} data-testid="article-delete">
                <Trash2 aria-hidden />
                {t("delete")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
