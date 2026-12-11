"use client";

import { useCallback, useEffect, useState } from "react";
import { formatEther } from "viem";
import { CommandCenter } from "@/components/CommandCenter";
import { CreateVault } from "@/components/CreateVault";
import { Landing } from "@/components/Landing";
import { Stage } from "@/components/Stage";
import { liveState, NeedsSetup, Notice, short, useChainNow } from "@/components/ui";
import { chain, publicClient } from "@/lib/chain";
import { demoDeedAbi, safeSwitchAbi } from "@/lib/contracts";
import { readOwnedDeeds, readVault } from "@/lib/data";
import { STATE, type Deed, type Envelope, type Vault } from "@/lib/types";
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
  { label: "CANCELLED", cls: "bg-neutral-200 text-neutral-600" },
];

const QUICK_DEEDS = [
  { title: "Plot 42 Lekki Phase 1 Land Deed", category: "Land", ref: "LK1-042" },
  { title: "B.Sc Computer Science Certificate", category: "Certificate", ref: "UNILAG-CSC-2019" },
  { title: "Vehicle Title: Toyota Camry", category: "Vehicle", ref: "LAG-482-KJA" },
];

export default function Dashboard() {
  const { account, addresses } = useWallet();
  const [view, setView] = useState<"board" | "new" | bigint>("board");
  const [balance, setBalance] = useState<bigint | null>(null);
  const [vaults, setVaults] = useState<VaultSummary[]>([]);
  const [deeds, setDeeds] = useState<Deed[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const now = useChainNow();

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
    setView("board");
    setVaults([]);
    setDeeds([]);
    setBalance(null);
    void loadBoard();
  }, [loadBoard]);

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

  if (!account) return <Landing />;

  const totalLocked = vaults.reduce((sum, v) => sum + (v.vault.cancelled ? 0n : v.vault.balance), 0n);
  const activeCount = vaults.filter((v) => {
    const s = liveState(v.vault, now).state;
    return s === STATE.ACTIVE || s === STATE.GRACE;
  }).length;
  const totalRecipients = vaults.reduce((sum, v) => sum + (v.vault.cancelled ? 0 : v.envelopes.length), 0);

  return (
    <Stage>
      <div className="space-y-6">
        <NeedsSetup />

        {view === "new" ? (
          <div className="space-y-4">
            <button className="btn-outline-white" onClick={() => setView("board")}>
              ← Back to My Dashboard
            </button>
            <CreateVault
              onCreated={(id) => {
                setView(id);
                void loadBoard();
              }}
            />
          </div>
        ) : typeof view === "bigint" ? (
          <CommandCenter
            key={`${account}-${view}`}
            vaultId={view}
            onBack={() => {
              setView("board");
              void loadBoard();
            }}
          />
        ) : (
          /* CENTRAL ACCOUNT BOARD */
          <div className="space-y-6">
            {/* Account Summary Banner */}
            <section className="card space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    Personal Account Dashboard · {chain.name}
                  </div>
                  <h1 className="mt-1 text-3xl font-bold">Welcome back</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                    <span className="rounded bg-neutral-100 px-2 py-1 font-mono">{account}</span>
                    <button
                      className="btn-ghost px-2 py-1 text-xs"
                      onClick={() =>
                        navigator.clipboard.writeText(account).then(() => {
                          setCopiedAddr(true);
                          setTimeout(() => setCopiedAddr(false), 1500);
                        })
                      }
                    >
                      {copiedAddr ? "Copied ✓" : "Copy address"}
                    </button>
                  </div>
                </div>
                <button className="btn-primary" disabled={!addresses} onClick={() => setView("new")}>
                  + Create New Vault
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded border border-neutral-200 bg-neutral-50 p-4">
                  <div className="text-xs text-neutral-500">Wallet Balance</div>
                  <div className="mt-1 text-xl font-bold text-neutral-900">
                    {balance !== null ? `${Number(formatEther(balance)).toFixed(4)} ETH` : "…"}
                  </div>
                </div>
                <div className="rounded border border-neutral-200 bg-neutral-50 p-4">
                  <div className="text-xs text-neutral-500">Total Locked in Vaults</div>
                  <div className="mt-1 text-xl font-bold text-emerald-700">
                    {Number(formatEther(totalLocked)).toFixed(4)} ETH
                  </div>
                </div>
                <div className="rounded border border-neutral-200 bg-neutral-50 p-4">
                  <div className="text-xs text-neutral-500">Active Vaults</div>
                  <div className="mt-1 text-xl font-bold text-neutral-900">
                    {activeCount} <span className="text-xs font-normal text-neutral-500">/ {vaults.length} total</span>
                  </div>
                </div>
                <div className="rounded border border-neutral-200 bg-neutral-50 p-4">
                  <div className="text-xs text-neutral-500">Beneficiaries & Deeds</div>
                  <div className="mt-1 text-xl font-bold text-neutral-900">
                    {totalRecipients} <span className="text-xs font-normal text-neutral-500">people · {deeds.length} deeds</span>
                  </div>
                </div>
              </div>

              {error && <Notice>{error}</Notice>}
            </section>

            {/* Your Vaults List */}
            <section className="card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold">Your Vaults</h2>
                  <p className="text-xs text-neutral-500">
                    Inspect, update, check in, or delete any vault you&apos;ve set up.
                  </p>
                </div>
                <button className="btn-ghost text-xs" onClick={() => void loadBoard()} disabled={loading}>
                  {loading ? "Refreshing…" : "↻ Refresh"}
                </button>
              </div>

              {vaults.length === 0 ? (
                <div className="rounded border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center">
                  <div className="text-lg font-semibold text-neutral-800">No vaults set up yet</div>
                  <p className="mx-auto mt-1 max-w-md text-sm text-neutral-500">
                    Create your first family vault, lock emergency ETH or tokenized deeds, and seal personal envelopes for your loved ones.
                  </p>
                  <button className="btn-primary mt-4" disabled={!addresses} onClick={() => setView("new")}>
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
                      <article key={String(id)} className="flex flex-col justify-between space-y-4 rounded border border-neutral-200 bg-white p-5 shadow-sm">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-lg font-bold text-neutral-900">{vault.name}</h3>
                              <div className="text-xs text-neutral-500">
                                Vault #{String(id)} · {formatEther(vault.balance)} ETH locked
                              </div>
                            </div>
                            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>

                          {/* People this vault is for */}
                          <div className="rounded bg-neutral-50 p-3 text-xs">
                            <div className="mb-1.5 font-semibold uppercase tracking-wide text-neutral-500">
                              Who this vault is for ({envelopes.length})
                            </div>
                            {envelopes.length === 0 ? (
                              <div className="text-neutral-400">No recipients added yet — open vault to seal envelopes.</div>
                            ) : (
                              <ul className="space-y-1.5">
                                {envelopes.map((e, idx) => (
                                  <li key={idx} className="flex flex-wrap items-center justify-between gap-1 border-b border-neutral-200/70 pb-1 last:border-0 last:pb-0">
                                    <div>
                                      <span className="font-semibold text-neutral-800">✉️ {e.label}</span>
                                      {contacts.envelopes[String(idx)] && (
                                        <span className="ml-1.5 text-neutral-500">({contacts.envelopes[String(idx)]})</span>
                                      )}
                                      <div className="font-mono text-[11px] text-neutral-400">{short(e.beneficiary)}</div>
                                    </div>
                                    <span className="font-semibold text-emerald-700">{e.shareBps / 100}%</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
                          <button className="btn-primary flex-1" onClick={() => setView(id)}>
                            Open &amp; Manage →
                          </button>
                          {editable && addresses && (
                            <button
                              className="btn-ghost"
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
                              className="btn-danger"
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
              )}
            </section>

            {/* Your Tokenized Valuables (Deeds in Wallet) */}
            {addresses && (
              <section className="card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold">Your Tokenized Valuables (In Wallet)</h2>
                    <p className="text-xs text-neutral-500">
                      Mint testnet demo deeds/certificates here, then lock them inside any vault envelope.
                    </p>
                  </div>
                </div>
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
                {deeds.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    {deeds.map((d) => (
                      <div key={String(d.tokenId)} className="rounded border border-neutral-200 bg-neutral-50 p-3 text-sm">
                        <div className="font-semibold text-neutral-800">🏷️ {d.title}</div>
                        <div className="text-xs text-neutral-500">
                          Token #{String(d.tokenId)} · {d.category} · Ref {d.referenceId}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </Stage>
  );
}
