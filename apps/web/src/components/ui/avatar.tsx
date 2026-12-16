import { User } from "lucide-react";
import { cn } from "@/lib/utils";

/** Awatar: obraz z Supabase Storage albo inicjał. Zwykły <img>: plik jest już zmniejszony do 512 px. */
export function Avatar({ src, name, className }: { src: string | null; name: string; className?: string }) {
  const initial = name.trim().charAt(0).toUpperCase();
  return (
    <span
      className={cn(
        "relative inline-grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-surface-2 text-sm font-semibold text-accent",
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" loading="lazy" decoding="async" />
      ) : initial ? (
        <span aria-hidden>{initial}</span>
      ) : (
        <User className="size-1/2" aria-hidden />
      )}
    </span>
  );
}
