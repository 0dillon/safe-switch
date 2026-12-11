"use client";

import { useCallback, useEffect, useState } from "react";
import { formatEther, parseEther } from "viem";
import { explorerAddress } from "@/lib/chain";
import { demoDeedAbi, safeSwitchAbi } from "@/lib/contracts";
import { readDeed, readOwnedDeeds, readVault } from "@/lib/data";
import { STATE, type Deed, type Envelope, type Vault } from "@/lib/types";
import { errorText, sendTx, useWallet } from "@/lib/wallet";
import { attachDeed, EnvelopeForm } from "./EnvelopeForm";
import { liveState, Notice, useChainNow } from "./ui";

const DEEDS = [
  { title: "Plot 42 Lekki Phase 1 Land Deed", category: "Land", ref: "LK1-042" },
  { title: "B.Sc Computer Science Certificate", category: "Certificate", ref: "UNILAG-CSC-2019" },
  { title: "Vehicle Title: Toyota Camry", category: "Vehicle", ref: "LAG-482-KJA" },
];
const COLORS = ["bg-hero", "bg-emerald-500", "bg-amber-400", "bg-violet-500"];
const STATE_LABELS = ["Active", "Grace period", "Unlocked", "Cancelled"];

export function CommandCenter({
  vaultId,
  onBack,
  onOpenDashboard,
}: {
  vaultId: bigint;
  onBack?: () => void;
  onOpenDashboard?: () => void;
}) {
  const { account, addresses } = useWallet();
  const [data, setData] = useState<{ vault: Vault; envelopes: Envelope[] } | null>(null);
  const [contacts, setContacts] = useState<{ ownerEmail: string | null; envelopes: Record<string, string> }>({
    ownerEmail: null,
    envelopes: {},
  });
  const [deeds, setDeeds] = useState<Deed[]>([]);
  const [locked, setLocked] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sealing, setSealing] = useState(false);
  const [topUp, setTopUp] = useState("0.001");
  const [copied, setCopied] = useState<number | null>(null);
  const now = useChainNow();

  const refresh = useCallback(async () => {
    if (!addresses || !account) return;
    const [next, owned, reg] = await Promise.all([
      readVault(addresses, vaultId),
      readOwnedDeeds(addresses, account),
      fetch(`/api/registry?vaultId=${vaultId}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => ({ ownerEmail: null, envelopes: {} })),
    ]);
    const ids = next.envelopes.flatMap((e) => e.nfts.map((n) => n.tokenId));
    const titles = await Promise.all(ids.map((id) => readDeed(addresses, id)));
    setData(next);
    setDeeds(owned);
    setContacts(reg);
    setLocked(Object.fromEntries(titles.map((d) => [String(d.tokenId), d.title])));
  }, [addresses, account, vaultId]);

  useEffect(() => {
    const load = () => refresh().catch((e) => console.warn("Refresh failed:", errorText(e)));
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [refresh]);

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(label);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  if (!data || !addresses || !account) return <p className="text-sm text-neutral-600">Loading vault…</p>;

  const { vault, envelopes } = data;
  const state = liveState(vault, now).state;
  const editable = state === STATE.ACTIVE || state === STATE.GRACE;
  const canCancel = !vault.cancelled && !vault.distributionStarted;
  const allocated = envelopes.reduce((sum, e) => sum + e.shareBps, 0);
  const base = { address: addresses.safeSwitch, abi: safeSwitchAbi } as const;
  const pool = vault.distributionStarted ? vault.initialBalance : vault.balance;
  const contractUrl = explorerAddress(addresses.safeSwitch);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onBack && (
          <button className="btn-ghost bg-white text-xs" onClick={onBack}>
            Back to vaults
          </button>
        )}
        {onOpenDashboard && (
          <button className="text-xs text-hero underline underline-offset-4" onClick={onOpenDashboard}>
            Switch status: {STATE_LABELS[state]} — Manage check-in on Dashboard
          </button>
        )}
      </div>

      {/* Vault Header & Balance Controls */}
      <section className="border border-neutral-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-5">
          <div>
            <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
              Vault #{String(vaultId)} · {STATE_LABELS[state]}
            </div>
            <h2 className="mt-1 text-4xl leading-none">{vault.name}</h2>
            {contacts.ownerEmail && (
              <div className="mt-2 text-xs text-neutral-500">Alert email: {contacts.ownerEmail}</div>
            )}
          </div>
          <div className="text-right">
            <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">Locked Balance</div>
            <div className="mt-1 font-serif text-3xl font-light text-emerald-700">{formatEther(vault.balance)} ETH</div>
            {contractUrl && (
              <a className="text-xs text-hero underline underline-offset-4" href={contractUrl} target="_blank" rel="noreferrer">
                View contract on BaseScan
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Top up amount in ETH"
                className="input max-w-28"
                type="number"
                min="0"
                step="any"
                value={topUp}
                onChange={(e) => setTopUp(e.target.value)}
              />
              <button
                className="btn-ghost"
                disabled={!!busy}
                onClick={() =>
                  run("topup", () =>
                    sendTx(account, { ...base, functionName: "depositETH", args: [vaultId], value: parseEther(topUp || "0") }),
                  )
                }
              >
                {busy === "topup" ? "Confirming…" : "Add ETH to vault"}
              </button>
            </div>
          )}
          {canCancel && (
            <button
              className="btn-danger text-xs"
              disabled={!!busy}
              onClick={() =>
                confirm("Cancel this vault and return all ETH and valuables to your wallet?") &&
                run("cancel", () => sendTx(account, { ...base, functionName: "cancelVault", args: [vaultId] }))
              }
            >
              {busy === "cancel" ? "Confirming…" : "Delete / reclaim vault"}
            </button>
          )}
        </div>

        {error && <Notice>{error}</Notice>}
      </section>

      {/* Beneficiaries & Sealed Envelopes */}
      <section className="border border-neutral-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-serif text-3xl font-light tracking-[-0.03em] text-ink">Beneficiaries &amp; envelopes</h3>
            <p className="mt-1 text-xs text-neutral-600">
              Each beneficiary receives their share, assigned deeds, and personal message if your switch releases.
            </p>
          </div>
          {editable && !sealing && (
            <button className="btn-primary" onClick={() => setSealing(true)}>
              Seal new envelope
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex h-2.5 overflow-hidden bg-neutral-200" role="img" aria-label={`${allocated / 100}% allocated`}>
            {envelopes.map((e, i) => (
              <div key={i} style={{ width: `${e.shareBps / 100}%` }} className={COLORS[i % COLORS.length]} />
            ))}
          </div>
          <p className="text-xs text-neutral-600">
            {envelopes.map((e) => `${e.label} ${e.shareBps / 100}%`).join(" + ") || "No envelopes sealed yet"} —{" "}
            {allocated / 100}% allocated
            {allocated < 10000 && envelopes.length > 0 && (
              <span className="text-amber-700">
                {" "}
                ({(10000 - allocated) / 100}% unallocated stays in the contract on release)
              </span>
            )}
          </p>
        </div>

        {sealing && editable && (
          <EnvelopeForm
            vaultId={vaultId}
            remainingBps={10000 - allocated}
            deeds={deeds}
            onDone={() => void refresh()}
            onClose={() => setSealing(false)}
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {envelopes.map((e, i) => (
            <article key={i} className="space-y-3 border border-neutral-200 bg-neutral-50 p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="font-serif text-2xl font-light tracking-[-0.02em] text-ink">{e.label}</h4>
                <span className="bg-violet-100 px-2.5 py-0.5 text-xs font-medium text-violet-700">
                  {e.shareBps / 100}% · {formatEther((pool * BigInt(e.shareBps)) / 10000n)} ETH
                </span>
              </div>

              <dl className="space-y-1.5 border border-neutral-200 bg-white p-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-neutral-500">Recipient</dt>
                  <dd className="font-medium text-ink">{e.label}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-neutral-500">Email</dt>
                  <dd className="text-neutral-800">{contacts.envelopes[String(i)] ?? "Not recorded"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-neutral-500">Wallet</dt>
                  <dd className="truncate font-mono text-neutral-700">{e.beneficiary}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-neutral-500">Message</dt>
                  <dd className="text-neutral-800">
                    {e.capsuleId ? "Encrypted (SHA-256 onchain)" : "None"}
                  </dd>
                </div>
              </dl>

              {e.nfts.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-medium tracking-widest text-neutral-400 uppercase">
                    Assigned Valuables
                  </div>
                  {e.nfts.map((n) => (
                    <div key={String(n.tokenId)} className="border border-neutral-200 bg-white px-2.5 py-1.5 text-xs">
                      {locked[String(n.tokenId)] ?? `Token #${n.tokenId}`}
                    </div>
                  ))}
                </div>
              )}

              {e.claimed && <div className="text-xs font-medium text-emerald-700">Claimed onchain</div>}

              {editable && deeds.length > 0 && (
                <select
                  aria-label={`Attach a deed to ${e.label}`}
                  className="input text-xs"
                  value=""
                  disabled={!!busy}
                  onChange={(ev) =>
                    run(`attach${i}`, () => attachDeed(account, addresses, vaultId, BigInt(i), BigInt(ev.target.value)))
                  }
                >
                  <option value="">{busy === `attach${i}` ? "Locking deed…" : "Attach tokenized deed…"}</option>
                  {deeds.map((d) => (
                    <option key={String(d.tokenId)} value={String(d.tokenId)}>
                      #{String(d.tokenId)} {d.title}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  className="btn-ghost bg-white text-xs"
                  onClick={() =>
                    navigator.clipboard.writeText(`${location.origin}/claim/${vaultId}?env=${i}`).then(() => setCopied(i))
                  }
                >
                  {copied === i ? "Link copied" : "Copy claim link"}
                </button>
                <a className="btn-ghost bg-white text-xs" href={`/claim/${vaultId}?env=${i}`}>
                  Beneficiary view
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Mint Valuables Helper */}
      {editable && (
        <section className="border border-neutral-200 bg-white p-6 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-2xl font-light text-ink">Tokenized valuables</h3>
            <span className="text-xs text-neutral-500">Testnet demo ERC-721 tokens</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {DEEDS.map((d) => (
              <button
                key={d.ref}
                className="btn-ghost text-xs"
                disabled={!!busy}
                onClick={() =>
                  run(d.ref, () =>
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
          {deeds.length > 0 && (
            <ul className="space-y-1 text-xs text-neutral-700">
              {deeds.map((d) => (
                <li key={String(d.tokenId)}>
                  #{String(d.tokenId)} {d.title} <span className="text-neutral-400">(in wallet)</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
