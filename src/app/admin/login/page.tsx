"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { strings } from "@/lib/strings";

type Phase = "idle" | "sending" | "sent" | "error";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPhase("sending");
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}/admin/auth/callback` },
    });
    // Same neutral message whether or not the address is the owner's; only a transport failure differs.
    setPhase(error && error.status !== 400 && error.status !== 422 ? "error" : "sent");
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-2xl font-bold">{strings.admin.loginTitle}</h1>
      {phase === "sent" ? (
        <p role="status" className="rounded-lg bg-emerald-50 p-4 text-emerald-900">
          {strings.admin.checkMail}
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {strings.admin.emailLabel}
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-base"
            />
          </label>
          <button
            type="submit"
            disabled={phase === "sending"}
            className="rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-60"
          >
            {phase === "sending" ? strings.admin.sending : strings.admin.sendLink}
          </button>
          {phase === "error" && (
            <p role="alert" className="text-sm text-red-700">
              {strings.admin.loginError}
            </p>
          )}
        </form>
      )}
    </main>
  );
}
