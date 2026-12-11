import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";
import { deploymentFile, getAddresses } from "@/lib/server/deployment";
import { writeJson } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ addresses: getAddresses() });
}

/** Used by /deploy. Only accepted while nothing is configured, so it can't repoint a live app. */
export async function POST(req: NextRequest) {
  if (getAddresses()) return NextResponse.json({ error: "Contracts already configured" }, { status: 409 });
  const { safeSwitch, demoDeed } = await req.json().catch(() => ({}));
  if (!isAddress(safeSwitch ?? "") || !isAddress(demoDeed ?? "")) {
    return NextResponse.json({ error: "Bad addresses" }, { status: 400 });
  }
  writeJson(deploymentFile(), { safeSwitch, demoDeed });
  return NextResponse.json({ ok: true });
}
