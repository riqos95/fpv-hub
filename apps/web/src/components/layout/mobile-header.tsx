import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";
import { NotificationBell } from "@/modules/community/notification-bell";
import { MessageLink } from "@/modules/messages/message-link";
import { UserMenu } from "./user-menu";

export function MobileHeader() {
  return (
    // W aplikacji zainstalowanej na iPhonie strona sięga pod pasek statusu (viewport-fit=cover):
    // odstęp env(safe-area-inset-top) dokłada się NAD rzędem przycisków, który zawsze ma 56 px.
    <header
      className="print:hidden sticky top-0 z-20 border-b border-border bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden"
      data-testid="mobile-header"
    >
      <div className="flex h-14 items-center justify-between gap-2 px-4" data-testid="mobile-header-row">
        <Logo />
        <div className="flex items-center gap-1">
          <LocaleSwitcher />
          <MessageLink className="size-9 justify-center" />
          <NotificationBell className="size-9 justify-center" />
          <UserMenu variant="compact" />
        </div>
      </div>
    </header>
  );
}
