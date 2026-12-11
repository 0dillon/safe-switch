"use client";

import { useEffect, useState } from "react";
import { explorerTx, publicClient } from "@/lib/chain";
import { STATE, type Vault } from "@/lib/types";
import { useWallet } from "@/lib/wallet";

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function Notice({ tone = "error", children }: { tone?: "error" | "ok" | "info"; children: React.ReactNode }) {
  const tones = {
    error: "border-rose-200 bg-rose-50 text-rose-800",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-900",
    info: "border-neutral-200 bg-white text-neutral-700",
  };
  return <div className={`border px-3 py-2 text-sm break-words ${tones[tone]}`}>{children}</div>;
}

export function TxLink({ hash }: { hash: string }) {
  const url = explorerTx(hash);
  return url ? (
    <a className="underline" href={url} target="_blank" rel="noreferrer">
      View on BaseScan ({short(hash)})
    </a>
  ) : (
    <span className="font-mono">Tx {short(hash)}</span>
  );
}

export function NeedsSetup() {
  const { addressesLoaded, addresses } = useWallet();
  if (!addressesLoaded || addresses) return null;
  return (
    <Notice tone="info">
      Contracts aren&apos;t deployed yet.{" "}
      <a className="font-semibold text-emerald-400 underline" href="/deploy">
        Deploy them from your wallet
      </a>{" "}
      (about a minute).
    </Notice>
  );
}

/** Seconds since epoch, corrected toward the chain's clock. */
export function useChainNow() {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    let offset = 0;
    const sync = () =>
      publicClient
        .getBlock()
        .then((b) => {
          const diff = Number(b.timestamp) - Date.now() / 1000;
          offset = Math.abs(diff) < 120 ? diff : 0;
        })
        .catch(() => {});
    sync();
    const a = setInterval(sync, 15000);
    const b = setInterval(() => setNow(Date.now() / 1000 + offset), 250);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, []);
  return now;
}

/** Mirrors getVaultState() so the clock ticks between blocks. The contract stays authoritative. */
export function liveState(v: Vault, now: number) {
  const graceAt = Number(v.lastCheckIn + v.checkInInterval);
  const unlockAt = graceAt + Number(v.gracePeriod);
  if (v.cancelled) return { state: STATE.CANCELLED, left: 0 };
  if (now < graceAt) return { state: STATE.ACTIVE, left: graceAt - now };
  if (now < unlockAt) return { state: STATE.GRACE, left: unlockAt - now };
  return { state: STATE.UNLOCKED, left: 0 };
}

function clock(seconds: number) {
  const s = Math.ceil(seconds);
  const days = Math.floor(s / 86400);
  const hms = [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return days > 0 ? `${days}d ${hms}` : hms;
}

export function StateBanner({ vault, now }: { vault: Vault; now: number }) {
  const { state, left } = liveState(vault, now);
  const view = [
    { pill: "ACTIVE", caption: "Next check-in due in", tone: "border-emerald-400 text-emerald-300" },
    {
      pill: "GRACE PERIOD: CHECK IN NOW",
      caption: "Envelopes unlock permanently in",
      tone: "border-amber-300 text-amber-300 animate-pulse",
    },
    { pill: "UNLOCKED: ENVELOPES RELEASED", caption: "Beneficiaries can now claim", tone: "border-rose-400 text-amber-200" },
    { pill: "CANCELLED", caption: "Funds and valuables returned to the owner", tone: "border-white/30 text-white/70" },
  ][state];
  return (
    <div className={`border-2 bg-navy p-6 text-center ${view.tone}`}>
      <div className="text-sm font-bold tracking-widest">{view.pill}</div>
      <div className="mt-3 text-xs text-white/70">{view.caption}</div>
      {state <= STATE.GRACE && <div className="mt-1 font-mono text-5xl font-bold tabular-nums">{clock(left)}</div>}
    </div>
  );
}
