import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Home,
  ReceiptText,
  BookOpen,
  UsersRound,
  Wallet,
  Settings,
  LogOut,
  ChevronRight,
  History,
  ShieldCheck,
  LoaderCircle,
  Menu,
  Truck,
  ContactRound,
  HandCoins,
  NotebookText,
} from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ThemeButton } from "./auth-screen";
import { getAccess } from "@/lib/accounts.functions";
import { supabase } from "@/integrations/supabase/client";
import type { AppModule } from "@/lib/module-access";
import { installAutoStack } from "@/lib/auto-stack";
// Logo served from the public folder.
const logo = "/logo.jpg";
export function useAccess() {
  const fn = useServerFn(getAccess);
  return useQuery({ queryKey: ["access"], queryFn: () => fn(), retry: false, staleTime: 30000 });
}
export function Workspace({
  children,
  title,
  caption,
  module,
}: {
  children: ReactNode;
  title: string;
  caption?: string;
  /** When set, the page body shows only to users who may view this module. */
  module?: AppModule;
}) {
  const { data, error, isLoading } = useAccess();
  // Wide tables turn into one card per row instead of scrolling sideways.
  useEffect(() => installAutoStack(), []);
  const allowed = (module: string) =>
    !!data?.isAdmin || !!data?.permissions.some((p) => p.module === module && p.can_view);
  const navigate = useNavigate();
  const cache = useQueryClient();
  async function signOut() {
    await cache.cancelQueries();
    cache.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }
  if (isLoading)
    return (
      <div className="grid min-h-screen place-items-center">
        <LoaderCircle className="animate-spin text-primary" aria-label="লোড হচ্ছে" />
      </div>
    );
  if (error || !data)
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="text-center">
          <p className="mb-4">আপনার অ্যাকাউন্ট সক্রিয় নয় অথবা সংযোগ করা যায়নি।</p>
          <Button onClick={signOut}>লগআউট</Button>
        </div>
      </div>
    );
  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="brand-lockup">
          <img src={logo} alt="মাছের আড়ৎ" />
          <div className="min-w-0">
            <div className="brand-title">মাছের আড়ৎ</div>
            <div className="brand-subtitle">ডাঃ সনেট</div>
          </div>
        </div>
        <nav className="side-nav">
          <Link to="/dashboard" activeProps={{ className: "active" }}>
            <Home size={20} />
            ড্যাশবোর্ড
          </Link>
          {allowed("chalans") && (
            <Link to="/chalans" activeProps={{ className: "active" }}>
              <ReceiptText size={20} />
              চালান
            </Link>
          )}
          {allowed("dues") && (
            <Link to="/dag" activeProps={{ className: "active" }}>
              <Wallet size={20} />
              দাগ
            </Link>
          )}
          {allowed("buyers") && (
            <Link to="/dues" activeProps={{ className: "active" }}>
              <BookOpen size={20} />
              খতিয়ান (দাগ)
            </Link>
          )}
          {allowed("supplier-invoices") && (
            <Link to="/suppliers" activeProps={{ className: "active" }}>
              <Truck size={20} />
              সাপ্লাইয়ার
            </Link>
          )}
          {allowed("suppliers") && (
            <Link to="/supplier-ledger" activeProps={{ className: "active" }}>
              <ContactRound size={20} />
              সাপ্লাইয়ার খতিয়ান
            </Link>
          )}
          {allowed("expenses") && (
            <Link to="/expenses" activeProps={{ className: "active" }}>
              <Wallet size={20} />
              আয় ব্যয়
            </Link>
          )}
          {allowed("advances") && (
            <>
              <Link to="/advance" activeProps={{ className: "active" }}>
                <HandCoins size={20} />
                ম্যানাজার
              </Link>
              <Link to="/advance-ledger" activeProps={{ className: "active" }}>
                <NotebookText size={20} />
                অগ্রিম খাতা
              </Link>
            </>
          )}
          {data.isAdmin && (
            <>
              <div className="px-3 pt-4 text-xs text-muted-foreground">ব্যবস্থাপনা</div>
              <Link to="/users" activeProps={{ className: "active" }}>
                <UsersRound size={20} />
                ব্যবহারকারী
              </Link>
              <Link to="/activity" activeProps={{ className: "active" }}>
                <History size={20} />
                কার্যক্রম
              </Link>
              <Link to="/settings" activeProps={{ className: "active" }}>
                <Settings size={20} />
                সেটিংস
              </Link>
            </>
          )}
        </nav>
        <div className="mt-12 border-t border-border pt-5">
          <div className="flex items-center gap-2 text-sm text-primary">
            <ShieldCheck size={16} />
            নিরাপদ কর্মক্ষেত্র
          </div>
          <div className="mt-2 text-xs text-muted-foreground">আফতাবগঞ্জ বাজার, দিনাজপুর</div>
        </div>
      </aside>
      <main className="dashboard-content">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h1 className="page-title">{title}</h1>
            {caption && <div className="page-caption">{caption}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeButton />
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11"
              title="লগআউট"
              aria-label="লগআউট"
              onClick={signOut}
            >
              <LogOut />
            </Button>
          </div>
        </header>
        {!module || allowed(module) ? (
          children
        ) : (
          <div className="empty-section mt-6">এই পাতা দেখার অনুমতি নেই</div>
        )}
      </main>
      <nav className="bottom-nav">
        <Link to="/dashboard" activeProps={{ className: "active" }}>
          <Home size={21} />
          হোম
        </Link>
        <Button
          disabled={!allowed("chalans")}
          variant="ghost"
          className="h-auto flex-col gap-1 px-0 text-muted-foreground"
          onClick={() => void navigate({ to: "/chalans" })}
        >
          <ReceiptText size={21} />
          <span className="text-xs">চালান</span>
        </Button>
        {allowed("dues") ? (
          <Link to="/dag" activeProps={{ className: "active" }}>
            <BookOpen size={21} />
            <span className="text-xs">দাগ</span>
          </Link>
        ) : (
          <Button
            disabled
            variant="ghost"
            className="h-auto flex-col gap-1 px-0 text-muted-foreground"
          >
            <BookOpen size={21} />
            <span className="text-xs">দাগ</span>
          </Button>
        )}
        {allowed("expenses") ? (
          <Link to="/expenses" activeProps={{ className: "active" }}>
            <Wallet size={21} />
            <span className="text-xs">আয় ব্যয়</span>
          </Link>
        ) : (
          <Button
            disabled
            variant="ghost"
            className="h-auto flex-col gap-1 px-0 text-muted-foreground"
          >
            <Wallet size={21} />
            <span className="text-xs">আয় ব্যয়</span>
          </Button>
        )}
        {data.isAdmin ? (
          <Link to="/settings" activeProps={{ className: "active" }}>
            <Menu size={21} />
            আরও
          </Link>
        ) : (
          <Button
            variant="ghost"
            className="h-auto flex-col gap-1 px-0 text-muted-foreground"
            onClick={signOut}
          >
            <LogOut size={21} />
            <span className="text-xs">লগআউট</span>
          </Button>
        )}
      </nav>
    </div>
  );
}
