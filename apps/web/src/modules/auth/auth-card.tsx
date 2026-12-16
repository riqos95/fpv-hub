import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { LogoMark } from "@/components/layout/logo";

/** Wspólna rama stron logowania/rejestracji. */
export function AuthCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="animate-fade-up mx-auto grid w-full max-w-md gap-6 py-4 md:py-10">
      <div className="space-y-2 text-center">
        <LogoMark className="mx-auto size-10" />
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <Card className="p-6">{children}</Card>
    </div>
  );
}
