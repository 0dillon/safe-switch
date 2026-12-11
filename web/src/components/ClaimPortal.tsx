"use client";

import { useCallback, useEffect, useState } from "react";
import { formatEther } from "viem";
import { publicClient } from "@/lib/chain";
import { safeSwitchAbi } from "@/lib/contracts";
import { readDeed, readVault } from "@/lib/data";
import { STATE, type Deed, type Envelope, type Vault } from "@/lib/types";
import { errorText, sendTx, useWallet } from "@/lib/wallet";
import { Message } from "./Message";
import { liveState, NeedsSetup, Notice, short, StateBanner, TxLink, useChainNow } from "./ui";

export function ClaimPortal({ vaultId, index }: { vaultId: bigint; index: number }) {
  const { account, connect, addresses } = useWallet();
  const [data, setData] = useState<{ vault: Vault; envelopes: Envelope[] } | null>(null);
  const [deeds, setDeeds] = useState<Deed[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejection, setRejection] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const now = useChainNow();

  const refresh = useCallback(async () => {
    if (!addresses) return;
    const next = await readVault(addresses, vaultId);
    const nfts = next.envelopes[index]?.nfts ?? [];
    setDeeds(await Promise.all(nfts.map((n) => readDeed(addresses, n.tokenId))));
    setData(next);
    setLoadError(null);
  }, [addresses, vaultId, index]);

  useEffect(() => {
    const load = () => refresh().catch((e) => setLoadError(errorText(e)));
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [refresh]);

  if (!addresses) return <NeedsSetup />;
  if (!data) {
    return loadError ? <Notice>Could not load this vault: {loadError}</Notice> : <p className="text-white/80">Loading…</p>;
  }
  const envelope = data.envelopes[index];
  if (!envelope) return <Notice>This envelope does not exist.</Notice>;

  const { vault } = data;
  const { state } = liveState(vault, now);
  const pool = vault.distributionStarted ? vault.initialBalance : vault.balance;
  const amount = formatEther((pool * BigInt(envelope.shareBps)) / 10000n);
  const beneficiary = envelope.beneficiary;
  const isBeneficiary = account?.toLowerCase() === beneficiary.toLowerCase();
  const call = {
    address: addresses.safeSwitch,
    abi: safeSwitchAbi,
    functionName: "claimEnvelope",
    args: [vaultId, BigInt(index)],
  } as const;

  /** An eth_call against the live contract: shows the real revert without spending gas. */
  async function tryEarly() {
    setRejection(null);
    try {
      await publicClient.simulateContract({ ...call, account: account ?? beneficiary });
      setRejection("The contract would accept this claim now. Refresh to see the unlocked state.");
    } catch (e) {
      setRejection(`Rejected by the smart contract: "${errorText(e)}"`);
    }
  }

  async function claim() {
    if (!account) return;
    setBusy(true);
    setError(null);
    try {
      const receipt = await sendTx(account, call);
      setTxHash(receipt.transactionHash);
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-4xl leading-tight">
        A Sealed Envelope from <span className="text-emerald-200">{vault.name}</span> for {envelope.label}
      </h1>
      <StateBanner vault={vault} now={now} />

      <section className="card space-y-2.5">
        <h3 className="text-xs font-medium tracking-widest text-neutral-400 uppercase">Contents</h3>
        <div className="text-sm">
          <span className="font-semibold text-emerald-700">{amount} ETH</span> ({envelope.shareBps / 100}% of the vault)
        </div>
        {deeds.map((d) => (
          <div key={String(d.tokenId)} className="text-sm">
            {d.title} <span className="text-xs text-neutral-500">#{String(d.tokenId)} · {d.referenceId}</span>
          </div>
        ))}
        <div className="text-sm text-neutral-700">
          {envelope.capsuleId ? "Encrypted personal message (SHA-256 anchored onchain)" : "No personal message"}
        </div>
        <div className="text-xs text-neutral-500">Only wallet {short(beneficiary)} can claim this.</div>
      </section>

      {!envelope.claimed && (state === STATE.ACTIVE || state === STATE.GRACE) && (
        <section className="card space-y-3">
          <p className="text-sm text-neutral-600">This envelope is still sealed. The contract refuses every claim until the timer runs out.</p>
          <button className="btn-ghost w-full" onClick={tryEarly}>Try Claim Early (Test Smart Contract Lock)</button>
          {rejection && <Notice>{rejection}</Notice>}
        </section>
      )}

      {state === STATE.UNLOCKED && !envelope.claimed && (
        <section className="card space-y-3">
          {!account ? (
            <button className="btn-primary w-full" onClick={connect}>Connect your wallet to claim</button>
          ) : !isBeneficiary ? (
            <Notice>Connected as {short(account)}. Switch your wallet to {short(beneficiary)} to claim.</Notice>
          ) : (
            <button className="btn-primary w-full py-4 text-base" disabled={busy} onClick={claim}>
              {busy ? "Claiming…" : "Claim envelope onchain"}
            </button>
          )}
          {error && <Notice>{error}</Notice>}
        </section>
      )}

      {envelope.claimed && (
        <Notice tone="ok">
          <div className="font-bold">
            Envelope claimed. {amount} ETH{deeds.length > 0 && ` and ${deeds.map((d) => d.title).join(", ")}`} sent to{" "}
            {short(beneficiary)}.
          </div>
          {txHash && <TxLink hash={txHash} />}
        </Notice>
      )}

      {state === STATE.UNLOCKED && envelope.capsuleId && <Message addresses={addresses} vaultId={vaultId} envelope={envelope} />}
    </div>
  );
}
