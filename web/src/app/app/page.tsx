"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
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

const STATE_BADGE = [
  { label: "● Active", cls: "bg-emerald-100 text-emerald-800" },
  { label: "● Grace period", cls: "bg-amber-100 text-amber-800 animate-pulse" },
  { label: "● Unlocked", cls: "bg-rose-100 text-rose-800" },
  { label: "● Cancelled", cls: "bg-neutral-200 text-neutral-600" },
];

const QUICK_DEEDS = [
  { title: "Plot 42 Lekki Phase 1 Land Deed", category: "Land", ref: "LK1-042" },
  { title: "B.Sc Computer Science Certificate", category: "Certificate", ref: "UNILAG-CSC-2019" },
  { title: "Vehicle Title: Toyota Camry", category: "Vehicle", ref: "LAG-482-KJA" },
];

const EMAIL_KIND = { warning: "text-amber-700", final: "text-rose-700", release: "text-emerald-700" };
const EMAIL_DELIVERY = { sent: "delivered by Resend", "outbox-only": "outbox only", failed: "delivery failed" };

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
          <div className="text-xs font-medium tracking-widest text-neutral-400 uppercase">SafeSwitch</div>
          <h1 className="text-3xl leading-none">Sign in required</h1>
          <p className="text-sm text-neutral-600">
            Connect your wallet on the sign-in page to view your account and manage your vaults.
          </p>
          <button onClick={() => router.push("/login")} className="btn-primary w-full py-2.5">
            Go to sign in →
          </button>
        </div>
      </div>
    );
  }

  const totalLocked = vaults.reduce((sum, v) => sum + (v.vault.cancelled ? 0n : v.vault.balance), 0n);
  const activeCount = vaults.filter((v) => {
    const s = liveState(v.vault, now).state;
    return s === STATE.ACTIVE || s === STATE.GRACE;
  }).length;
  const totalRecipients = vaults.reduce((sum, v) => sum + (v.vault.cancelled ? 0 : v.envelopes.length), 0);
  const unreadEmails = emails.filter((e) => e.at > seenEmails).length;

  const renderVaultCards = () =>
    vaults.length === 0 ? (
      <div className="border border-neutral-200 bg-white p-10 text-center">
        <h3 className="font-serif text-3xl font-light tracking-[-0.04em] text-ink">No vaults set up yet</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600">
          Create your first family vault to lock emergency ETH, tokenized deeds, and personal final messages.
        </p>
        <button className="btn-primary mt-5" disabled={!addresses} onClick={() => handleTabChange("new")}>
          + Create your first vault
        </button>
      </div>
    ) : (
      <div className="grid gap-4 md:grid-cols-2">
        {vaults.map(({ id, vault, envelopes, contacts }) => {
          const { state } = liveState(vault, now);
          const badge = STATE_BADGE[state];
          const editable = state === STATE.ACTIVE || state === STATE.GRACE;
          const canCancel = !vault.cancelled && !vault.distributionStarted;

          return (
            <article key={String(id)} className="flex flex-col justify-between space-y-4 border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium tracking-widest text-neutral-400 uppercase">
                      Vault #{String(id)}
                    </div>
                    <h3 className="mt-0.5 font-serif text-2xl leading-tight font-light tracking-[-0.03em] text-ink">
                      {vault.name}
                    </h3>
                    <div className="mt-1 text-xs text-neutral-600">
                      Locked balance: <span className="font-medium text-emerald-700">{formatEther(vault.balance)} ETH</span>
                    </div>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${badge.cls}`}>{badge.label}</span>
                </div>

                {/* Recipient details inside the vault card */}
                <div className="border border-neutral-200 bg-neutral-50 p-3 text-xs">
                  <div className="mb-2 text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                    Beneficiaries ({envelopes.length})
                  </div>
                  {envelopes.length === 0 ? (
                    <div className="text-neutral-500">No recipients sealed yet. Open vault to add loved ones.</div>
                  ) : (
                    <ul className="space-y-2">
                      {envelopes.map((e, idx) => (
                        <li
                          key={idx}
                          className="flex flex-wrap items-start justify-between gap-2 border-b border-neutral-200 pb-2 last:border-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-ink">✉️ {e.label}</div>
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
                  Open &amp; update →
                </button>
                {editable && addresses && (
                  <button
                    className="btn-ghost text-xs"
                    disabled={!!busy}
                    onClick={() =>
                      quickAction(`ci-${id}`, () =>
                        sendTx(account, {
                          address: addresses.safeSwitch,
                          abi: safeSwitchAbi,
                          functionName: "checkIn",
                          args: [id],
                        }),
                      )
                    }
                  >
                    {busy === `ci-${id}` ? "…" : "💚 Check in"}
                  </button>
                )}
                {canCancel && addresses && (
                  <button
                    className="btn-danger text-xs"
                    disabled={!!busy}
                    onClick={() =>
                      confirm(`Delete / cancel "${vault.name}" and return all ETH and deeds to your wallet?`) &&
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
                    {busy === `del-${id}` ? "…" : "Delete"}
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

        {/* OVERVIEW / CENTRAL ACCOUNT BOARD */}
        {tab === "overview" && (
          <div className="space-y-6">
            {/* Cobalt/Navy Account Header Card — matches SafeSwitch brand directly */}
            <section className="relative overflow-hidden border border-neutral-200 bg-navy bg-[radial-gradient(rgba(255,255,255,.12)_1px,transparent_1px)] bg-[size:32px_32px] p-6 text-white sm:p-8">
              <div className="pointer-events-none absolute -top-28 -right-20 size-72 rounded-full border border-white/20" />
              <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-[11px] font-medium tracking-widest text-white/65 uppercase">
                    Personal Account · {chain.name}
                  </div>
                  <h2 className="mt-1 text-4xl leading-none sm:text-5xl">
                    {displayName ? `Welcome back, ${displayName}` : "Your legacy dashboard"}
                  </h2>
                  {savedEmail && <div className="mt-2 text-xs text-white/75">Check-in alerts: {savedEmail}</div>}
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="border border-white/25 bg-white/10 px-2.5 py-1 font-mono text-white">
                      {account}
                    </span>
                    <button
                      className="btn-outline-white px-2.5 py-1 text-xs"
                      onClick={() =>
                        navigator.clipboard.writeText(account).then(() => {
                          setCopiedAddr(true);
                          setTimeout(() => setCopiedAddr(false), 1500);
                        })
                      }
                    >
                      {copiedAddr ? "Copied ✓" : "Copy address"}
                    </button>
                    {addresses && explorerAddress(addresses.safeSwitch) && (
                      <a
                        href={explorerAddress(addresses.safeSwitch)!}
                        target="_blank"
                        rel="noreferrer"
                        className="text-white/80 underline underline-offset-4 hover:text-white"
                      >
                        Verified contract ↗
                      </a>
                    )}
                  </div>
                </div>
                <button className="btn-white" disabled={!addresses} onClick={() => handleTabChange("new")}>
                  + Create new vault
                </button>
              </div>
            </section>

            {/* Key Account Stats */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="border border-neutral-200 bg-white p-5">
                <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">Wallet Balance</div>
                <div className="mt-2 font-serif text-3xl font-light text-ink">
                  {balance !== null ? `${Number(formatEther(balance)).toFixed(4)} ETH` : "…"}
                </div>
              </div>
              <div className="border border-neutral-200 bg-white p-5">
                <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">Locked in Vaults</div>
                <div className="mt-2 font-serif text-3xl font-light text-emerald-700">
                  {Number(formatEther(totalLocked)).toFixed(4)} ETH
                </div>
              </div>
              <div className="border border-neutral-200 bg-white p-5">
                <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">Active Vaults</div>
                <div className="mt-2 font-serif text-3xl font-light text-ink">
                  {activeCount} <span className="font-sans text-xs text-neutral-500">/ {vaults.length} total</span>
                </div>
              </div>
              <div className="border border-neutral-200 bg-white p-5">
                <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">Protected People</div>
                <div className="mt-2 font-serif text-3xl font-light text-ink">
                  {totalRecipients} <span className="font-sans text-xs text-neutral-500">· {deeds.length} deeds</span>
                </div>
              </div>
            </div>

            {/* Vaults Section */}
            <section className="space-y-4">
              <div className="flex items-end justify-between">
                <div>
                  <h2 className="text-3xl leading-none">Your vaults</h2>
                  <p className="mt-1 text-xs text-neutral-600">
                    Review who each vault is for, check in, update envelopes, or delete.
                  </p>
                </div>
                <button className="btn-ghost bg-white text-xs" onClick={() => void loadBoard()} disabled={loading}>
                  {loading ? "Refreshing…" : "↻ Refresh"}
                </button>
              </div>
              {renderVaultCards()}
            </section>
          </div>
        )}

        {/* MY VAULTS */}
        {tab === "vaults" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-4xl leading-none">My vaults</h2>
                <p className="mt-1 text-sm text-neutral-600">
                  Inspect, update, check in, or cancel any vault linked to {short(account)}.
                </p>
              </div>
              <button className="btn-ghost bg-white text-xs" onClick={() => void loadBoard()}>
                ↻ Refresh
              </button>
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
          />
        )}

        {/* CREATE NEW VAULT */}
        {tab === "new" && (
          <div className="space-y-4">
            <button className="btn-ghost bg-white text-xs" onClick={() => handleTabChange("overview")}>
              ← Back to dashboard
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
                Mint testnet land deeds, certificates, or vehicle titles to your wallet, then lock them inside any sealed
                envelope.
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
                    {busy === d.ref ? "Minting…" : `+ Mint ${d.category}`}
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
                    <div className="bg-violet-100 inline-block px-2 py-0.5 text-[11px] font-medium text-violet-700">
                      {d.category}
                    </div>
                    <div className="mt-2 text-sm font-medium text-ink">🏷️ {d.title}</div>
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
                        Open claim link →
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
