import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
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

function resolveAttachment(): { filename: string; path: string } | null {
  const custom = path.join(process.cwd(), ".data", "demo.pdf");
  if (fs.existsSync(custom)) return { filename: "SafeSwitch-Legacy-Envelope.pdf", path: custom };
  const fallback = path.join(process.cwd(), "public", "safeswitch-demo-envelope.pdf");
  if (fs.existsSync(fallback)) return { filename: "SafeSwitch-Legacy-Envelope.pdf", path: fallback };
  return null;
}

async function deliver(email: Omit<Email, "at" | "delivery">, attachPdf = false) {
  if (readOutbox().some((e) => e.id === email.id)) return;

  let delivery: Email["delivery"] = "outbox-only";
  const textBody = email.link ? `${email.body}\n\nOpen envelope: ${email.link}` : email.body;

  // 1. Prefer Gmail / SMTP via Nodemailer (works with any recipient email, supports PDF attachments)
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, "");
  if (smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: Number(process.env.SMTP_PORT || 465),
        secure: Number(process.env.SMTP_PORT || 465) === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });
      const attachment = attachPdf ? resolveAttachment() : null;
      await transporter.sendMail({
        from: process.env.SMTP_FROM || `SafeSwitch <${smtpUser}>`,
        to: email.to,
        subject: email.subject,
        text: textBody,
        attachments: attachment ? [attachment] : [],
      });
      delivery = "sent";
    } catch (e) {
      delivery = "failed";
      console.error("SMTP delivery failed:", e);
    }
  } else if (process.env.RESEND_API_KEY) {
    // 2. Fallback to Resend API
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.RESEND_FROM || "SafeSwitch <onboarding@resend.dev>",
          to: email.to,
          subject: email.subject,
          text: textBody,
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
        const link = `${appUrl()}/app`;
        await deliver({
          id: `${cycle}:warning`,
          to: entry.ownerEmail,
          kind: "warning",
          subject: "SafeSwitch Grace Period Warning #1: Are you okay?",
          body: `You missed your check-in for "${vault.name}". Open your dashboard and check in before your Legacy Envelopes unlock.`,
          link,
        });
        const { timestamp } = await publicClient.getBlock();
        if (unlockAt - Number(timestamp) <= Number(vault.gracePeriod) / 2) {
          await deliver({
            id: `${cycle}:final`,
            to: entry.ownerEmail,
            kind: "final",
            subject: "SafeSwitch Final Warning: Envelopes unlocking soon",
            body: `"${vault.name}" unlocks at ${new Date(unlockAt * 1000).toUTCString()}. Check in now to keep everything sealed.`,
            link,
          });
        }
      }

      if (state === STATE.UNLOCKED) {
        for (const [index, to] of Object.entries(entry.envelopes)) {
          const envelope = envelopes[Number(index)];
          if (!envelope || envelope.claimed) continue;
          await deliver(
            {
              id: `${key}:release:${index}`,
              to,
              kind: "release",
              subject: `A Sealed Envelope from ${vault.name} just unlocked for you`,
              body: `Hi ${envelope.label},\n\nIf you're getting this email, I'm not dead yet — this is just a live SafeSwitch demo. But if I were dead, I would've really wanted you to have this (attached PDF + your onchain envelope from "${vault.name}").\n\nAssigned wallet: ${envelope.beneficiary}`,
              link: `${appUrl()}/claim/${vaultId}?env=${index}`,
            },
            true,
          );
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
