import { publicClient } from "../chain";
import { safeSwitchAbi } from "../contracts";
import { readVault } from "../data";
import { STATE, type Email } from "../types";
import { getAddresses } from "./deployment";
import { readJson, writeJson } from "./store";

export type Registry = Record<string, { ownerEmail?: string; envelopes: Record<string, string> }>;

export const registryKey = (contract: string, vaultId: string) => `${contract.toLowerCase()}:${vaultId}`;

export const readOutbox = () => readJson<Email[]>("outbox.json", []);

const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

async function deliver(email: Omit<Email, "at" | "delivery">) {
  if (readOutbox().some((e) => e.id === email.id)) return;

  let delivery: Email["delivery"] = "outbox-only";
  const key = process.env.RESEND_API_KEY;
  if (key) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.RESEND_FROM || "SafeSwitch <onboarding@resend.dev>",
          to: email.to,
          subject: email.subject,
          text: email.link ? `${email.body}\n\n${email.link}` : email.body,
        }),
        signal: AbortSignal.timeout(8000),
      });
      delivery = res.ok ? "sent" : "failed";
      if (!res.ok) console.error("Resend rejected email:", res.status, await res.text());
    } catch (e) {
      delivery = "failed";
      console.error("Resend unreachable:", e);
    }
  }
  writeJson("outbox.json", [...readOutbox(), { ...email, at: Date.now(), delivery }]);
}

/** Reads the chain for every registered vault and sends whatever is due. The chain is the only source of truth. */
async function run() {
  const addresses = getAddresses();
  if (!addresses) return;
  const registry = readJson<Registry>("registry.json", {});

  for (const [key, entry] of Object.entries(registry)) {
    const [contract, vaultId] = key.split(":");
    if (contract !== addresses.safeSwitch.toLowerCase()) continue;
    try {
      const id = BigInt(vaultId);
      const state = await publicClient.readContract({
        address: addresses.safeSwitch,
        abi: safeSwitchAbi,
        functionName: "getVaultState",
        args: [id],
      });
      if (state === STATE.ACTIVE || state === STATE.CANCELLED) continue;
      const { vault, envelopes } = await readVault(addresses, id);

      if (state === STATE.GRACE && entry.ownerEmail) {
        const cycle = `${key}:${vault.lastCheckIn}`;
        const unlockAt = Number(vault.lastCheckIn + vault.checkInInterval + vault.gracePeriod);
        const link = `${appUrl()}/`;
        await deliver({
          id: `${cycle}:warning`,
          to: entry.ownerEmail,
          kind: "warning",
          subject: "Grace Period Warning #1: are you okay?",
          body: `You missed your check-in for "${vault.name}". Check in before your envelopes unlock.`,
          link,
        });
        // Compare against chain time: the server clock can drift from block timestamps.
        const { timestamp } = await publicClient.getBlock();
        if (unlockAt - Number(timestamp) <= Number(vault.gracePeriod) / 2) {
          await deliver({
            id: `${cycle}:final`,
            to: entry.ownerEmail,
            kind: "final",
            subject: "Final Warning: envelopes unlocking soon",
            body: `"${vault.name}" unlocks at ${new Date(unlockAt * 1000).toUTCString()}. Check in now to keep it sealed.`,
            link,
          });
        }
      }

      if (state === STATE.UNLOCKED) {
        for (const [index, to] of Object.entries(entry.envelopes)) {
          const envelope = envelopes[Number(index)];
          if (!envelope || envelope.claimed) continue;
          await deliver({
            id: `${key}:release:${index}`,
            to,
            kind: "release",
            subject: `Your Sealed Envelope from ${vault.name} is ready`,
            body: `Dear ${envelope.label}, a sealed envelope was left for you. Open the link and connect the wallet ${envelope.beneficiary} to claim it.`,
            link: `${appUrl()}/claim/${vaultId}?env=${index}`,
          });
        }
      }
    } catch (e) {
      console.error(`Notification sweep failed for vault ${vaultId}:`, e instanceof Error ? e.message : e);
    }
  }
}

// Shared across route bundles so concurrent callers never double-send.
const shared = globalThis as unknown as { safeswitchSweep?: Promise<void> };

export function sweep() {
  shared.safeswitchSweep ??= run().finally(() => (shared.safeswitchSweep = undefined));
  return shared.safeswitchSweep;
}
