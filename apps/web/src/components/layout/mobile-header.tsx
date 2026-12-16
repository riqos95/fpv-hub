import { LocaleSwitcher } from "./locale-switcher";
import { Logo } from "./logo";

export function MobileHeader() {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden">
      <Logo />
      <LocaleSwitcher />
    </header>
  );
}
