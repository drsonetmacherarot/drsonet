import { createFileRoute } from "@tanstack/react-router";
import { AuthScreen } from "@/components/auth-screen";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "লগইন | ডাঃ সনেট মাছের আড়ৎ" },
      {
        name: "description",
        content: "ডাঃ সনেট মাছের আড়তের নিরাপদ হিসাব ব্যবস্থাপনায় লগইন করুন।",
      },
      { property: "og:title", content: "ডাঃ সনেট মাছের আড়ৎ — লগইন" },
      { property: "og:description", content: "আড়তের মালিক ও কর্মচারীদের নিরাপদ কর্মক্ষেত্র।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthScreen,
});
