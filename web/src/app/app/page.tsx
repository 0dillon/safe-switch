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
  { label: "ACTIVE", cls: "bg-emerald-100 text-emerald-800" },
  { label: "GRACE PERIOD", cls: "bg-amber-100 text-amber-800 animate-pulse" },
  { label: "UNLOCKED", cls: "bg-rose-100 text-rose-800" },
  { label: "CANCELLED", cls: "bg-slate-200 text-slate-600" },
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

  // Poll live email outbox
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

  // Gate: if not logged in, prompt redirect to /login
  if (!account) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="w-full max-w-sm space-y-4 rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="font-sans text-xl font-bold text-slate-900">Sign in required</h1>
          <p className="text-sm text-slate-500">Connect your wallet on the login page to access your SafeSwitch dashboard.</p>
          <button
            onClick={() => router.push("/login")}
            className="w-full rounded-lg bg-hero px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Go to Login →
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
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <div className="text-lg font-bold text-slate-800">No vaults set up yet</div>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
          Create a vault to lock emergency ETH, tokenized deeds, and personal final messages for your family.
        </p>
        <button
          className="mt-5 rounded-lg bg-hero px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          disabled={!addresses}
          onClick={() => handleTabChange("new")}
        >
          + Create Your First Vault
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
            <article key={String(id)} className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-sans text-lg font-bold text-slate-900">{vault.name}</h3>
                    <div className="text-xs text-slate-500">
                      Vault #{String(id)} · <span className="font-semibold text-emerald-700">{formatEther(vault.balance)} ETH</span>
                    </div>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="rounded-lg bg-slate-50 p-3 text-xs">
                  <div className="mb-1.5 font-semibold uppercase tracking-wide text-slate-500">
                    Beneficiaries ({envelopes.length})
                  </div>
                  {envelopes.length === 0 ? (
                    <div className="text-slate-400">No recipients added yet — open vault to seal envelopes.</div>
                  ) : (
                    <ul className="space-y-1.5">
                      {envelopes.map((e, idx) => (
                        <li
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-200/70 pb-1 last:border-0 last:pb-0"
                        >
                          <div>
                            <span className="font-semibold text-slate-800">✉️ {e.label}</span>
                            {contacts.envelopes[String(idx)] && (
                              <span className="ml-1.5 text-slate-500">({contacts.envelopes[String(idx)]})</span>
                            )}
                            <div className="font-mono text-[11px] text-slate-400">{short(e.beneficiary)}</div>
                          </div>
                          <span className="font-semibold text-emerald-700">{e.shareBps / 100}%</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  onClick={() => openVault(id)}
                >
                  Open &amp; Update →
                </button>
                {editable && addresses && (
                  <button
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                    {busy === `ci-${id}` ? "…" : "💚 Check In"}
                  </button>
                )}
                {canCancel && addresses && (
                  <button
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    disabled={!!busy}
                    onClick={() =>
                      confirm(`Delete / cancel "${vault.name}" and return all ETH & deeds to your wallet?`) &&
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

        {/* TAB 1: OVERVIEW / CENTRAL ACCOUNT BOARD */}
        {tab === "overview" && (
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Account Details · {chain.name}
                  </div>
                  <h2 className="mt-1 font-sans text-2xl font-bold text-slate-900">
                    {displayName ? `Welcome, ${displayName}` : "Your Legacy Account"}
                  </h2>
                  {savedEmail && <div className="mt-0.5 text-xs text-slate-500">Alert Email: {savedEmail}</div>}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-slate-700">{account}</span>
                    <button
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      onClick={() =>
                        navigator.clipboard.writeText(account).then(() => {
                          setCopiedAddr(true);
                          setTimeout(() => setCopiedAddr(false), 1500);
                        })
                      }
                    >
                      {copiedAddr ? "Copied ✓" : "Copy"}
                    </button>
                    {addresses && explorerAddress(addresses.safeSwitch) && (
                      <a
                        href={explorerAddress(addresses.safeSwitch)!}
                        target="_blank"
                        rel="noreferrer"
                        className="text-hero underline"
                      >
                        Verified Contract ↗
                      </a>
                    )}
                  </div>
                </div>
                <button
                  className="rounded-lg bg-hero px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                  disabled={!addresses}
                  onClick={() => handleTabChange("new")}
                >
                  + Create New Vault
                </button>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-medium text-slate-500">Wallet Balance</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {balance !== null ? `${Number(formatEther(balance)).toFixed(4)} ETH` : "…"}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-medium text-slate-500">Total Locked in Vaults</div>
                  <div className="mt-1 text-2xl font-bold text-emerald-700">
                    {Number(formatEther(totalLocked)).toFixed(4)} ETH
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-medium text-slate-500">Active Vaults</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {activeCount} <span className="text-xs font-normal text-slate-500">/ {vaults.length} total</span>
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-medium text-slate-500">Protected People &amp; Deeds</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {totalRecipients}{" "}
                    <span className="text-xs font-normal text-slate-500">beneficiaries · {deeds.length} deeds</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-sans text-lg font-bold text-slate-900">Your Vaults</h3>
                <button className="text-xs font-medium text-slate-500 hover:text-slate-900" onClick={() => void loadBoard()} disabled={loading}>
                  {loading ? "Refreshing…" : "↻ Refresh"}
                </button>
              </div>
              {renderVaultCards()}
            </section>
          </div>
        )}

        {/* TAB 2: MY VAULTS */}
        {tab === "vaults" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">All vaults owned by {short(account)}. Open any vault to inspect beneficiaries, update timers, or seal envelopes.</p>
              <button className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50" onClick={() => void loadBoard()}>
                ↻ Refresh
              </button>
            </div>
            {renderVaultCards()}
          </div>
        )}

        {/* TAB 3: VAULT DETAIL */}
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

        {/* TAB 4: CREATE NEW VAULT */}
        {tab === "new" && (
          <div className="space-y-4">
            <button className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50" onClick={() => handleTabChange("overview")}>
              ← Back to Dashboard
            </button>
            <CreateVault
              onCreated={(id) => {
                void loadBoard();
                openVault(id);
              }}
            />
          </div>
        )}

        {/* TAB 5: VALUABLES & DEEDS */}
        {tab === "deeds" && (
          <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <h2 className="font-sans text-lg font-bold text-slate-900">Tokenized Valuables &amp; Deeds</h2>
              <p className="mt-1 text-sm text-slate-500">
                Mint testnet Land Deeds, Academic Certificates, or Vehicle Titles to your wallet, then lock them inside any Sealed Envelope.
              </p>
            </div>
            {addresses && (
              <div className="flex flex-wrap gap-2">
                {QUICK_DEEDS.map((d) => (
                  <button
                    key={d.ref}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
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
              <p className="text-sm text-slate-400">No tokenized deeds in your wallet yet. Mint one above to get started.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {deeds.map((d) => (
                  <div key={String(d.tokenId)} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <div className="text-sm font-bold text-slate-900">🏷️ {d.title}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      Token #{String(d.tokenId)} · {d.category} · Ref {d.referenceId}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 6: LIVE EMAIL OUTBOX */}
        {tab === "outbox" && (
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <h2 className="font-sans text-lg font-bold text-slate-900">Live Email Outbox</h2>
              <p className="mt-1 text-sm text-slate-500">
                Grace-period check-in warnings and beneficiary release links appear here automatically as chain timers fire.
              </p>
            </div>
            {emails.length === 0 ? (
              <p className="text-sm text-slate-400">No emails triggered yet.</p>
            ) : (
              <ul className="space-y-3">
                {emails.map((e) => (
                  <li key={e.id} className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                    <div className={`font-semibold ${EMAIL_KIND[e.kind]}`}>{e.subject}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      To {e.to} · {new Date(e.at).toLocaleTimeString()} · {EMAIL_DELIVERY[e.delivery]}
                    </div>
                    <p className="mt-2 break-words text-slate-700">{e.body}</p>
                    {e.link && (
                      <a className="mt-2 inline-block font-medium text-hero underline" href={e.link}>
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
