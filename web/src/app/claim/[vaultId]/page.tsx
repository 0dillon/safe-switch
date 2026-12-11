import { ClaimPortal } from "@/components/ClaimPortal";
import { Stage } from "@/components/Stage";

export default async function ClaimPage({
  params,
  searchParams,
}: {
  params: Promise<{ vaultId: string }>;
  searchParams: Promise<{ env?: string }>;
}) {
  const { vaultId } = await params;
  const { env } = await searchParams;
  const valid = /^\d{1,9}$/.test(vaultId) && /^\d{1,2}$/.test(env ?? "0");
  if (!valid) return <Stage><p>This claim link is not valid.</p></Stage>;
  return (
    <Stage>
      <ClaimPortal vaultId={BigInt(vaultId)} index={Number(env ?? 0)} />
    </Stage>
  );
}
