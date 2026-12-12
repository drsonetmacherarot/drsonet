import { createFileRoute, Link } from "@tanstack/react-router";
import { Workspace, useAccess } from "@/components/workspace";
import { ThemeButton } from "@/components/auth-screen";
import { Button } from "@/components/ui/button";
import { UsersRound, History, ChevronRight } from "lucide-react";
export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "সেটিংস | ডাঃ সনেট মাছের আড়ৎ" },
      { name: "description", content: "আড়তের অ্যাকাউন্ট ও প্রদর্শন সেটিংস।" },
      { property: "og:title", content: "আড়তের সেটিংস" },
      { property: "og:description", content: "ব্যক্তিগত কর্মক্ষেত্রের সেটিংস।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Settings,
});
function Settings() {
  const { data } = useAccess();
  return (
    <Workspace title="সেটিংস" caption="আপনার কর্মক্ষেত্র">
      {data?.isAdmin ? (
        <section className="mt-8 max-w-xl">
          <div className="flex items-center justify-between border-b border-border py-5">
            <div>
              <h2 className="font-medium">প্রদর্শনের থিম</h2>
              <p className="mt-1 text-sm text-muted-foreground">হালকা / ডার্ক</p>
            </div>
            <ThemeButton />
          </div>
          <Button
            asChild
            variant="ghost"
            className="h-16 w-full justify-between border-b border-border"
          >
            <Link to="/users">
              <span className="flex items-center gap-3">
                <UsersRound />
                ব্যবহারকারী ব্যবস্থাপনা
              </span>
              <ChevronRight />
            </Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            className="h-16 w-full justify-between border-b border-border"
          >
            <Link to="/activity">
              <span className="flex items-center gap-3">
                <History />
                কার্যক্রমের ইতিহাস
              </span>
              <ChevronRight />
            </Link>
          </Button>
        </section>
      ) : (
        <div className="empty-section">প্রবেশের অনুমতি নেই</div>
      )}
    </Workspace>
  );
}
