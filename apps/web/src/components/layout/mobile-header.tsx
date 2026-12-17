import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { NotificationBell } from "@/modules/community/notification-bell";
import { UserMenu } from "./user-menu";

export function MobileHeader() {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-border bg-background/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden">
      <Logo />
      <div className="flex items-center gap-1">
        <LocaleSwitcher />
        <NotificationBell className="size-9 justify-center" />
        <UserMenu variant="compact" />
      </div>
    </header>
  );
}
