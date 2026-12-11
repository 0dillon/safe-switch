import { publicClient } from "./chain";
import { demoDeedAbi, safeSwitchAbi } from "./contracts";
import type { Addresses, Deed, Envelope, Vault } from "./types";

export async function readVault(a: Addresses, vaultId: bigint) {
  const base = { address: a.safeSwitch, abi: safeSwitchAbi } as const;
  const [vault, count] = await Promise.all([
    publicClient.readContract({ ...base, functionName: "getVault", args: [vaultId] }),
    publicClient.readContract({ ...base, functionName: "getEnvelopeCount", args: [vaultId] }),
  ]);
  const envelopes = await Promise.all(
    Array.from({ length: Number(count) }, (_, i) =>
      publicClient.readContract({ ...base, functionName: "getEnvelope", args: [vaultId, BigInt(i)] }),
    ),
  );
  return { vault: vault as Vault, envelopes: envelopes as unknown as Envelope[] };
}

export async function readDeed(a: Addresses, tokenId: bigint): Promise<Deed> {
  const d = await publicClient.readContract({
    address: a.demoDeed,
    abi: demoDeedAbi,
    functionName: "getDeed",
    args: [tokenId],
  });
  return { tokenId, title: d.title, category: d.category, referenceId: d.referenceId };
}

export async function readOwnedDeeds(a: Addresses, owner: `0x${string}`): Promise<Deed[]> {
  const base = { address: a.demoDeed, abi: demoDeedAbi } as const;
  const n = await publicClient.readContract({ ...base, functionName: "balanceOf", args: [owner] });
  const ids = await Promise.all(
    Array.from({ length: Number(n) }, (_, i) =>
      publicClient.readContract({ ...base, functionName: "tokenOfOwnerByIndex", args: [owner, BigInt(i)] }),
    ),
  );
  return Promise.all(ids.map((id) => readDeed(a, id)));
}
