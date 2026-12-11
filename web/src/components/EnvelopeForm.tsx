"use client";

import { useState } from "react";
import { isAddress, parseEventLogs, zeroHash } from "viem";
import { demoDeedAbi, safeSwitchAbi } from "@/lib/contracts";
import { blobToPart, sealCapsule, sha256Hex, type CapsuleContent } from "@/lib/crypto";
import type { Addresses, Deed } from "@/lib/types";
import { errorText, sendTx, useWallet } from "@/lib/wallet";
import { Recorder } from "./Recorder";
import { Notice } from "./ui";

const MAX_DOC_BYTES = 5 * 1024 * 1024;

/** Approve, then lock a deed into an envelope. */
export async function attachDeed(account: `0x${string}`, a: Addresses, vaultId: bigint, index: bigint, tokenId: bigint) {
  await sendTx(account, { address: a.demoDeed, abi: demoDeedAbi, functionName: "approve", args: [a.safeSwitch, tokenId] });
  await sendTx(account, {
    address: a.safeSwitch,
    abi: safeSwitchAbi,
    functionName: "depositNFT",
    args: [vaultId, index, a.demoDeed, tokenId],
  });
}

type Props = { vaultId: bigint; remainingBps: number; deeds: Deed[]; onDone: () => void; onClose: () => void };

export function EnvelopeForm({ vaultId, remainingBps, deeds, onDone, onClose }: Props) {
  const { account, addresses } = useWallet();
  const [label, setLabel] = useState("");
  const [email, setEmail] = useState("");
  const [beneficiary, setBeneficiary] = useState("");
  const [share, setShare] = useState(remainingBps / 100);
  const [deedId, setDeedId] = useState("");
  const [letter, setLetter] = useState("");
  const [audio, setAudio] = useState<Blob | null>(null);
  const [video, setVideo] = useState<Blob | null>(null);
  const [doc, setDoc] = useState<File | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasMessage = Boolean(letter.trim() || audio || video || doc);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !addresses) return;
    setError(null);
    try {
      if (!isAddress(beneficiary)) throw new Error("Enter a valid beneficiary wallet address.");
      if (doc && doc.size > MAX_DOC_BYTES) throw new Error("Document must be 5 MB or smaller.");
      if (hasMessage && passphrase.length < 8) throw new Error("Use a family passphrase of at least 8 characters.");

      let capsuleId = "";
      let contentHash: `0x${string}` = zeroHash;
      if (hasMessage) {
        setStep("Encrypting on this device…");
        const content: CapsuleContent = {};
        if (letter.trim()) content.letter = letter;
        if (audio) content.audio = await blobToPart(audio, "voice-note");
        if (video) content.video = await blobToPart(video, "video-message");
        if (doc) content.document = await blobToPart(doc, doc.name);
        const capsule = await sealCapsule(content, passphrase);
        contentHash = await sha256Hex(capsule);
        const res = await fetch("/api/capsules", { method: "POST", body: capsule });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        capsuleId = body.id;
      }

      setStep("Sealing envelope: confirm in your wallet…");
      const receipt = await sendTx(account, {
        address: addresses.safeSwitch,
        abi: safeSwitchAbi,
        functionName: "addEnvelope",
        args: [vaultId, label, beneficiary, Math.round(share * 100), contentHash, capsuleId],
      });
      const [log] = parseEventLogs({ abi: safeSwitchAbi, eventName: "EnvelopeAdded", logs: receipt.logs });
      const index = log.args.envelopeIndex;
      await fetch("/api/registry", {
        method: "POST",
        body: JSON.stringify({ vaultId: String(vaultId), envelopeIndex: Number(index), email }),
      });

      if (deedId) {
        setStep("Locking the deed: two wallet confirmations…");
        try {
          await attachDeed(account, addresses, vaultId, index, BigInt(deedId));
        } catch (err) {
          // The envelope already exists onchain, so close the form rather than let it be sealed twice.
          alert(`Envelope sealed, but the deed was not locked: ${errorText(err)}. Attach it from the envelope card.`);
        }
      }
      onDone();
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setStep(null);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">Seal a new envelope</h3>
        <button type="button" className="btn-ghost" onClick={onClose} disabled={!!step}>
          Close
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="elabel">Recipient label (public onchain)</label>
          <input id="elabel" className="input" required maxLength={40} placeholder="Wife (Amaka)" value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="eemail">Contact email (no signup needed)</label>
          <input id="eemail" className="input" type="email" required placeholder="amaka@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="eaddr">Beneficiary wallet address</label>
        <input id="eaddr" className="input font-mono" required placeholder="0x…" value={beneficiary} onChange={(e) => setBeneficiary(e.target.value.trim())} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="eshare">ETH share: {share}%</label>
          <input id="eshare" type="range" className="w-full accent-hero" min={0} max={remainingBps / 100} step={1} value={share} onChange={(e) => setShare(Number(e.target.value))} />
        </div>
        <div>
          <label className="label" htmlFor="edeed">Attach tokenized valuable</label>
          <select id="edeed" className="input" value={deedId} onChange={(e) => setDeedId(e.target.value)}>
            <option value="">None</option>
            {deeds.map((d) => (
              <option key={String(d.tokenId)} value={String(d.tokenId)}>
                #{String(d.tokenId)} {d.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="space-y-3 border border-neutral-200 p-4">
        <div className="label">Personal final message (any combination)</div>
        <textarea className="input min-h-28" aria-label="Written letter" placeholder="Write your personal message here…" value={letter} onChange={(e) => setLetter(e.target.value)} />
        <Recorder kind="audio" onChange={setAudio} />
        <Recorder kind="video" onChange={setVideo} />
        <label className="block text-sm text-neutral-600">
          Document attachment (PDF or image, 5 MB max)
          <input type="file" className="mt-1 block text-xs" accept="application/pdf,image/*" onChange={(e) => setDoc(e.target.files?.[0] ?? null)} />
        </label>
        {hasMessage && (
          <div>
            <label className="label" htmlFor="epass">Family unlock passphrase</label>
            <input id="epass" className="input" type="password" autoComplete="new-password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
            <p className="mt-1 text-xs text-neutral-500">
              Share this with your loved one privately. It is never uploaded, and a lost passphrase can&apos;t be recovered.
            </p>
          </div>
        )}
      </div>
      {error && <Notice>{error}</Notice>}
      <button className="btn-primary w-full" disabled={!!step}>
        {step ?? "Seal envelope"}
      </button>
    </form>
  );
}
