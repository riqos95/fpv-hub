"use client";

import { COMMUNITY_LIMITS } from "@fpv/core";
import { type CommentTarget, type CommentWithAuthor, avatarUrl } from "@fpv/db";
import { Flag, Loader2, Reply, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import { addCommentAction, deleteCommentAction } from "./actions";
import { MentionTextarea } from "./mention-textarea";
import { ReactionButton, TimeAgo, UserText } from "./post-parts";
import { ReportDialog } from "./report-dialog";
import { RankBadge } from "@/modules/ranks/rank-badge";

type Thread = { comment: CommentWithAuthor; replies: CommentWithAuthor[] };

export function CommentsSection({
  target,
  path,
  threads,
  viewerId,
  reactions,
  reactionCounts,
  supabaseUrl,
  now,
  canComment,
}: {
  /** Post albo build, pod którym są komentarze. */
  target: CommentTarget;
  /** Adres strony (powrót po zalogowaniu). */
  path: string;
  threads: Thread[];
  viewerId: string | null;
  reactions: Record<string, string>;
  reactionCounts: Record<string, number>;
  supabaseUrl: string;
  now: string;
  canComment: boolean;
}) {
  const t = useTranslations("community.comment");
  const shared = { viewerId, reactions, reactionCounts, supabaseUrl, now, target, path, canComment };

  return (
    <section id="comments" aria-labelledby="comments-title" className="space-y-4">
      <h2 id="comments-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      {viewerId && canComment ? (
        <CommentForm target={target} />
      ) : !viewerId ? (
        <p className="text-sm text-muted-foreground">
          <Link href={`/auth/login?next=${encodeURIComponent(path)}`} className="text-accent hover:underline">
            {t("loginToComment")}
          </Link>
        </p>
      ) : null}
      {threads.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="space-y-4" data-testid="comment-list">
          {threads.map(({ comment, replies }) => (
            <li key={comment.id} className="space-y-3">
              <CommentItem comment={comment} {...shared} />
              {replies.length > 0 && (
                <ul className="ml-6 space-y-3 border-l border-border pl-4 md:ml-11">
                  {replies.map((r) => (
                    <li key={r.id}>
                      <CommentItem comment={r} rootId={comment.id} {...shared} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CommentItem({
  comment,
  rootId,
  viewerId,
  reactions,
  reactionCounts,
  supabaseUrl,
  now,
  target,
  path,
  canComment,
}: {
  comment: CommentWithAuthor;
  rootId?: string;
  viewerId: string | null;
  reactions: Record<string, string>;
  reactionCounts: Record<string, number>;
  supabaseUrl: string;
  now: string;
  target: CommentTarget;
  path: string;
  canComment: boolean;
}) {
  const t = useTranslations("community");
  const msg = useMessage();
  const router = useRouter();
  const [replying, setReplying] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const a = comment.author;
  const name = a?.display_name ?? a?.username ?? "?";
  const isAuthor = viewerId === comment.author_id;

  return (
    <div className="flex gap-3" data-testid="comment">
      <Avatar src={avatarUrl(supabaseUrl, a?.avatar_path ?? null)} name={name} className="size-8" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="rounded-lg bg-surface-2/60 px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-2 text-sm">
            {a ? (
              <Link href={`/u/${a.username}`} className="font-medium hover:underline">
                {name}
              </Link>
            ) : (
              <span className="font-medium">{name}</span>
            )}
            {a && <RankBadge points={a.points} />}
            <span className="text-xs text-muted-foreground">
              <TimeAgo date={comment.created_at} now={now} />
              {comment.edited_at && ` · ${t("edited")}`}
            </span>
          </div>
          {comment.hidden_at ? (
            <p className="text-sm italic text-muted-foreground">{t("comment.hidden")}</p>
          ) : (
            <UserText text={comment.body} mentions={comment.mentions} className="text-sm" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <ReactionButton
            target={{ commentId: comment.id }}
            initial={reactions[comment.id] ?? null}
            count={reactionCounts[comment.id] ?? 0}
            canInteract={!!viewerId}
            onLoginRequired={() => router.push(`/auth/login?next=${encodeURIComponent(path)}`)}
          />
          {viewerId && canComment && (
            <Button variant="ghost" size="sm" onClick={() => setReplying((r) => !r)}>
              <Reply aria-hidden />
              {t("actions.reply")}
            </Button>
          )}
          {isAuthor && (
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => {
                if (!window.confirm(t("actions.deleteConfirm"))) return;
                start(async () => {
                  const res = await deleteCommentAction(comment.id);
                  if (!res.ok) return setError(res.error);
                  router.refresh();
                });
              }}
            >
              <Trash2 aria-hidden />
              {t("actions.delete")}
            </Button>
          )}
          {viewerId && !isAuthor && (
            <Button variant="ghost" size="sm" onClick={() => setReporting(true)}>
              <Flag aria-hidden />
              {t("actions.report")}
            </Button>
          )}
        </div>
        {error && <Alert variant="danger">{msg(error)}</Alert>}
        {replying && (
          <CommentForm target={target} parentId={rootId ?? comment.id} replyTo={a?.username} onDone={() => setReplying(false)} />
        )}
      </div>
      {reporting && <ReportDialog open onClose={() => setReporting(false)} targetType="comment" targetId={comment.id} />}
    </div>
  );
}

function CommentForm({
  target,
  parentId,
  replyTo,
  onDone,
}: {
  target: CommentTarget;
  parentId?: string;
  replyTo?: string;
  onDone?: () => void;
}) {
  const t = useTranslations("community.comment");
  const msg = useMessage();
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = replyTo ? t("replyPlaceholder", { username: replyTo }) : t("placeholder");

  return (
    <form
      className="space-y-2"
      data-testid={parentId ? "reply-form" : "comment-form"}
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await addCommentAction({ ...target, parentId: parentId ?? null, body });
          if (!res.ok) {
            const field = res.fieldErrors ? Object.values(res.fieldErrors)[0] : null;
            return setError(field ? `validation.${field}` : (res.error ?? "community.errors.generic"));
          }
          setBody("");
          onDone?.();
          router.refresh();
        });
      }}
    >
      <MentionTextarea
        aria-label={label}
        placeholder={label}
        value={body}
        onValueChange={setBody}
        maxLength={COMMUNITY_LIMITS.commentBodyMax}
        rows={2}
        className="min-h-16"
      />
      {error && <Alert variant="danger">{msg(error)}</Alert>}
      <div className="flex justify-end gap-2">
        {onDone && (
          <Button type="button" variant="ghost" size="sm" onClick={onDone}>
            {t("cancel")}
          </Button>
        )}
        <Button type="submit" size="sm" disabled={pending || !body.trim()}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {t("submit")}
        </Button>
      </div>
    </form>
  );
}
