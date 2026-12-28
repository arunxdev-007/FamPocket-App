import { Link } from "react-router-dom";
import { fampocket } from "@/api/famPocketClient";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import React, { useState } from "react";
import { LogIn } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import SocialAuthButtons from "@/components/SocialAuthButtons";
import { safeReturnTo } from "@/lib/authReturnTo";

export default function Login() {
  React.useEffect(() => {
    if (window.location.hash.includes('access_token='))
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);
  const googleOnly = import.meta.env.VITE_GOOGLE_ONLY === "true";
  const returnTo = safeReturnTo();

  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await fampocket.auth.loginViaEmailPassword(fields.get("email"),fields.get("password"));
      window.location.assign(returnTo);
    } catch (err) {
      setError(err.message || "Sign-in failed");
      setBusy(false);
    }
  }
  return (
    <AuthLayout
      icon={LogIn}
      title={googleOnly ? "Welcome to FamPocket" : "Welcome back"}
      subtitle={googleOnly ? "Use Google to sign in or create your family account." : "Sign in to your family account"}
      footer={googleOnly ? <span className="inline-flex flex-wrap justify-center gap-4"><a href="/about.html">About</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/delete.html">Account deletion</a></span> : <Link className="text-primary font-medium hover:underline" to={"/register?returnTo="+encodeURIComponent(returnTo)}>Create an account</Link>}
    >
      <SocialAuthButtons returnTo={returnTo} />
      {!googleOnly && <form className="space-y-4 mt-5" onSubmit={submit}>
        <label className="block text-sm font-medium">Email
          <Input className="mt-2 h-12" id="email" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="block text-sm font-medium">Password
          <Input className="mt-2 h-12" id="password" name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full h-12" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</Button>
        <Link className="block text-sm text-primary" to={"/forgot-password?returnTo="+encodeURIComponent(returnTo)}>Forgot password?</Link>
      </form>}
    </AuthLayout>
  );
}

