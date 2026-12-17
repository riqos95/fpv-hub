import type { MdBlock, MdInline } from "@fpv/core";
import { Fragment, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * Renderowanie drzewa Markdown jako elementów React (bez dangerouslySetInnerHTML).
 * Tekst jest escapowany przez React; adresy linków i obrazów sprawdził już parser.
 * Bez dyrektywy "use client": działa na serwerze (artykuł) i w przeglądarce (podgląd w edytorze).
 */
function Inline({ nodes }: { nodes: MdInline[] }): ReactNode {
  return nodes.map((n, i) => {
    switch (n.type) {
      case "text":
        return <Fragment key={i}>{n.text}</Fragment>;
      case "strong":
        return (
          <strong key={i} className="font-semibold text-foreground">
            <Inline nodes={n.children} />
          </strong>
        );
      case "em":
        return (
          <em key={i}>
            <Inline nodes={n.children} />
          </em>
        );
      case "code":
        return (
          <code key={i} className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em]">
            {n.text}
          </code>
        );
      case "image":
        return (
          // eslint-disable-next-line @next/next/no-img-element -- obrazy artykułów z Supabase Storage
          <img key={i} src={n.src} alt={n.alt} loading="lazy" decoding="async" className="my-2 inline-block max-h-[32rem] max-w-full rounded-lg border border-border" />
        );
      case "link": {
        const children = <Inline nodes={n.children} />;
        const cls = "font-medium text-accent underline-offset-2 hover:underline";
        if (n.external) {
          return (
            <a key={i} href={n.href} target="_blank" rel="noopener noreferrer nofollow ugc" className={cls}>
              {children}
            </a>
          );
        }
        if (n.href.startsWith("#")) {
          return (
            <a key={i} href={n.href} className={cls}>
              {children}
            </a>
          );
        }
        return (
          <Link key={i} href={n.href} className={cls}>
            {children}
          </Link>
        );
      }
    }
  });
}

function Blocks({ blocks }: { blocks: MdBlock[] }): ReactNode {
  return blocks.map((b, i) => {
    switch (b.type) {
      case "heading": {
        const Tag = `h${b.level}` as "h2" | "h3" | "h4";
        return (
          <Tag
            key={i}
            id={b.id}
            className={cn(
              "scroll-mt-20 font-semibold tracking-tight text-foreground",
              b.level === 2 && "mt-8 text-xl",
              b.level === 3 && "mt-6 text-lg",
              b.level === 4 && "mt-5 text-base",
            )}
          >
            <Inline nodes={b.children} />
          </Tag>
        );
      }
      case "paragraph":
        return (
          <p key={i} className="mt-3 leading-7">
            <Inline nodes={b.children} />
          </p>
        );
      case "list": {
        const items = b.items.map((it, j) => (
          <li key={j} className={cn("leading-7", it.checked !== null && "list-none -ml-5 flex items-start gap-2")}>
            {it.checked !== null && (
              <input type="checkbox" checked={it.checked} readOnly disabled className="mt-2 size-4 shrink-0" aria-hidden tabIndex={-1} />
            )}
            <span>
              <Inline nodes={it.children} />
            </span>
          </li>
        ));
        return b.ordered ? (
          <ol key={i} start={b.start} className="mt-3 list-decimal space-y-1 pl-6">
            {items}
          </ol>
        ) : (
          <ul key={i} className="mt-3 list-disc space-y-1 pl-6">
            {items}
          </ul>
        );
      }
      case "blockquote":
        return (
          <blockquote key={i} className="mt-4 rounded-r-lg border-l-4 border-accent/50 bg-accent-soft/30 px-4 py-2 [&>*:first-child]:mt-0">
            <Blocks blocks={b.children} />
          </blockquote>
        );
      case "code":
        return (
          <pre key={i} className="mt-4 overflow-x-auto rounded-lg border border-border bg-surface-2 p-3 text-sm" data-lang={b.lang ?? undefined}>
            <code className="font-mono">{b.text}</code>
          </pre>
        );
      case "hr":
        return <hr key={i} className="my-6 border-border" />;
    }
  });
}

export function MarkdownView({ blocks, className }: { blocks: MdBlock[]; className?: string }) {
  return (
    <div className={cn("min-w-0 break-words text-[0.95rem] text-foreground/90 [&>*:first-child]:mt-0", className)} data-testid="markdown">
      <Blocks blocks={blocks} />
    </div>
  );
}

/** Adres publiczny bucketu obrazów artykułów (tylko z niego parser przepuszcza obrazy). */
export function articleImagePrefix(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/article-media/`;
}
