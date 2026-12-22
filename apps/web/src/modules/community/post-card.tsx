"use client";

import { COMMUNITY_LIMITS, USER_POST_CATEGORIES } from "@fpv/core";
import { type PostWithAuthor, avatarUrl } from "@fpv/db";
import { EyeOff, Flag, Link2, MessageCircle, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import { deletePostAction, updatePostAction } from "./actions";
import { MentionTextarea } from "./mention-textarea";
import { BookmarkButton, MediaGallery, ReactionButton, TimeAgo, UserText } from "./post-parts";
import { ReportDialog } from "./report-dialog";
import { RankBadge } from "@/modules/ranks/rank-badge";

export type Viewer = { userId: string | null; reactions: Record<string, string>; saved: string[] };

const FEED_PREVIEW_CHARS = 600;

export function PostCard({
  post,
  viewer,
  supabaseUrl,
  now,
  variant = "feed",
  priority = false,
}: {
  post: PostWithAuthor;
  viewer: Viewer;
  supabaseUrl: string;
  now: string;
  variant?: "feed" | "detail";
  /** Pierwszy post na ekranie: zdjęcie bez leniwego ładowania (LCP). */
  priority?: boolean;
}) {
  const t = useTranslations("community");
  const msg = useMessage();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menu]);

  const author = post.author;
  const name = author?.display_name ?? author?.username ?? "?";
  const isAuthor = viewer.userId === post.author_id;
  const loggedIn = !!viewer.userId;
  const href = `/community/post/${post.id}`;
  const long = variant === "feed" && post.body.length > FEED_PREVIEW_CHARS;
  const text = long ? `${post.body.slice(0, FEED_PREVIEW_CHARS).trimEnd()}…` : post.body;
  const loginRequired = () => router.push(`/auth/login?next=${encodeURIComponent(href)}`);

  function remove() {
    setMenu(false);
    if (!window.confirm(t("actions.deleteConfirm"))) return;
    start(async () => {
      const res = await deletePostAction(post.id);
      if (!res.ok) return setError(res.error);
      if (variant === "detail") router.push("/community");
      else router.refresh();
    });
  }

  async function copyLink() {
    setMenu(false);
    await navigator.clipboard?.writeText(`${window.location.origin}${window.location.pathname.split("/").slice(0, 2).join("/")}${href}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card className="overflow-visible" data-testid="post-card">
      <article className="space-y-3 p-4 md:p-5">
        <header className="flex items-start gap-3">
          <Link href={author ? `/u/${author.username}` : "#"} aria-label={name} className="shrink-0 rounded-full">
            <Avatar src={avatarUrl(supabaseUrl, author?.avatar_path ?? null)} name={name} />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {author ? (
                <Link prefetch={false} href={`/u/${author.username}`} className="truncate font-medium hover:underline">
                  {name}
                </Link>
              ) : (
                <span className="font-medium">{name}</span>
              )}
              {author && <RankBadge points={author.points} />}
              {author && <span className="truncate text-sm text-muted-foreground">@{author.username}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Link href={href} className="inline-flex min-h-6 items-center hover:underline">
                <TimeAgo date={post.published_at ?? post.created_at} now={now} />
              </Link>
              {post.edited_at && <span>· {t("edited")}</span>}
              <Badge variant="muted">{t(`categories.${post.category as "discussion"}`)}</Badge>
            </div>
          </div>
          <div ref={menuRef} className="relative">
            <Button variant="ghost" size="icon" className="size-8" aria-label={t("actions.menu")} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              <MoreHorizontal aria-hidden />
            </Button>
            {menu && (
              <div role="menu" className="absolute right-0 z-20 mt-1 w-48 rounded-md border border-border bg-surface p-1 shadow-lg">
                <MenuItem icon={Link2} label={t("actions.share")} onClick={copyLink} />
                {isAuthor && <MenuItem icon={Pencil} label={t("actions.edit")} onClick={() => (setMenu(false), setEditing(true))} />}
                {isAuthor && <MenuItem icon={Trash2} label={t("actions.delete")} onClick={remove} danger />}
                {!isAuthor && (
                  <MenuItem icon={Flag} label={t("actions.report")} onClick={() => (setMenu(false), loggedIn ? setReporting(true) : loginRequired())} />
                )}
              </div>
            )}
          </div>
        </header>

        {post.hidden_at && (
          <Alert variant="warning">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <EyeOff className="size-4" aria-hidden />
              {t("hiddenByModeration")}
            </span>
            {post.hidden_reason && <span>{t("hiddenReason", { reason: post.hidden_reason })}</span>}
          </Alert>
        )}

        {editing ? (
          <EditPost post={post} onDone={() => setEditing(false)} />
        ) : (
          <div className={variant === "detail" ? "text-base" : "text-sm"}>
            <UserText text={text} mentions={post.mentions} />
            {long && (
              <Link href={href} className="text-sm text-accent hover:underline">
                {t("openPost")}
              </Link>
            )}
          </div>
        )}

        <MediaGallery media={post.media} supabaseUrl={supabaseUrl} priority={priority || variant === "detail"} />

        <footer className="flex items-center gap-1 border-t border-border pt-2">
          <ReactionButton
            target={{ postId: post.id }}
            initial={viewer.reactions[post.id] ?? null}
            count={post.reaction_count}
            canInteract={loggedIn}
            onLoginRequired={loginRequired}
          />
          <Link href={`${href}#comments`} className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-surface-2">
            <MessageCircle className="size-4" aria-hidden />
            {t("comments", { count: post.comment_count })}
          </Link>
          <span className="ml-auto" />
          {copied && <span className="text-xs text-success">{t("actions.copied")}</span>}
          {loggedIn && <BookmarkButton targetId={post.id} initial={viewer.saved.includes(post.id)} />}
        </footer>
        {error && <Alert variant="danger">{msg(error)}</Alert>}
        {pending && <span className="sr-only" aria-live="polite" />}
      </article>
      {reporting && <ReportDialog open onClose={() => setReporting(false)} targetType="post" targetId={post.id} />}
    </Card>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: typeof Link2;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-sm hover:bg-surface-2 ${danger ? "text-danger" : ""}`}
    >
      <Icon className="size-4" aria-hidden />
      {label}
    </button>
  );
}

function EditPost({ post, onDone }: { post: PostWithAuthor; onDone: () => void }) {
  const t = useTranslations("community");
  const msg = useMessage();
  const router = useRouter();
  const [body, setBody] = useState(post.body);
  const [category, setCategory] = useState(post.category);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updatePostAction({ postId: post.id, category, body });
          if (!res.ok) {
            const field = res.fieldErrors ? Object.values(res.fieldErrors)[0] : null;
            return setError(field ? `validation.${field}` : (res.error ?? "community.errors.generic"));
          }
          onDone();
          router.refresh();
        });
      }}
    >
      <MentionTextarea aria-label={t("composer.body")} value={body} onValueChange={setBody} maxLength={COMMUNITY_LIMITS.postBodyMax} rows={5} />
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label={t("composer.category")} value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto">
          {USER_POST_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`categories.${c}`)}
            </option>
          ))}
        </Select>
        <span className="ml-auto" />
        <Button type="button" variant="ghost" onClick={onDone}>
          {t("edit.cancel")}
        </Button>
        <Button type="submit" disabled={pending}>
          {t("edit.save")}
        </Button>
      </div>
      {error && <Alert variant="danger">{msg(error)}</Alert>}
    </form>
  );
}
