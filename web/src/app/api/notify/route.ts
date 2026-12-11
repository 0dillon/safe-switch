import { NextResponse } from "next/server";
import { readOutbox, sweep } from "@/lib/server/notify";

export const dynamic = "force-dynamic";

/** Live Email Outbox: every email the app has sent (or would have sent). */
export async function GET() {
  if (process.env.VERCEL) await sweep().catch(() => {});
  return NextResponse.json({ emails: readOutbox().reverse() });
}

/** Ask the server to check the chain now. Callers can't choose recipients or content. */
export async function POST() {
  await sweep();
  return NextResponse.json({ ok: true });
}
