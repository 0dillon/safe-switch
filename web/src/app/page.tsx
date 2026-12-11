"use client";

import { useCallback, useEffect, useState } from "react";
import { CommandCenter } from "@/components/CommandCenter";
import { CreateVault } from "@/components/CreateVault";
import { Landing } from "@/components/Landing";
import { Stage } from "@/components/Stage";
import { NeedsSetup } from "@/components/ui";
import { publicClient } from "@/lib/chain";
import { safeSwitchAbi } from "@/lib/contracts";
import { errorText, useWallet } from "@/lib/wallet";

export default function Dashboard() {
  const { account, addresses } = useWallet();
  const [vaults, setVaults] = useState<readonly bigint[]>([]);
  const [selected, setSelected] = useState<bigint | "new" | null>(null);

  const load = useCallback(async () => {
    if (!account || !addresses) return;
    const ids = await publicClient.readContract({
      address: addresses.safeSwitch,
      abi: safeSwitchAbi,
      functionName: "getOwnerVaults",
      args: [account],
    });
    setVaults(ids);
    setSelected((current) => current ?? ids.at(-1) ?? "new");
  }, [account, addresses]);

  useEffect(() => {
    setSelected(null);
    setVaults([]);
    load().catch((e) => console.error("Could not load vaults:", errorText(e)));
  }, [load]);

  if (!account) return <Landing />;

  return (
    <Stage>
      <div className="space-y-6">
        <NeedsSetup />
        {vaults.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {vaults.map((id) => (
              <button key={String(id)} className={selected === id ? "btn-white" : "btn-outline-white"} onClick={() => setSelected(id)}>
                Vault #{String(id)}
              </button>
            ))}
            <button className={selected === "new" ? "btn-white" : "btn-outline-white"} onClick={() => setSelected("new")}>
              + New vault
            </button>
          </div>
        )}
        {typeof selected === "bigint" ? (
          <CommandCenter key={`${account}-${selected}`} vaultId={selected} />
        ) : (
          <CreateVault
            onCreated={(id) => {
              setSelected(id);
              load().catch((e) => console.error(errorText(e)));
            }}
          />
        )}
      </div>
    </Stage>
  );
}
