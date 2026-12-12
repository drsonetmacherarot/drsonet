import { createFileRoute } from "@tanstack/react-router";
import { AuthScreen } from "@/components/auth-screen";
export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "অ্যাকাউন্টে প্রবেশ | ডাঃ সনেট মাছের আড়ৎ" },
      {
        name: "description",
        content: "মোবাইল ও পাসওয়ার্ড দিয়ে আপনার আড়তের অ্যাকাউন্টে প্রবেশ করুন।",
      },
      { property: "og:title", content: "অ্যাকাউন্টে প্রবেশ — মাছের আড়ৎ" },
      { property: "og:description", content: "অনুমোদিত ব্যবহারকারীদের জন্য নিরাপদ লগইন।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthScreen,
});
