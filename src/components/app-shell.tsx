import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Contact,
  FileText,
  Inbox,
  LayoutDashboard,
  ListTree,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Sun,
  Megaphone,
  List,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { cn } from "@/lib/utils";
import { MailPulseMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CommandPalette } from "@/components/command-palette";
import { GmailStatusChip } from "@/components/gmail-status";
import { useTheme } from "@/components/use-theme";
import { useLocale, type StringKey } from "@/lib/i18n";

const NAV: { to: string; labelKey: StringKey; icon: typeof Inbox; hint: string }[] = [
  { to: "/", labelKey: "nav.overview", icon: LayoutDashboard, hint: "g then o" },
  { to: "/inbox", labelKey: "nav.inbox", icon: Inbox, hint: "g then i" },
  { to: "/sent", labelKey: "nav.sent", icon: Send, hint: "g then s" },
  { to: "/threads", labelKey: "nav.threads", icon: ListTree, hint: "g then t" },
  { to: "/contacts", labelKey: "nav.contacts", icon: Contact, hint: "g then c" },
  { to: "/lists", labelKey: "nav.lists", icon: List, hint: "g then l" },
  { to: "/templates", labelKey: "nav.templates", icon: FileText, hint: "g then m" },
  { to: "/campaigns", labelKey: "nav.campaigns", icon: Megaphone, hint: "g then a" },
  { to: "/insights", labelKey: "nav.insights", icon: Sparkles, hint: "g then n" },
  { to: "/sync", labelKey: "nav.sync", icon: RefreshCw, hint: "g then y" },
  { to: "/settings", labelKey: "nav.settings", icon: Settings, hint: "g then ," },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { t } = useLocale();
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((item) => {
        const active =
          item.to === "/"
            ? pathname === "/"
            : pathname === item.to || pathname.startsWith(`${item.to}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={cn(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
              active
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="flex-1">{t(item.labelKey)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [chord, setChord] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toggle, theme } = useTheme();
  const { t } = useLocale();
  const { isPending } = useCurrentUserState();

  const chords = useMemo(
    () =>
      ({
        i: "/inbox",
        s: "/sent",
        t: "/threads",
        c: "/contacts",
        l: "/lists",
        m: "/templates",
        a: "/campaigns",
        n: "/insights",
        y: "/sync",
        o: "/",
        ",": "/settings",
      }) as Record<string, string>,
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
        return;
      }
      if (e.key === "Escape") {
        setPalette(false);
        setOpen(false);
        setChord(null);
        return;
      }
      if (typing) return;
      if (e.key === "s" && !e.metaKey && !e.ctrlKey && !chord) {
        e.preventDefault();
        setPalette(true);
        return;
      }
      if (e.key === "c" && !chord) {
        e.preventDefault();
        void navigate({ to: "/campaigns/new" });
        return;
      }
      if (e.key === "g" && !chord) {
        setChord("g");
        window.setTimeout(() => setChord(null), 800);
        return;
      }
      if (chord === "g") {
        const dest = chords[e.key];
        if (dest) {
          e.preventDefault();
          void navigate({ to: dest });
        }
        setChord(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chord, chords, navigate]);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-dvh bg-background text-foreground">
        <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-border bg-card/60 px-3 py-4 md:flex">
          <Link to="/" className="mb-6 flex items-center gap-2.5 px-2">
            <MailPulseMark className="size-8" />
            <div>
              <div className="text-sm font-semibold tracking-tight">MailPulse</div>
              <div className="text-[11px] text-muted-foreground">{t("app.tagline")}</div>
            </div>
          </Link>
          <NavLinks />
          <div className="mt-auto px-2 pt-4 text-[11px] text-muted-foreground">
            {t("app.footer")}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur md:px-6">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </Button>
            <button
              type="button"
              onClick={() => setPalette(true)}
              aria-label={t("search.placeholder")}
              className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-card px-3 text-left text-sm text-muted-foreground hover:bg-secondary/60 md:max-w-md"
            >
              <Search className="size-4 shrink-0" />
              <span className="truncate">{t("search.placeholder")}</span>
              <kbd className="ml-auto hidden rounded border border-border px-1.5 py-0.5 font-mono text-[10px] md:inline">
                ⌘K
              </kbd>
            </button>
            <GmailStatusChip />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
                  {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>Toggle theme</TooltipContent>
            </Tooltip>
            <div className="hidden sm:block">
              {isPending ? (
                <div className="h-8 w-24 animate-pulse rounded-full bg-secondary" />
              ) : (
                <UserButton />
              )}
            </div>
          </header>
          <main className="min-w-0 flex-1 px-3 py-5 md:px-6 md:py-6">{children}</main>
        </div>

        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent>
            <Link to="/" className="mb-6 flex items-center gap-2" onClick={() => setOpen(false)}>
              <MailPulseMark className="size-8" />
              <span className="font-semibold">MailPulse</span>
            </Link>
            <NavLinks onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
        <CommandPalette open={palette} onOpenChange={setPalette} />
      </div>
    </TooltipProvider>
  );
}
