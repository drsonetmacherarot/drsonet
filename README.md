# ডাঃ সনেট মাছের আড়ৎ — ধ্রুবতারা (drsonet)

এই প্রজেক্ট এখন আর Lovable-এর উপর নির্ভর করে না। এটি চলে:

- **ডাটাবেস + লগইন:** আপনার নিজের **Supabase** প্রজেক্ট (ফ্রি প্ল্যান)
- **ওয়েবসাইট হোস্টিং:** **Cloudflare Workers** (ফ্রি প্ল্যান, নিজের ডোমেইন ফ্রিতে যুক্ত করা যায়)

নিচের ধাপগুলো একবার ক্রমানুসারে করুন।

---

## ধাপ ১ — নতুন Supabase প্রজেক্ট তৈরি

1. https://supabase.com এ লগইন করে **New project** চাপুন।
   - Region: **Southeast Asia (Singapore)** বা **South Asia (Mumbai)** — বাংলাদেশের কাছে।
   - Database password যেকোনো শক্ত পাসওয়ার্ড দিন (কোথাও লিখে রাখুন)।
2. প্রজেক্ট তৈরি হলে বাম মেনু থেকে **SQL Editor → New query** খুলুন।
3. এই প্রজেক্টের **`supabase/setup.sql`** ফাইলের পুরো লেখা কপি করে পেস্ট করুন এবং **Run** চাপুন।
   "Success. No rows returned" দেখালে সব টেবিল, ফাংশন ও নিরাপত্তা নিয়ম তৈরি হয়ে গেছে।
4. **Authentication → Sign In / Providers** এ যান:
   - **Email** চালু (Enabled) আছে কি না দেখুন।
   - **Allow new users to sign up** বন্ধ (OFF) করে দিন। (নতুন ইউজার শুধু অ্যাপের ভেতর থেকে মালিক তৈরি করবেন।)
5. **Project Settings → API Keys** থেকে দুটো জিনিস কপি করুন:
   - **Publishable key** (`sb_publishable_...`) — পাবলিক
   - **Secret key** (`sb_secret_...`) — **গোপন! কাউকে দেবেন না, GitHub-এ রাখবেন না।**
     (পুরনো ধরনের key থাকলে `anon` = publishable আর `service_role` = secret হিসেবে ব্যবহার করা যাবে।)
6. **Project Settings → Data API** (বা General) থেকে **Project URL** কপি করুন — দেখতে এমন: `https://abcdefgh.supabase.co`

## ধাপ ২ — `.env` ফাইল আপডেট

প্রজেক্টের মূল ফোল্ডারে `.env` ফাইল খুলে নিজের মান বসান:

```
VITE_SUPABASE_URL="https://abcdefgh.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_..."
```

তারপর পরিবর্তনগুলো GitHub রিপোজিটরিতে push করুন।

## ধাপ ৩ — চালানের ব্যানার ছবি যোগ করা (জরুরি)

চালান প্রিন্টের উপরের ব্যানার ছবিটি Lovable-এর সার্ভারে ছিল, কোডে ছিল না।
Lovable সাবস্ক্রিপশন থাকা অবস্থায়ই ছবিটি নামিয়ে নিন:

https://drsonet.lovable.app/__l5e/assets-v1/87beea53-c0e4-49d9-97e6-f62436d9903f/chalan-banner.png

ছবিটি **`public/chalan-banner.png`** নামে প্রজেক্টে রেখে GitHub-এ push করুন।

## ধাপ ৪ — Cloudflare-এ ওয়েবসাইট চালু করা

1. https://dash.cloudflare.com এ ফ্রি অ্যাকাউন্ট খুলুন।
2. **Workers & Pages → Create → Import a repository** → GitHub কানেক্ট করে এই রিপোজিটরি বেছে নিন।
3. সেটিংস:
   - **Project / Worker name:** `drsonet` (ঠিক এই নামটাই দিন)
   - **Build command:** `bun run build`
   - **Deploy command:** `npx wrangler deploy`
