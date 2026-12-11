"use client";

import { useState } from "react";
import { parseEther, parseEventLogs } from "viem";
import { safeSwitchAbi } from "@/lib/contracts";
import { errorText, sendTx, useWallet } from "@/lib/wallet";
import { Notice } from "./ui";

const DAY = 86400;
const PRESETS = [
  // The demo vault starts with a roomy timer so envelopes can be sealed; "Arm" then switches to 20s + 15s.
  {
    name: "Live Demo (20s Active + 15s Grace)",
    interval: DAY,
    grace: DAY,
    note: "Starts relaxed while you seal envelopes. Arm the 20s + 15s demo timer from your Dashboard switch.",
  },
  { name: "Quick Test (2m Active + 1m Grace)", interval: 120, grace: 60, note: "Managed from your shared Dashboard switch." },
  { name: "Standard (30 Days Active + 7 Days Grace)", interval: 30 * DAY, grace: 7 * DAY, note: "Monthly check-in with a 7-day email grace period." },
];

export function CreateVault({ onCreated }: { onCreated: (id: bigint) => void }) {
  const { account, addresses } = useWallet();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(() => (typeof window !== "undefined" ? localStorage.getItem("safeswitch_email") ?? "" : ""));
  const [deposit, setDeposit] = useState("0.002");
  const [preset, setPreset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !addresses) return;
    setBusy(true);
    setError(null);
    try {
      const p = PRESETS[preset];
      const receipt = await sendTx(account, {
        address: addresses.safeSwitch,
        abi: safeSwitchAbi,
        functionName: "createVault",
        args: [name, BigInt(p.interval), BigInt(p.grace)],
        value: parseEther(deposit || "0"),
      });
      const [log] = parseEventLogs({ abi: safeSwitchAbi, eventName: "VaultCreated", logs: receipt.logs });
      const vaultId = log.args.vaultId;
      await fetch("/api/registry", {
        method: "POST",
        body: JSON.stringify({ vaultId: String(vaultId), ownerEmail: email }),
      });
      onCreated(vaultId);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card mx-auto max-w-lg space-y-4">
      <h2 className="text-3xl">Create your family vault</h2>
      <div>
        <label className="label" htmlFor="vname">Vault name (public onchain)</label>
        <input id="vname" className="input" required maxLength={60} placeholder="Chidi's Family Vault" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="vemail">Your email (check-in reminders, kept offchain)</label>
        <input id="vemail" className="input" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="vdep">Initial deposit (test ETH)</label>
        <input id="vdep" className="input" type="number" min="0" step="any" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
      </div>
      <fieldset className="space-y-2">
        <legend className="label">Check-in timer</legend>
        {PRESETS.map((p, i) => (
          <label key={p.name} className={`block cursor-pointer border p-3 text-sm ${i === preset ? "border-hero bg-blue-50" : "border-neutral-300"}`}>
            <input type="radio" className="sr-only" name="preset" checked={i === preset} onChange={() => setPreset(i)} />
            <div className="font-semibold">{p.name}</div>
            <div className="text-xs text-neutral-600">{p.note}</div>
          </label>
        ))}
      </fieldset>
      {error && <Notice>{error}</Notice>}
      <button className="btn-primary w-full" disabled={busy || !account || !addresses}>
        {!account ? "Connect your wallet first" : busy ? "Confirm in your wallet…" : "Create vault"}
      </button>
    </form>
  );
}
