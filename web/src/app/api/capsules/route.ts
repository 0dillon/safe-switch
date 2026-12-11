import { NextRequest, NextResponse } from "next/server";
import { sha256Hex } from "@/lib/crypto";
import { readJson, writeJson } from "@/lib/server/store";

const MAX_BYTES = 25 * 1024 * 1024;

/** Stores only ciphertext. Capsules are content-addressed, so they can't be overwritten. */
export async function POST(req: NextRequest) {
  const capsule = await req.text();
  if (capsule.length > MAX_BYTES) return NextResponse.json({ error: "Capsule too large (25 MB max)" }, { status: 413 });
  try {
    const c = JSON.parse(capsule);
    if (!c.salt || !c.iv || !c.data) throw new Error();
  } catch {
    return NextResponse.json({ error: "Not an encrypted capsule" }, { status: 400 });
  }
  const id = `cap_${(await sha256Hex(capsule)).slice(2)}`;
  writeJson("capsules.json", { ...readJson<Record<string, string>>("capsules.json", {}), [id]: capsule });
  return NextResponse.json({ id });
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const store = readJson<Record<string, string>>("capsules.json", {});
  if (!Object.hasOwn(store, id)) return NextResponse.json({ error: "Capsule not found" }, { status: 404 });
  return new NextResponse(store[id], { headers: { "Content-Type": "text/plain" } });
}
