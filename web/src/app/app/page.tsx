"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatEther } from "viem";
import { AppShell, type AppTab } from "@/components/AppShell";
import { CommandCenter } from "@/components/CommandCenter";
import { CreateVault } from "@/components/CreateVault";
import { liveState, NeedsSetup, Notice, short, useChainNow } from "@/components/ui";
import { chain, explorerAddress, publicClient } from "@/lib/chain";
import { demoDeedAbi, safeSwitchAbi } from "@/lib/contracts";
import { readOwnedDeeds, readVault } from "@/lib/data";
import { STATE, type Deed, type Email, type Envelope, type Vault } from "@/lib/types";
import { errorText, sendTx, useWallet } from "@/lib/wallet";

type VaultSummary = {
  id: bigint;
  vault: Vault;
  envelopes: Envelope[];
  contacts: { ownerEmail: string | null; envelopes: Record<string, string> };
};

const STATE_META = [
  { label: "Active", pill: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  { label: "Grace period", pill: "bg-amber-100 text-amber-800 animate-pulse", dot: "bg-amber-400" },
  { label: "Unlocked", pill: "bg-rose-100 text-rose-800", dot: "bg-rose-500" },
  { label: "Cancelled", pill: "bg-neutral-200 text-neutral-600", dot: "bg-neutral-400" },
];

const QUICK_DEEDS = [
  { title: "Plot 42 Lekki Phase 1 Land Deed", category: "Land", ref: "LK1-042" },
  { title: "B.Sc Computer Science Certificate", category: "Certificate", ref: "UNILAG-CSC-2019" },
  { title: "Vehicle Title: Toyota Camry", category: "Vehicle", ref: "LAG-482-KJA" },
];

const EMAIL_KIND = { warning: "text-amber-700", final: "text-rose-700", release: "text-emerald-700" };
const EMAIL_DELIVERY = { sent: "delivered by Resend", "outbox-only": "outbox only", failed: "delivery failed" };

function formatDuration(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  const days = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const hms = [h, m, rem].map((n) => String(n).padStart(2, "0")).join(":");
  if (days >= 2) return { primary: `${days} days`, secondary: `${hms} remaining` };
  if (days === 1) return { primary: `1 day`, secondary: `${hms} remaining` };
  return { primary: hms, secondary: s >= 3600 ? "hours remaining" : "minutes / seconds remaining" };
}

function humanInterval(sec: bigint) {
  const n = Number(sec);
  if (n % 86400 === 0) {
    const d = n / 86400;
    return `${d} ${d === 1 ? "day" : "days"}`;
  }
  if (n % 60 === 0) {
    const m = n / 60;
    return `${m} ${m === 1 ? "minute" : "minutes"}`;
  }
  return `${n} seconds`;
}

export default function WebAppPage() {
  const router = useRouter();
  const { account, addresses } = useWallet();
  const [tab, setTab] = useState<AppTab>("overview");
  const [selectedVault, setSelectedVault] = useState<bigint | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [savedEmail, setSavedEmail] = useState("");
  const [balance, setBalance] = useState<bigint | null>(null);
  const [vaults, setVaults] = useState<VaultSummary[]>([]);
  const [deeds, setDeeds] = useState<Deed[]>([]);
  const [emails, setEmails] = useState<Email[]>([]);
  const [seenEmails, setSeenEmails] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState(false);
  const [ciValue, setCiValue] = useState("30");
  const [ciUnit, setCiUnit] = useState<"1" | "60" | "3600" | "86400">("86400");
  const [grValue, setGrValue] = useState("7");
  const [grUnit, setGrUnit] = useState<"1" | "60" | "3600" | "86400">("86400");
  const now = useChainNow();

  useEffect(() => {
    setDisplayName(localStorage.getItem("safeswitch_name") ?? "");
    setSavedEmail(localStorage.getItem("safeswitch_email") ?? "");
    setSeenEmails(Number(localStorage.getItem("outboxSeen") ?? 0));
  }, []);

  useEffect(() => {
    const loadEmails = () =>
      fetch("/api/notify", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setEmails(d.emails ?? []))
        .catch(() => {});
    loadEmails();
    const t = setInterval(loadEmails, 3000);
    return () => clearInterval(t);
  }, []);

  const loadBoard = useCallback(async () => {
    if (!account || !addresses) return;
    setLoading(true);
    try {
      const [bal, ids, owned] = await Promise.all([
        publicClient.getBalance({ address: account }),
        publicClient.readContract({
          address: addresses.safeSwitch,
          abi: safeSwitchAbi,
          functionName: "getOwnerVaults",
          args: [account],
        }),
        readOwnedDeeds(addresses, account),
      ]);
      const summaries = await Promise.all(
        [...ids].reverse().map(async (id) => {
          const [{ vault, envelopes }, contacts] = await Promise.all([
            readVault(addresses, id),
            fetch(`/api/registry?vaultId=${id}`, { cache: "no-store" })
              .then((r) => r.json())
              .catch(() => ({ ownerEmail: null, envelopes: {} })),
          ]);
          return { id, vault, envelopes, contacts };
        }),
      );
      setBalance(bal);
      setDeeds(owned);
      setVaults(summaries);
    } catch (e) {
      console.error("Could not load dashboard:", errorText(e));
    } finally {
      setLoading(false);
    }
  }, [account, addresses]);

  useEffect(() => {
    if (account) void loadBoard();
  }, [account, loadBoard]);

  // Unified Dead-Man's Switch state computed across all non-cancelled vaults
  const liveVaults = vaults.filter((v) => !v.vault.cancelled);
  const activeOrGraceVaults = liveVaults.filter((v) => {
    const s = liveState(v.vault, now).state;
    return s === STATE.ACTIVE || s === STATE.GRACE;
  });

  // Pick the most urgent live vault to drive the unified dashboard clock
  const primarySwitch = (() => {
    if (liveVaults.length === 0) return null;
    if (activeOrGraceVaults.length > 0) {
      return [...activeOrGraceVaults].sort((a, b) => {
        const sa = liveState(a.vault, now);
        const sb = liveState(b.vault, now);
        if (sa.state !== sb.state) return sb.state - sa.state; // GRACE before ACTIVE
        return sa.left - sb.left;
      })[0];
    }
    return liveVaults[0];
  })();

  const switchEval = primarySwitch ? liveState(primarySwitch.vault, now) : null;
  const switchState = switchEval ? switchEval.state : null;

  // Nudge the server keeper whenever the unified switch enters GRACE or UNLOCKED
  const prevSwitchState = useRef<number | null>(null);
  useEffect(() => {
    if (switchState === null || switchState === prevSwitchState.current) return;
    prevSwitchState.current = switchState;
    if (switchState === STATE.GRACE || switchState === STATE.UNLOCKED) {
      setTimeout(() => void fetch("/api/notify", { method: "POST" }), 2500);
    }
  }, [switchState]);

  async function quickAction(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await loadBoard();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  /** Resets the shared dead-man's switch across all active/grace vaults. */
  async function handleGlobalCheckIn() {
    if (!account || !addresses || activeOrGraceVaults.length === 0) return;
    await quickAction("global-checkin", async () => {
      for (const v of activeOrGraceVaults) {
        await sendTx(account, {
          address: addresses.safeSwitch,
          abi: safeSwitchAbi,
          functionName: "checkIn",
          args: [v.id],
        });
      }
    });
  }

  /** Applies a custom check-in interval and grace period across all active/grace vaults. */
  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !addresses || activeOrGraceVaults.length === 0) return;
    const intervalSec = BigInt(Math.max(1, Math.floor(Number(ciValue || 0) * Number(ciUnit))));
    const graceSec = BigInt(Math.max(1, Math.floor(Number(grValue || 0) * Number(grUnit))));
    await quickAction("global-schedule", async () => {
      for (const v of activeOrGraceVaults) {
        await sendTx(account, {
          address: addresses.safeSwitch,
          abi: safeSwitchAbi,
          functionName: "setTimers",
          args: [v.id, intervalSec, graceSec],
        });
      }
      setEditingSchedule(false);
    });
  }

  /** Arms the 20s active + 15s grace demo schedule across all active/grace vaults. */
  async function handleArmDemoSwitch() {
    if (!account || !addresses || activeOrGraceVaults.length === 0) return;
    await quickAction("global-arm", async () => {
      for (const v of activeOrGraceVaults) {
        await sendTx(account, {
          address: addresses.safeSwitch,
          abi: safeSwitchAbi,
          functionName: "setTimers",
          args: [v.id, 20n, 15n],
        });
      }
    });
  }

  function handleTabChange(next: AppTab) {
    if (next === "outbox") {
      const latest = emails[0]?.at ?? 0;
      setSeenEmails(latest);
      localStorage.setItem("outboxSeen", String(latest));
    }
    if (next !== "vault-detail") setSelectedVault(null);
    setTab(next);
  }

  function openVault(id: bigint) {
    setSelectedVault(id);
    setTab("vault-detail");
  }

  if (!account) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f3f3f5] bg-[radial-gradient(#d1d1d7_1px,transparent_1px)] bg-[size:19px_19px] px-4 text-center">
        <div className="w-full max-w-sm space-y-4 border border-neutral-200 bg-white p-8 shadow-md">
          <div className="text-[11px] font-medium tracking-widest text-neutral-400 uppercase">SafeSwitch</div>
          <h1 className="text-3xl leading-none">Sign in required</h1>
          <p className="text-sm text-neutral-600">
            Connect your wallet on the sign-in page to view your account and manage your vaults.
          </p>
          <button onClick={() => router.push("/login")} className="btn-primary w-full py-2.5">
            Go to sign in
          </button>
        </div>
      </div>
    );
  }

  const totalLocked = vaults.reduce((sum, v) => sum + (v.vault.cancelled ? 0n : v.vault.balance), 0n);
  const totalRecipients = vaults.reduce((sum, v) => sum + (v.vault.cancelled ? 0 : v.envelopes.length), 0);
  const unreadEmails = emails.filter((e) => e.at > seenEmails).length;
  const allDemoArmed =
    activeOrGraceVaults.length > 0 &&
    activeOrGraceVaults.every((v) => v.vault.checkInInterval === 20n && v.vault.gracePeriod === 15n);

  const renderVaultCards = () =>
    vaults.length === 0 ? (
      <div className="border border-neutral-200 bg-white p-10 text-center">
        <h3 className="font-serif text-3xl font-light tracking-[-0.04em] text-ink">No vaults created yet</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">
          Create your first family vault to assign ETH shares, tokenized deeds, and encrypted messages to loved ones.
        </p>
        <button className="btn-primary mt-5" disabled={!addresses} onClick={() => handleTabChange("new")}>
          Create your first vault
        </button>
      </div>
    ) : (
      <div className="grid gap-4 md:grid-cols-2">
        {vaults.map(({ id, vault, envelopes, contacts }) => {
          const { state } = liveState(vault, now);
          const meta = STATE_META[state];
          const canCancel = !vault.cancelled && !vault.distributionStarted;

          return (
            <article
              key={String(id)}
              className="flex flex-col justify-between space-y-4 border border-neutral-200 bg-white p-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                      Vault #{String(id)}
                    </div>
                    <h3 className="mt-0.5 font-serif text-2xl leading-tight font-light tracking-[-0.03em] text-ink">
                      {vault.name}
                    </h3>
                    <div className="mt-1 text-xs text-neutral-600">
                      Locked balance:{" "}
                      <span className="font-medium text-emerald-700">{formatEther(vault.balance)} ETH</span>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${meta.pill}`}>
                    <span className={`size-1.5 rounded-full ${meta.dot}`} />
                    {meta.label}
                  </span>
                </div>

                {/* People this vault is for */}
                <div className="border border-neutral-200 bg-neutral-50 p-3 text-xs">
                  <div className="mb-2 text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                    Beneficiaries ({envelopes.length})
                  </div>
                  {envelopes.length === 0 ? (
                    <div className="text-neutral-500">No recipients added yet. Open vault to seal envelopes.</div>
                  ) : (
                    <ul className="space-y-2">
                      {envelopes.map((e, idx) => (
                        <li
                          key={idx}
                          className="flex flex-wrap items-start justify-between gap-2 border-b border-neutral-200 pb-2 last:border-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-ink">{e.label}</div>
                            {contacts.envelopes[String(idx)] && (
                              <div className="text-neutral-600">{contacts.envelopes[String(idx)]}</div>
                            )}
                            <div className="font-mono text-[11px] text-neutral-400">{short(e.beneficiary)}</div>
                          </div>
                          <span className="bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                            {e.shareBps / 100}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
                <button className="btn-primary flex-1 text-xs" onClick={() => openVault(id)}>
                  Manage vault
                </button>
                {canCancel && addresses && (
                  <button
                    className="btn-danger text-xs"
                    disabled={!!busy}
                    onClick={() =>
                      confirm(`Delete "${vault.name}" and return all ETH and deeds to your wallet?`) &&
                      quickAction(`del-${id}`, () =>
                        sendTx(account, {
                          address: addresses.safeSwitch,
                          abi: safeSwitchAbi,
                          functionName: "cancelVault",
                          args: [id],
                        }),
                      )
                    }
                  >
                    {busy === `del-${id}` ? "Deleting…" : "Delete"}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    );

  return (
    <AppShell
      activeTab={tab}
      onSelectTab={handleTabChange}
      account={account}
      displayName={displayName}
      unreadEmails={unreadEmails}
      vaultCount={vaults.length}
      deedCount={deeds.length}
    >
      <div className="space-y-6">
        <NeedsSetup />
        {error && <Notice>{error}</Notice>}

        {/* DASHBOARD OVERVIEW */}
        {tab === "overview" && (
          <div className="space-y-6">
            {/* LEVEL 1: SHARED DEAD-MAN'S SWITCH (Primary Visual Focal Point) */}
            <section className="relative overflow-hidden border border-neutral-200 bg-navy bg-[radial-gradient(rgba(255,255,255,.12)_1px,transparent_1px)] bg-[size:32px_32px] p-6 text-white sm:p-8">
              <div className="pointer-events-none absolute -top-28 -right-20 size-72 rounded-full border border-white/20" />
              <div className="relative z-10 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-medium tracking-widest text-white/65 uppercase">
                      Shared Dead-Man&apos;s Switch · Governs {liveVaults.length}{" "}
                      {liveVaults.length === 1 ? "vault" : "vaults"}
                    </div>
                    {primarySwitch && switchEval ? (
                      <>
                        {switchEval.state <= STATE.GRACE ? (
                          <div className="mt-3 flex flex-wrap items-baseline gap-4">
                            <h2 className="text-5xl leading-none tabular-nums sm:text-6xl">
                              {formatDuration(switchEval.left).primary}
                            </h2>
                            <span className="text-sm text-white/75">
                              {switchEval.state === STATE.ACTIVE
                                ? "until next check-in due"
                                : "grace period left before release"}
                            </span>
                          </div>
                        ) : (
                          <div className="mt-3">
                            <h2 className="text-4xl leading-none sm:text-5xl">Envelopes released</h2>
                            <p className="mt-2 text-sm text-white/80">
                              Check-in and grace period expired. Beneficiaries can now claim their envelopes.
                            </p>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="mt-3">
                        <h2 className="text-4xl leading-none sm:text-5xl">Switch inactive</h2>
                        <p className="mt-2 max-w-md text-sm text-white/80">
                          Create your first vault to arm your shared check-in switch. All vaults you create are governed
                          by this timer.
                        </p>
                      </div>
                    )}
                  </div>

                  {switchEval && (
                    <span
                      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium uppercase tracking-wide ${
                        switchEval.state === STATE.ACTIVE
                          ? "border-emerald-300/50 bg-emerald-400/15 text-emerald-200"
                          : switchEval.state === STATE.GRACE
                            ? "border-amber-300/60 bg-amber-400/20 text-amber-200 animate-pulse"
                            : "border-rose-300/60 bg-rose-400/20 text-rose-200"
                      }`}
                    >
                      <span className={`size-2 rounded-full ${STATE_META[switchEval.state].dot}`} />
                      {STATE_META[switchEval.state].label}
                    </span>
                  )}
                </div>

                {/* Schedule Metadata Row */}
                {primarySwitch && (
                  <div className="grid gap-4 border-y border-white/15 py-4 text-xs sm:grid-cols-3">
                    <div>
                      <div className="tracking-widest text-white/55 uppercase">Last check-in</div>
                      <div className="mt-1 text-sm font-medium text-white">
                        {new Date(Number(primarySwitch.vault.lastCheckIn) * 1000).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="tracking-widest text-white/55 uppercase">Check-in interval</div>
                      <div className="mt-1 text-sm font-medium text-white">
                        Every {humanInterval(primarySwitch.vault.checkInInterval)}
                      </div>
                    </div>
                    <div>
                      <div className="tracking-widest text-white/55 uppercase">Grace period</div>
                      <div className="mt-1 text-sm font-medium text-white">
                        {humanInterval(primarySwitch.vault.gracePeriod)} (email reminders)
                      </div>
                    </div>
                  </div>
                )}

                {/* Unified Switch Controls */}
                <div className="flex flex-wrap items-center gap-3">
                  {activeOrGraceVaults.length > 0 ? (
                    <>
                      <button
                        className="btn-white px-6 py-3 text-sm font-medium"
                        disabled={!!busy}
                        onClick={handleGlobalCheckIn}
                      >
                        {busy === "global-checkin" ? "Confirming check-in…" : "Confirm check-in and reset timer"}
                      </button>
                      <button
                        className="btn-outline-white py-3 text-sm"
                        disabled={!!busy}
                        onClick={() => setEditingSchedule((s) => !s)}
                      >
                        {editingSchedule ? "Close schedule" : "Set check-in & grace period"}
                      </button>
                      {!allDemoArmed && (
                        <button
                          className="btn-outline-white py-3 text-sm"
                          disabled={!!busy}
                          onClick={handleArmDemoSwitch}
                        >
                          {busy === "global-arm" ? "Arming…" : "Arm demo timer (20s + 15s)"}
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      className="btn-white px-6 py-3 text-sm font-medium"
                      disabled={!addresses}
                      onClick={() => handleTabChange("new")}
                    >
                      Create new vault
                    </button>
                  )}
                </div>

                {/* Custom Schedule Editor */}
                {editingSchedule && activeOrGraceVaults.length > 0 && (
                  <form
                    onSubmit={handleSaveSchedule}
                    className="space-y-4 border border-white/25 bg-white/10 p-4 backdrop-blur-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-medium tracking-widest text-white/80 uppercase">
                        Update shared check-in schedule
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {[
                          { label: "20s / 15s (Demo)", ci: "20", ciu: "1" as const, gr: "15", gru: "1" as const },
                          { label: "2m / 1m", ci: "2", ciu: "60" as const, gr: "1", gru: "60" as const },
                          { label: "30d / 7d", ci: "30", ciu: "86400" as const, gr: "7", gru: "86400" as const },
                          { label: "90d / 14d", ci: "90", ciu: "86400" as const, gr: "14", gru: "86400" as const },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setCiValue(p.ci);
                              setCiUnit(p.ciu);
                              setGrValue(p.gr);
                              setGrUnit(p.gru);
                            }}
                            className="border border-white/30 px-2 py-0.5 text-white/90 hover:bg-white/15"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] tracking-wide text-white/75 uppercase">
                          Check-in interval
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="1"
                            required
                            value={ciValue}
                            onChange={(e) => setCiValue(e.target.value)}
                            className="input flex-1"
                          />
                          <select
                            value={ciUnit}
                            onChange={(e) => setCiUnit(e.target.value as "1" | "60" | "3600" | "86400")}
                            className="input w-28"
                          >
                            <option value="1">Seconds</option>
                            <option value="60">Minutes</option>
                            <option value="3600">Hours</option>
                            <option value="86400">Days</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] tracking-wide text-white/75 uppercase">
                          Grace period
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min="1"
                            required
                            value={grValue}
                            onChange={(e) => setGrValue(e.target.value)}
                            className="input flex-1"
                          />
                          <select
                            value={grUnit}
                            onChange={(e) => setGrUnit(e.target.value as "1" | "60" | "3600" | "86400")}
                            className="input w-28"
                          >
                            <option value="1">Seconds</option>
                            <option value="60">Minutes</option>
                            <option value="3600">Hours</option>
                            <option value="86400">Days</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        className="btn-outline-white text-xs"
                        onClick={() => setEditingSchedule(false)}
                      >
                        Cancel
                      </button>
                      <button type="submit" className="btn-white text-xs" disabled={!!busy}>
                        {busy === "global-schedule" ? "Saving onchain…" : "Save schedule onchain"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>

            {/* LEVEL 2: ACCOUNT DETAILS & PORTFOLIO OVERVIEW */}
            <section className="border border-neutral-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 px-6 py-4">
                <div>
                  <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                    Account · {chain.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-3">
                    <span className="text-base font-medium text-ink">{displayName || "Account Owner"}</span>
                    {savedEmail && <span className="text-xs text-neutral-500">{savedEmail}</span>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="border border-neutral-200 bg-neutral-50 px-2.5 py-1 font-mono text-neutral-700">
                    {account}
                  </span>
                  <button
                    className="btn-ghost px-2.5 py-1 text-xs"
                    onClick={() =>
                      navigator.clipboard.writeText(account).then(() => {
                        setCopiedAddr(true);
                        setTimeout(() => setCopiedAddr(false), 1500);
                      })
                    }
                  >
                    {copiedAddr ? "Copied" : "Copy"}
                  </button>
                  {addresses && explorerAddress(addresses.safeSwitch) && (
                    <a
                      href={explorerAddress(addresses.safeSwitch)!}
                      target="_blank"
                      rel="noreferrer"
                      className="text-hero underline underline-offset-4"
                    >
                      Contract
                    </a>
                  )}
                </div>
              </div>

              <div className="grid divide-y divide-neutral-200 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                <div className="p-5">
                  <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                    Wallet Balance
                  </div>
                  <div className="mt-2 font-serif text-3xl font-light text-ink">
                    {balance !== null ? `${Number(formatEther(balance)).toFixed(4)} ETH` : "…"}
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                    Total Locked
                  </div>
                  <div className="mt-2 font-serif text-3xl font-light text-emerald-700">
                    {Number(formatEther(totalLocked)).toFixed(4)} ETH
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                    Active Vaults
                  </div>
                  <div className="mt-2 font-serif text-3xl font-light text-ink">
                    {activeOrGraceVaults.length}{" "}
                    <span className="font-sans text-xs text-neutral-500">/ {vaults.length} total</span>
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                    Protected People
                  </div>
                  <div className="mt-2 font-serif text-3xl font-light text-ink">
                    {totalRecipients}{" "}
                    <span className="font-sans text-xs text-neutral-500">/ {deeds.length} deeds</span>
                  </div>
                </div>
              </div>
            </section>

            {/* LEVEL 3: YOUR VAULTS */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-3xl leading-none">Your vaults</h2>
                  <p className="mt-1 text-xs text-neutral-600">
                    Inspect beneficiaries, add funds or deeds, or delete any vault.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button className="btn-ghost bg-white text-xs" onClick={() => void loadBoard()} disabled={loading}>
                    {loading ? "Refreshing…" : "Refresh"}
                  </button>
                  <button className="btn-primary text-xs" disabled={!addresses} onClick={() => handleTabChange("new")}>
                    New vault
                  </button>
                </div>
              </div>
              {renderVaultCards()}
            </section>
          </div>
        )}

        {/* MY VAULTS */}
        {tab === "vaults" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-4xl leading-none">Vaults</h2>
                <p className="mt-1 text-sm text-neutral-600">
                  All vaults share your main Dashboard check-in switch. Open a vault to update recipients or holdings.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button className="btn-ghost bg-white text-xs" onClick={() => void loadBoard()}>
                  Refresh
                </button>
                <button className="btn-primary text-xs" disabled={!addresses} onClick={() => handleTabChange("new")}>
                  New vault
                </button>
              </div>
            </div>
            {renderVaultCards()}
          </div>
        )}

        {/* VAULT DETAIL */}
        {tab === "vault-detail" && selectedVault !== null && (
          <CommandCenter
            key={`${account}-${selectedVault}`}
            vaultId={selectedVault}
            onBack={() => {
              handleTabChange("vaults");
              void loadBoard();
            }}
            onOpenDashboard={() => {
              handleTabChange("overview");
              void loadBoard();
            }}
          />
        )}

        {/* CREATE NEW VAULT */}
        {tab === "new" && (
          <div className="space-y-4">
            <button className="btn-ghost bg-white text-xs" onClick={() => handleTabChange("overview")}>
              Back to dashboard
            </button>
            <CreateVault
              onCreated={(id) => {
                void loadBoard();
                openVault(id);
              }}
            />
          </div>
        )}

        {/* VALUABLES & DEEDS */}
        {tab === "deeds" && (
          <section className="space-y-5 border border-neutral-200 bg-white p-6">
            <div>
              <h2 className="text-3xl leading-none">Tokenized valuables</h2>
              <p className="mt-2 text-sm text-neutral-600">
                Mint testnet land deeds, academic certificates, or vehicle titles to your wallet, then lock them inside
                any sealed envelope.
              </p>
            </div>
            {addresses && (
              <div className="flex flex-wrap gap-2">
                {QUICK_DEEDS.map((d) => (
                  <button
                    key={d.ref}
                    className="btn-ghost"
                    disabled={!!busy}
                    onClick={() =>
                      quickAction(d.ref, () =>
                        sendTx(account, {
                          address: addresses.demoDeed,
                          abi: demoDeedAbi,
                          functionName: "mintDeed",
                          args: [account, d.title, d.category, d.ref],
                        }),
                      )
                    }
                  >
                    {busy === d.ref ? "Minting…" : `Mint ${d.category}`}
                  </button>
                ))}
              </div>
            )}
            {deeds.length === 0 ? (
              <p className="text-sm text-neutral-500">No tokenized deeds in your wallet yet.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {deeds.map((d) => (
                  <div key={String(d.tokenId)} className="border border-neutral-200 bg-neutral-50 p-4">
                    <div className="inline-block bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                      {d.category}
                    </div>
                    <div className="mt-2 text-sm font-medium text-ink">{d.title}</div>
                    <div className="mt-1 text-xs text-neutral-500">
                      Token #{String(d.tokenId)} · Ref {d.referenceId}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* LIVE EMAIL OUTBOX */}
        {tab === "outbox" && (
          <section className="space-y-4 border border-neutral-200 bg-white p-6">
            <div>
              <h2 className="text-3xl leading-none">Live email outbox</h2>
              <p className="mt-2 text-sm text-neutral-600">
                Grace-period check-in reminders and beneficiary release links appear here automatically from the chain.
              </p>
            </div>
            {emails.length === 0 ? (
              <p className="text-sm text-neutral-500">No emails triggered yet.</p>
            ) : (
              <ul className="space-y-3">
                {emails.map((e) => (
                  <li key={e.id} className="border border-neutral-200 bg-neutral-50 p-4 text-sm">
                    <div className={`font-medium ${EMAIL_KIND[e.kind]}`}>{e.subject}</div>
                    <div className="mt-0.5 text-xs text-neutral-500">
                      To {e.to} · {new Date(e.at).toLocaleTimeString()} · {EMAIL_DELIVERY[e.delivery]}
                    </div>
                    <p className="mt-2 break-words text-neutral-700">{e.body}</p>
                    {e.link && (
                      <a className="mt-2 inline-block text-hero underline" href={e.link}>
                        Open claim link
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
