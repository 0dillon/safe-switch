"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatEther, parseEther } from "viem";
import { explorerAddress } from "@/lib/chain";
import { demoDeedAbi, safeSwitchAbi } from "@/lib/contracts";
import { readDeed, readOwnedDeeds, readVault } from "@/lib/data";
import { STATE, type Deed, type Envelope, type Vault } from "@/lib/types";
import { errorText, sendTx, useWallet } from "@/lib/wallet";
import { attachDeed, EnvelopeForm } from "./EnvelopeForm";
import { liveState, Notice, short, StateBanner, useChainNow } from "./ui";

const DEEDS = [
  { title: "Plot 42 Lekki Phase 1 Land Deed", category: "Land", ref: "LK1-042" },
  { title: "B.Sc Computer Science Certificate", category: "Certificate", ref: "UNILAG-CSC-2019" },
  { title: "Vehicle Title: Toyota Camry", category: "Vehicle", ref: "LAG-482-KJA" },
];
const COLORS = ["bg-emerald-500", "bg-amber-400", "bg-sky-400", "bg-fuchsia-400"];

export function CommandCenter({ vaultId, onBack }: { vaultId: bigint; onBack?: () => void }) {
  const { account, addresses } = useWallet();
  const [data, setData] = useState<{ vault: Vault; envelopes: Envelope[] } | null>(null);
  const [contacts, setContacts] = useState<{ ownerEmail: string | null; envelopes: Record<string, string> }>({ ownerEmail: null, envelopes: {} });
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
      fetch(`/api/registry?vaultId=${vaultId}`, { cache: "no-store" }).then((r) => r.json()).catch(() => ({ ownerEmail: null, envelopes: {} })),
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

  // Nudge the server as soon as the state flips, so emails appear without waiting for its next tick.
  const state = data ? liveState(data.vault, now).state : null;
  const previous = useRef<number | null>(null);
  useEffect(() => {
    if (state === null || state === previous.current) return;
    previous.current = state;
    if (state === STATE.GRACE || state === STATE.UNLOCKED) {
      setTimeout(() => void fetch("/api/notify", { method: "POST" }), 2500);
    }
  }, [state]);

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

  if (!data || !addresses || !account) return <p className="text-white/80">Loading vault…</p>;

  const { vault, envelopes } = data;
  const editable = state === STATE.ACTIVE || state === STATE.GRACE;
  const canCancel = !vault.cancelled && !vault.distributionStarted;
  const allocated = envelopes.reduce((sum, e) => sum + e.shareBps, 0);
  const demoArmed = vault.checkInInterval === 20n && vault.gracePeriod === 15n;
  const base = { address: addresses.safeSwitch, abi: safeSwitchAbi } as const;
  const pool = vault.distributionStarted ? vault.initialBalance : vault.balance;
  const contractUrl = explorerAddress(addresses.safeSwitch);

  return (
    <div className="space-y-6">
      {onBack && (
        <button className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50" onClick={onBack}>
          ← Back to My Vaults
        </button>
      )}
      <section className="card space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold">{vault.name}</h2>
            {contacts.ownerEmail && (
              <div className="text-xs text-neutral-500">Check-in alerts sent to: {contacts.ownerEmail}</div>
            )}
          </div>
          <div className="text-sm text-neutral-600">
            Vault #{String(vaultId)} · <span className="font-semibold text-emerald-700">{formatEther(vault.balance)} ETH</span>
            {contractUrl && (
              <>
                {" · "}
                <a className="underline" href={contractUrl} target="_blank" rel="noreferrer">contract</a>
              </>
            )}
          </div>
        </div>
        <StateBanner vault={vault} now={now} />
        {editable && (
          <>
            <button className="btn-primary w-full py-4 text-lg" disabled={!!busy} onClick={() => run("checkin", () => sendTx(account, { ...base, functionName: "checkIn", args: [vaultId] }))}>
              {busy === "checkin" ? "Confirming…" : "💚 I'm Alive: Reset Timer"}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label="Top up amount in ETH" className="input max-w-28" type="number" min="0" step="any" value={topUp} onChange={(e) => setTopUp(e.target.value)} />
              <button className="btn-ghost" disabled={!!busy} onClick={() => run("topup", () => sendTx(account, { ...base, functionName: "depositETH", args: [vaultId], value: parseEther(topUp || "0") }))}>
                {busy === "topup" ? "Confirming…" : "Top up ETH"}
              </button>
              {!demoArmed && (
                <button className="btn-amber" disabled={!!busy} onClick={() => run("arm", () => sendTx(account, { ...base, functionName: "setTimers", args: [vaultId, 20n, 15n] }))}>
                  {busy === "arm" ? "Confirming…" : "⚡ Arm demo timer (20s + 15s)"}
                </button>
              )}
            </div>
          </>
        )}
        {canCancel && (
          <button className="btn-danger" disabled={!!busy} onClick={() => confirm("Cancel this vault and return all ETH and valuables to your wallet?") && run("cancel", () => sendTx(account, { ...base, functionName: "cancelVault", args: [vaultId] }))}>
            {busy === "cancel" ? "Confirming…" : "Cancel / Reclaim Vault"}
          </button>
        )}
        {error && <Notice>{error}</Notice>}
      </section>

      {editable && (
        <section className="card space-y-3">
          <h3 className="font-bold">Tokenized valuables</h3>
          <p className="text-xs text-neutral-500">Testnet demo tokens. They don&apos;t prove real-world ownership.</p>
          <div className="flex flex-wrap gap-2">
            {DEEDS.map((d) => (
              <button key={d.ref} className="btn-ghost" disabled={!!busy} onClick={() => run(d.ref, () => sendTx(account, { address: addresses.demoDeed, abi: demoDeedAbi, functionName: "mintDeed", args: [account, d.title, d.category, d.ref] }))}>
                {busy === d.ref ? "Minting…" : `+ Mint ${d.category}`}
              </button>
            ))}
          </div>
          {deeds.length > 0 && (
            <ul className="text-sm text-neutral-700">
              {deeds.map((d) => (
                <li key={String(d.tokenId)}>
                  🏷️ #{String(d.tokenId)} {d.title} <span className="text-neutral-500">(in your wallet)</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">Sealed envelopes</h3>
          {editable && !sealing && (
            <button className="btn-primary" onClick={() => setSealing(true)}>+ Seal New Envelope</button>
          )}
        </div>
        <div className="flex h-3 overflow-hidden rounded-full bg-neutral-200" role="img" aria-label={`${allocated / 100}% allocated`}>
          {envelopes.map((e, i) => (
            <div key={i} style={{ width: `${e.shareBps / 100}%` }} className={COLORS[i % COLORS.length]} />
          ))}
        </div>
        <p className="text-sm text-neutral-600">
          {envelopes.map((e) => `${e.label} ${e.shareBps / 100}%`).join(" + ") || "No envelopes yet"} = {allocated / 100}% allocated
          {allocated < 10000 && envelopes.length > 0 && (
            <span className="text-amber-700"> · the unallocated {(10000 - allocated) / 100}% stays in the contract if the vault unlocks</span>
          )}
        </p>
        {sealing && editable && (
          <EnvelopeForm vaultId={vaultId} remainingBps={10000 - allocated} deeds={deeds} onDone={() => void refresh()} onClose={() => setSealing(false)} />
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {envelopes.map((e, i) => (
            <article key={i} className="card space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="text-base font-bold">✉️ {e.label}</h4>
                <span className="text-sm font-semibold text-emerald-700">{e.shareBps / 100}% · {formatEther((pool * BigInt(e.shareBps)) / 10000n)} ETH</span>
              </div>
              <div className="space-y-1 rounded bg-neutral-50 p-2.5 text-xs text-neutral-700">
                <div><span className="font-semibold text-neutral-500">Recipient:</span> {e.label}</div>
                <div><span className="font-semibold text-neutral-500">Email:</span> {contacts.envelopes[String(i)] ?? "Not set"}</div>
                <div className="truncate font-mono"><span className="font-sans font-semibold text-neutral-500">Wallet:</span> {e.beneficiary}</div>
              </div>
              {e.nfts.map((n) => (
                <div key={String(n.tokenId)} className="text-sm">🏷️ {locked[String(n.tokenId)] ?? `Token #${n.tokenId}`}</div>
              ))}
              <div className="text-xs text-neutral-600">
                {e.capsuleId ? "🔐 Encrypted message sealed (SHA-256 anchored onchain)" : "No personal message"}
              </div>
              {e.claimed && <div className="text-sm font-semibold text-emerald-700">Claimed ✓</div>}
              {editable && deeds.length > 0 && (
                <select aria-label={`Attach a deed to ${e.label}`} className="input" value="" disabled={!!busy} onChange={(ev) => run(`attach${i}`, () => attachDeed(account, addresses, vaultId, BigInt(i), BigInt(ev.target.value)))}>
                  <option value="">{busy === `attach${i}` ? "Locking…" : "Attach a deed…"}</option>
                  {deeds.map((d) => (
                    <option key={String(d.tokenId)} value={String(d.tokenId)}>#{String(d.tokenId)} {d.title}</option>
                  ))}
                </select>
              )}
              <div className="flex flex-wrap gap-2">
                <button className="btn-ghost" onClick={() => navigator.clipboard.writeText(`${location.origin}/claim/${vaultId}?env=${i}`).then(() => setCopied(i))}>
                  {copied === i ? "Copied ✓" : "Copy claim link"}
                </button>
                <a className="btn-ghost" href={`/claim/${vaultId}?env=${i}`}>Beneficiary view →</a>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
