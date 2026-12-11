"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Notice, short } from "@/components/ui";
import { chain } from "@/lib/chain";
import { useWallet } from "@/lib/wallet";

const HILL =
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_011352_4b303e86-b02b-4b54-b032-b156a30b93df.png&w=1600&q=88";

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
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Left Half: Original SafeSwitch Cobalt/Navy Editorial Copy */}
      <section className="on-blue relative flex flex-col justify-between overflow-hidden px-8 py-10 text-white sm:px-14 lg:py-14">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,.14)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="pointer-events-none absolute -top-36 -right-28 size-96 rounded-full border border-white/25" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={HILL}
          alt=""
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-56 w-full object-cover object-bottom opacity-90 [mask-image:linear-gradient(transparent,black_40%)]"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-navy/85 to-transparent" />

        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-full bg-white text-hero">
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path d="M12 2c5 3 8 7 8 11h-5v9H9v-9H4C4 9 7 5 12 2Z" />
              </svg>
            </span>
            <span className="text-lg font-medium">SafeSwitch</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 px-3 py-1 text-[11px] tracking-wide uppercase">
            <span className="size-1.5 rounded-full bg-emerald-300" />
            {chain.name}
          </span>
        </div>

        <div className="relative z-10 my-16 max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/30 py-1 pr-4 pl-1 text-[11px] tracking-wide uppercase">
            <span className="grid size-6 place-items-center rounded-full bg-white text-hero">≋</span>
            LEGACY ENVELOPES
          </div>
          <h1 className="text-5xl leading-[0.98] sm:text-6xl">
            Keep what matters
            <br />
            sealed until
            <br />
            it&apos;s needed.
          </h1>
          <p className="max-w-md text-base leading-relaxed text-white/85">
            Lock emergency ETH, tokenized land deeds, and encrypted final messages for the people you love. One tap keeps
            everything sealed while you&apos;re here.
          </p>
          <ul className="space-y-2.5 border-t border-white/20 pt-5 text-sm text-white/85">
            <li className="flex items-center gap-2.5">
              <span className="grid size-5 place-items-center rounded-full bg-white/15 text-xs">✓</span>
              Onchain check-in timer &amp; grace period on Base Sepolia
            </li>
            <li className="flex items-center gap-2.5">
              <span className="grid size-5 place-items-center rounded-full bg-white/15 text-xs">✓</span>
              Zero signup required for family beneficiaries
            </li>
            <li className="flex items-center gap-2.5">
              <span className="grid size-5 place-items-center rounded-full bg-white/15 text-xs">✓</span>
              Browser-encrypted letters, voice notes, videos &amp; deeds
            </li>
          </ul>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-white/80">
          <Link href="/" className="underline underline-offset-4 hover:text-white">
            ← Back to home
          </Link>
          <span>Testnet prototype · Test funds only</span>
        </div>
      </section>

      {/* Right Half: Crisp White SafeSwitch Sign-In Panel */}
      <section className="flex flex-col justify-center bg-white px-8 py-12 text-ink sm:px-14 lg:px-20">
        <div className="mx-auto w-full max-w-md space-y-8">
          <div className="space-y-2">
            <div className="text-xs font-medium tracking-widest text-neutral-400 uppercase">Account Access</div>
            <h2 className="text-4xl leading-none sm:text-5xl">Sign in to your vault</h2>
            <p className="pt-1 text-sm text-neutral-600">
              Connect your wallet to open your personal dashboard, manage your vaults, and update beneficiaries.
            </p>
          </div>

          <form onSubmit={handleSignIn} className="space-y-5">
            <div>
              <label className="label" htmlFor="login-name">
                Your name <span className="normal-case text-neutral-400">(optional)</span>
              </label>
              <input
                id="login-name"
                type="text"
                className="input py-2.5"
                placeholder="e.g. Chidi Okafor"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            <div>
              <label className="label" htmlFor="login-email">
                Check-in alert email <span className="normal-case text-neutral-400">(optional, stored locally)</span>
              </label>
              <input
                id="login-email"
                type="email"
                className="input py-2.5"
                placeholder="you@example.com"
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
              />
            </div>

            {error && <Notice>{error}</Notice>}

            {account ? (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                  <span>Wallet connected</span>
                  <span className="font-mono font-medium">{short(account)}</span>
                </div>
                <button type="submit" className="btn-primary h-12 w-full text-base">
                  Enter dashboard →
                </button>
              </div>
            ) : (
              <button type="submit" disabled={connecting} className="btn-primary h-12 w-full text-base">
                {connecting ? "Connecting MetaMask…" : "Connect wallet & sign in"}
              </button>
            )}
          </form>

          <div className="border-t border-neutral-200 pt-5 text-xs text-neutral-500">
            Non-custodial sign-in via MetaMask. Your private keys never leave your browser.
          </div>
        </div>
      </section>
    </div>
  );
}
