import { NextRequest, NextResponse } from "next/server";
import { getAddresses } from "@/lib/server/deployment";
import { registryKey, type Registry } from "@/lib/server/notify";
import { readJson, writeJson } from "@/lib/server/store";

const isEmail = (s: unknown): s is string => typeof s === "string" && /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(s);

export async function GET(req: NextRequest) {
  const vaultId = req.nextUrl.searchParams.get("vaultId");
  const addresses = getAddresses();
  if (!addresses || !vaultId || !/^\d+$/.test(vaultId)) {
    return NextResponse.json({ ownerEmail: null, envelopes: {} });
  }
  const registry = readJson<Registry>("registry.json", {});
  const entry = registry[registryKey(addresses.safeSwitch, vaultId)] ?? { envelopes: {} };
  return NextResponse.json({ ownerEmail: entry.ownerEmail ?? null, envelopes: entry.envelopes ?? {} });
}

/** Contact emails stay offchain. First write wins, so a registered address can't be silently redirected. */
export async function POST(req: NextRequest) {
  const { vaultId, ownerEmail, envelopeIndex, email } = await req.json().catch(() => ({}));
  const addresses = getAddresses();
  if (!addresses || !/^\d+$/.test(String(vaultId))) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const registry = readJson<Registry>("registry.json", {});
  const entry = (registry[registryKey(addresses.safeSwitch, String(vaultId))] ??= { envelopes: {} });
  if (isEmail(ownerEmail)) entry.ownerEmail ??= ownerEmail;
  if (Number.isInteger(envelopeIndex) && isEmail(email)) entry.envelopes[envelopeIndex] ??= email;
  writeJson("registry.json", registry);
  return NextResponse.json({ ok: true });
}
