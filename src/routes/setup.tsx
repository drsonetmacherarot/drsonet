import { createFileRoute, notFound } from "@tanstack/react-router";
import { AuthScreen } from "@/components/auth-screen";
import { setupAvailable } from "@/lib/accounts.functions";
export const Route = createFileRoute("/setup")({
  loader: async () => {
    if (!(await setupAvailable())) throw notFound();
  },
  head: () => ({
    meta: [
      { title: "প্রথম সেটআপ | ডাঃ সনেট মাছের আড়ৎ" },
      { name: "description", content: "মাছের আড়তের প্রথম মালিকের অ্যাকাউন্ট তৈরি করুন।" },
      { name: "robots", content: "noindex,nofollow" },
      { property: "og:title", content: "প্রথম সেটআপ — মাছের আড়ৎ" },
      { property: "og:description", content: "মালিকের নিরাপদ অ্যাকাউন্ট সেটআপ।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AuthScreen setup />,
});
