# মাছের আড়ৎ — Android অ্যাপ

এটা একটা WebView অ্যাপ: অ্যাপ খুললে ওয়েবসাইটটাই দেখায়, আর লগইন ফোনে থেকে যায়।
সাধারণ WebView-এ যা হয় না, এই অ্যাপে তা হয়:

- **চালান ডাউনলোড:** PDF ফোনের **Download** ফোল্ডারে সেভ হয় (`chalan-তারিখ-নম্বর.pdf`)।
- **চালান প্রিন্ট:** Android-এর প্রিন্ট ডায়ালগ খোলে, কাগজের মাপ চালানের মাপেই থাকে।
- **খতিয়ানের প্রিন্ট বাটন:** পাইকার ও সাপ্লাইয়ার খতিয়ান পেজ প্রিন্ট হয়।
- পেছনের বাটনে আগের পেজে যায়; ইন্টারনেট না থাকলে "আবার চেষ্টা করুন" দেখায়।

ওয়েবসাইট `window.DrsonetAndroid` দেখে বুঝে নেয় যে সে অ্যাপের ভেতরে আছে
(`src/lib/android-bridge.ts`)। ব্রাউজারে আগের মতোই চলে।

## APK বানানো

1. `android/gradle.properties`-এ `appUrl=` লাইনে ওয়েবসাইটের ঠিকানা দিন
   (যেমন `https://drsonet.xxxx.workers.dev/`), তারপর GitHub-এ push করুন।
2. GitHub-এ রিপোজিটরির **Actions → Android APK** খুলুন। সবুজ টিক হলে নিচের
   **Artifacts** থেকে `drsonet-apk` নামিয়ে zip খুলুন, ভেতরে `.apk` ফাইল।
3. ফাইলটা ফোনে পাঠিয়ে খুলুন ("অজানা উৎস থেকে ইনস্টল" অনুমতি চাইলে দিন)।

`android/` বদলালে push করলেই নতুন APK তৈরি হয়; Actions পেজের **Run workflow**
দিয়েও চালানো যায়। Android Studio-তে `android` ফোল্ডারটা খুলেও বানানো যায়।

## আপডেট করার জন্য স্থায়ী চাবি (ঐচ্ছিক, তবে দরকারি)

চাবি ছাড়া প্রতিবার আলাদা চাবিতে APK সই হয়, তাই নতুন APK পুরোনোটার উপর ইনস্টল
হয় না — আগেরটা আনইনস্টল করতে হয় (আবার লগইন করতে হবে)। একবার চাবি বানিয়ে
রাখলে পরের সব APK সরাসরি আপডেট হবে:

1. Android Studio-তে **Build → Generate Signed App Bundle or APK → APK →
   Create new...** দিয়ে একটা `.jks` চাবি বানান। ফাইল ও পাসওয়ার্ড হারাবেন না।
2. ফাইলটা base64 করুন — Windows: `certutil -encode release.jks release.txt`
   (txt-এর প্রথম ও শেষ `-----` লাইন বাদ দিন), Mac/Linux: `base64 -w0 release.jks`।
3. GitHub-এ **Settings → Secrets and variables → Actions → New repository secret**
   দিয়ে চারটি secret যোগ করুন: `ANDROID_KEYSTORE_BASE64` (base64 লেখা),
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`।

চাবি কখনো রিপোজিটরিতে রাখবেন না; শুধু GitHub Secret-এ রাখুন।
