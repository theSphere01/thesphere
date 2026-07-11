"use client";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";

export default function StaffResetPasswordPage() {
  return (
    <Suspense fallback={<main className="min-h-screen theme-dark" style={{ background: "var(--color-dark)" }} />}>
      <StaffResetPasswordForm />
    </Suspense>
  );
}

function StaffResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const response = await fetch("/api/auth/staff/password-reset/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      setError(payload.error ?? "Could not update the password.");
      setLoading(false);
      return;
    }

    router.replace("/staff/login?password=updated");
    router.refresh();
  }

  return (
    <main className="min-h-screen theme-dark flex items-center justify-center px-4" style={{ background: "var(--color-dark)" }}>
      <div className="w-full max-w-sm rounded-2xl p-7" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)" }}>
        <div className="mb-6">
          <p className="text-xs uppercase tracking-[0.2em]" style={{ color: "var(--color-sphere-gold)" }}>The Sphere</p>
          <h1 className="mt-2 text-2xl font-black text-white">Choose a new password</h1>
          <p className="mt-2 text-sm" style={{ color: "var(--color-text-muted)" }}>
            Use the secure link from the recovery email.
          </p>
        </div>

        {token ? (
          <form onSubmit={updatePassword} className="space-y-5">
            <label className="block text-sm font-medium text-white">
              New password
              <input
                required
                minLength={8}
                maxLength={128}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 w-full rounded-lg px-3 py-2 text-slate-950"
              />
            </label>
            <label className="block text-sm font-medium text-white">
              Confirm new password
              <input
                required
                minLength={8}
                maxLength={128}
                type="password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className="mt-2 w-full rounded-lg px-3 py-2 text-slate-950"
              />
            </label>

            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg px-4 py-2.5 font-bold text-white disabled:opacity-60 inline-flex items-center justify-center gap-2"
              style={{ background: "var(--color-sphere-coral)" }}
            >
              <ShieldCheck size={17} aria-hidden="true" />
              {loading ? "Updating password…" : "Update password"}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-red-300">
              This recovery link is invalid or has expired. Request a new link from the staff sign-in page.
            </p>
            <Link
              href="/staff/login"
              className="w-full rounded-lg px-4 py-2.5 font-semibold text-white inline-flex items-center justify-center gap-2"
              style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)" }}
            >
              <ArrowLeft size={17} aria-hidden="true" />
              Back to staff sign in
            </Link>
          </div>
        )}

        <div className="mt-6 flex items-center justify-center gap-2 text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>
          <KeyRound size={14} aria-hidden="true" />
          Secure staff account recovery
        </div>
      </div>
    </main>
  );
}
