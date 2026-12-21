import { cn } from "@/lib/utils";

/** Zarys listy pokazywany od razu po dotknięciu odnośnika, zanim przyjdą dane. */
export function ListSkeleton({ single = false }: { single?: boolean }) {
  const block = "animate-pulse rounded-lg bg-surface-2";
  return (
    <div className="space-y-6" data-testid="list-skeleton" aria-hidden>
      <div className="space-y-2">
        <div className={cn(block, "h-8 w-48")} />
        <div className={cn(block, "h-4 w-72 max-w-full")} />
      </div>
      <div className={cn(block, "h-10")} />
      <div className={cn("grid gap-4", single ? "mx-auto max-w-2xl" : "sm:grid-cols-2 xl:grid-cols-3")}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn(block, "h-64")} />
        ))}
      </div>
    </div>
  );
}