4. **Deploy** চাপুন। প্রথম deploy শেষ হলে Worker-এর
   **Settings → Variables and Secrets → Add** এ যান:
   - Type: **Secret**
   - Name: `SUPABASE_SERVICE_ROLE_KEY`
   - Value: ধাপ ১-এর **Secret key**
   সেভ করে আবার একবার deploy করুন (Deployments থেকে, বা GitHub-এ নতুন push করে)।
5. এখন `https://drsonet.<আপনার-নাম>.workers.dev` ঠিকানায় সাইট চালু হবে।

এরপর থেকে GitHub-এ যেকোনো push করলে Cloudflare নিজে থেকেই নতুন ভার্সন deploy করবে।

## ধাপ ৫ — নিজের ডোমেইন যুক্ত করা (ফ্রি)

1. Cloudflare ড্যাশবোর্ডে **Add a domain** → আপনার ডোমেইন লিখুন → **Free** প্ল্যান।
2. Cloudflare দুটো **nameserver** দেবে। যেখান থেকে ডোমেইন কিনেছেন (Namecheap, GoDaddy, BD domain ইত্যাদি)
   সেখানে গিয়ে ডোমেইনের nameserver ওই দুটো দিয়ে বদলে দিন। চালু হতে কয়েক মিনিট থেকে কয়েক ঘণ্টা লাগতে পারে।
3. **Workers & Pages → drsonet → Settings → Domains & Routes → Add → Custom domain** →
   `www.আপনার-ডোমেইন.com` বা `আপনার-ডোমেইন.com` লিখে যুক্ত করুন। SSL (https) স্বয়ংক্রিয়ভাবে চালু হবে।

## ধাপ ৬ — প্রথম মালিক অ্যাকাউন্ট

নতুন ডাটাবেস খালি, তাই সাইটে গিয়ে **`/setup`** পাতায় (যেমন `https://আপনার-ডোমেইন.com/setup`)
মালিকের নাম, মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে প্রথম অ্যাকাউন্ট তৈরি করুন। এটি শুধু একবারই করা যায়।
এরপর **ইউজার** পাতা থেকে স্টাফদের অ্যাকাউন্ট তৈরি করুন।

---

## জরুরি নোট

- **পুরনো ডেটা:** Lovable Cloud-এর পুরনো ডাটাবেসের চালান/ক্রেতা ইত্যাদি নতুন Supabase-এ নিজে থেকে আসবে না।
  দরকার হলে Lovable Cloud → Database থেকে প্রতিটি টেবিল CSV হিসেবে export করে Supabase-এর
  Table Editor → Import data from CSV দিয়ে import করা যায় (ইউজার অ্যাকাউন্টগুলো নতুন করে তৈরি করতে হবে)।
- **Supabase ফ্রি প্ল্যান:** টানা ৭ দিন কোনো ব্যবহার না হলে প্রজেক্ট pause হয়ে যায়; ড্যাশবোর্ড থেকে Restore চাপলে আবার চালু হয়।
  প্রতিদিন ব্যবহার হলে এই সমস্যা হবে না। নিয়মিত Database → Backups বা CSV export করে রাখা ভালো।
- **Secret key** কখনো `.env`, কোড বা GitHub-এ রাখবেন না — শুধু Cloudflare-এর Secret-এ।

## নিজের কম্পিউটারে চালানো (ঐচ্ছিক)

[Bun](https://bun.sh) ইনস্টল করে:

```sh
bun install
bun run dev
```

সার্ভার ফাংশনের জন্য টার্মিনালে `SUPABASE_SERVICE_ROLE_KEY` এনভায়রনমেন্ট ভেরিয়েবল সেট করে নিতে হবে।

## অন্য হোস্টিং (ঐচ্ছিক)

Cloudflare ছাড়া অন্য কোথাও চালাতে চাইলে বিল্ডের সময় `NITRO_PRESET` সেট করুন
(যেমন `vercel`, `netlify`, `node-server`) এবং সেখানে `SUPABASE_SERVICE_ROLE_KEY` এনভায়রনমেন্ট ভেরিয়েবল দিন।
