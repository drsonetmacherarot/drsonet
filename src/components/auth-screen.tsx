import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  MapPin,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  UserRound,
  LoaderCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
const logo = "/logo.jpg";
import { accountSchema, loginSchema } from "@/lib/account-schema";
import { getAccess, setupOwner } from "@/lib/accounts.functions";
export function ThemeButton() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const value = localStorage.getItem("aarat-theme") === "dark";
    setDark(value);
    document.documentElement.classList.toggle("dark", value);
  }, []);
  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-11 w-11"
      aria-label={dark ? "হালকা মোড" : "ডার্ক মোড"}
      title={dark ? "হালকা মোড" : "ডার্ক মোড"}
      onClick={() => {
        const next = !dark;
        setDark(next);
        document.documentElement.classList.toggle("dark", next);
        localStorage.setItem("aarat-theme", next ? "dark" : "light");
      }}
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </Button>
  );
}
export function AuthScreen({ setup = false }: { setup?: boolean }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const access = useServerFn(getAccess);
  const createOwner = useServerFn(setupOwner);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (setup) return;
    let alive = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (data.user) {
        try {
          const current = await access();
          cache.setQueryData(["access"], current);
          if (alive) await navigate({ to: "/dashboard", replace: true });
        } catch {
          await supabase.auth.signOut();
        }
      }
    });
    return () => {
      alive = false;
    };
  }, [setup, access, navigate, cache]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const parsed = setup
      ? accountSchema.safeParse({ name, phone, password, role: "admin" })
      : loginSchema.safeParse({ phone, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়");
      return;
    }
    setBusy(true);
    try {
      if (setup) await createOwner({ data: accountSchema.parse({ name, phone, password, role: "admin" }) });
      const result = await supabase.auth.signInWithPassword({
        email: `${parsed.data.phone}@aarat.app`,
        password: parsed.data.password,
      });
      if (result.error) throw new Error("মোবাইল নাম্বার অথবা পাসওয়ার্ড সঠিক নয়");
      try {
        const current = await access();
        await cache.cancelQueries();
        cache.clear();
        cache.setQueryData(["access"], current);
      } catch {
        await supabase.auth.signOut();
        throw new Error("আপনার অ্যাকাউন্ট সক্রিয় নয়। মালিকের সাথে যোগাযোগ করুন");
      }
      await navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "লগইন করা যায়নি। আবার চেষ্টা করুন");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="brand-header">
        <div className="brand-inner">
          <div className="brand-lockup">
            <img src={logo} alt="ডাঃ সনেট মাছের আড়ৎ" />
            <div className="min-w-0">
              <div className="brand-title truncate">ডাঃ সনেট মাছের আড়ৎ</div>
              <div className="brand-subtitle">আফতাবগঞ্জ বাজার · দিনাজপুর</div>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <span className="secure-pill">
              <ShieldCheck size={16} />
              নিরাপদ কর্মক্ষেত্র
            </span>
            <ThemeButton />
          </div>
        </div>
      </header>
      <main className="login-main">
        <section className="login-card">
          <img className="login-logo" src={logo} alt="ডাঃ সনেট মাছের আড়ৎ লোগো" />
          {setup && (
            <>
              <h2 className="card-heading">মালিকের অ্যাকাউন্ট</h2>
              <p className="card-subheading">প্রথমবারের জন্য আপনার তথ্য দিন</p>
            </>
          )}
          <form onSubmit={submit}>
            {setup && (
              <>
                <label className="field-label" htmlFor="owner-name">
                  মালিকের নাম
                </label>
                <div className="field-wrap">
                  <UserRound />
                  <input
                    id="owner-name"
                    className="field-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={100}
                    autoComplete="name"
                    placeholder="আপনার নাম"
                    required
                  />
                </div>
              </>
            )}
            <label className="field-label" htmlFor="phone">
              মোবাইল নাম্বার
            </label>
            <div className="field-wrap">
              <Phone />
              <input
                id="phone"
                className="field-input"
                type="tel"
                inputMode="tel"
                autoComplete="username"
                placeholder="০১XXXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
                required
              />
            </div>
            <label className="field-label" htmlFor="password">
              পাসওয়ার্ড
            </label>
            <div className="field-wrap">
              <LockKeyhole />
              <input
                id="password"
                className="field-input"
                type={show ? "text" : "password"}
                autoComplete={setup ? "new-password" : "current-password"}
                placeholder="আপনার পাসওয়ার্ড দিন"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={128}
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="eye-button"
                aria-label={show ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখুন"}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </Button>
            </div>
            {error && (
              <div role="alert" className="error-message">
                {error}
              </div>
            )}
            <Button type="submit" className="login-action" disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : null}
              {busy ? "অপেক্ষা করুন…" : setup ? "অ্যাকাউন্ট তৈরি করুন" : "লগইন"}
              {!busy && <ArrowRight />}
            </Button>
          </form>
        </section>
      </main>
      <footer className="site-footer">
        <div>© ২০২৬ ডাঃ সনেট মাছের আড়ৎ। সর্বস্বত্ব সংরক্ষিত।</div>
        <div className="footer-location">
          <MapPin />
          আফতাবগঞ্জ বাজার, নবাবগঞ্জ, দিনাজপুর
        </div>
      </footer>
    </>
  );
}
