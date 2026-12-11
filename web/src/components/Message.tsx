"use client";

import { useState } from "react";
import { publicClient } from "@/lib/chain";
import { safeSwitchAbi } from "@/lib/contracts";
import { openCapsule, partToBlob, sha256Hex, type CapsuleContent, type MediaPart } from "@/lib/crypto";
import type { Addresses, Envelope } from "@/lib/types";
import { errorText } from "@/lib/wallet";
import { Notice } from "./ui";

type Opened = CapsuleContent & { urls: { audio?: string; video?: string; document?: string } };

const url = (p?: MediaPart) => (p ? URL.createObjectURL(partToBlob(p)) : undefined);

/** Confirm the vault is unlocked, verify the capsule against the onchain hash, then decrypt locally. */
export function Message({ addresses, vaultId, envelope }: { addresses: Addresses; vaultId: bigint; envelope: Envelope }) {
  const [passphrase, setPassphrase] = useState("");
  const [verified, setVerified] = useState(false);
  const [content, setContent] = useState<Opened | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setVerified(false);
    try {
      const unlocked = await publicClient.readContract({
        address: addresses.safeSwitch,
        abi: safeSwitchAbi,
        functionName: "isUnlocked",
        args: [vaultId],
      });
      if (!unlocked) throw new Error("The vault is still locked.");
      const res = await fetch(`/api/capsules?id=${encodeURIComponent(envelope.capsuleId)}`);
      if (!res.ok) throw new Error("The encrypted message could not be found on this server.");
      const capsule = await res.text();
      if ((await sha256Hex(capsule)) !== envelope.contentHash) {
        throw new Error("Hash mismatch: this message was altered after it was sealed. Not opening it.");
      }
      setVerified(true);
      const plain = await openCapsule(capsule, passphrase).catch(() => {
        throw new Error("Wrong passphrase.");
      });
      setContent({ ...plain, urls: { audio: url(plain.audio), video: url(plain.video), document: url(plain.document) } });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3">
      <h3 className="font-serif text-2xl font-light text-ink">Personal message</h3>
      {verified && <Notice tone="ok">Hash verified onchain</Notice>}
      {!content && (
        <form onSubmit={open} className="flex flex-wrap gap-2">
          <input aria-label="Family passphrase" className="input" type="password" required placeholder="Family passphrase" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
          <button className="btn-primary" disabled={busy}>{busy ? "Verifying…" : "Open personal message"}</button>
        </form>
      )}
      {error && <Notice>{error}</Notice>}
      {content && (
        <div className="space-y-4">
          {content.letter && <p className="border border-neutral-200 bg-neutral-50 p-5 whitespace-pre-wrap text-ink">{content.letter}</p>}
          {content.urls.audio && <audio controls src={content.urls.audio} className="w-full" />}
          {content.urls.video && <video controls src={content.urls.video} className="w-full max-w-md border border-neutral-200" />}
          {content.document && content.urls.document && (
            <a className="btn-ghost" href={content.urls.document} download={content.document.name}>
              Download {content.document.name}
            </a>
          )}
        </div>
      )}
    </section>
  );
}
