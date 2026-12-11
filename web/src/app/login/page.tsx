"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Notice, short } from "@/components/ui";
import { chain } from "@/lib/chain";
import { useWallet } from "@/lib/wallet";

export default function LoginPage() {
  const router = useRouter();
  const { account, connect, error } = useWallet();
  const [displayName, setDisplayName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    setDisplayName(localStorage.getItem("safeswitch_name") ?? "");
    setOwnerEmail(localStorage.getItem("safeswitch_email") ?? "");
  }, []);

  function saveProfile() {
    if (displayName.trim()) localStorage.setItem("safeswitch_name", displayName.trim());
    if (ownerEmail.trim()) localStorage.setItem("safeswitch_email", ownerEmail.trim());
  }

  async function handleSignIn(e?: React.FormEvent) {
    e?.preventDefault();
    saveProfile();
    if (account) {
      router.push("/app");
      return;
    }
    setConnecting(true);
    try {
      await connect();
      router.push("/app");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 py-12 text-white">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 text-white hover:opacity-90">
            <span className="grid size-9 place-items-center rounded-full bg-hero text-white">
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path d="M12 2c5 3 8 7 8 11h-5v9H9v-9H4C4 9 7 5 12 2Z" />
              </svg>
            </span>
            <span className="text-lg font-semibold tracking-tight">SafeSwitch</span>
          </Link>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            ● {chain.name}
          </span>
        </div>

        <form onSubmit={handleSignIn} className="space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-7 shadow-2xl">
          <div>
            <h1 className="font-sans text-2xl font-bold tracking-tight text-white">Sign in to SafeSwitch</h1>
            <p className="mt-1 text-sm text-slate-400">
              Connect your wallet to access your personal dashboard, manage vaults, and seal legacy envelopes.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="login-name">
                Your Name <span className="text-slate-500">(optional, shown on your dashboard)</span>
              </label>
              <input
                id="login-name"
                type="text"
                placeholder="e.g. Chidi Okafor"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-hero focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300" htmlFor="login-email">
                Check-In Alert Email <span className="text-slate-500">(optional, saved locally)</span>
              </label>
              <input
                id="login-email"
                type="email"
                placeholder="you@example.com"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-hero focus:outline-none"
              />
            </div>
          </div>

          {error && <Notice>{error}</Notice>}

          {account ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200">
                Wallet connected: <span className="font-mono font-semibold">{short(account)}</span>
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-hero px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-600"
              >
                Enter Dashboard →
              </button>
            </div>
          ) : (
            <button
              type="submit"
              disabled={connecting}
              className="w-full rounded-lg bg-hero px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50"
            >
              {connecting ? "Connecting MetaMask…" : "Connect Wallet & Sign In"}
            </button>
          )}

          <div className="border-t border-slate-800 pt-4 text-center text-xs text-slate-500">
            Non-custodial · Your keys stay in MetaMask · Testnet only
          </div>
        </form>

        <div className="text-center">
          <Link href="/" className="text-xs text-slate-400 hover:text-white">
            ← Back to SafeSwitch home
          </Link>
        </div>
      </div>
    </div>
  );
}
