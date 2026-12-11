"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createWalletClient, custom, getAddress, numberToHex, type Abi, type Address, type EIP1193Provider } from "viem";
import { chain, publicClient } from "./chain";
import type { Addresses } from "./types";

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

type WalletState = {
  account: Address | null;
  connect: () => Promise<void>;
  error: string | null;
  addresses: Addresses | null;
  addressesLoaded: boolean;
  reloadAddresses: () => Promise<void>;
};

const Ctx = createContext<WalletState | null>(null);

export function useWallet() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("WalletProvider missing");
  return ctx;
}

async function ensureChain() {
  const eth = window.ethereum;
  if (!eth) throw new Error("No wallet found. Install MetaMask.");
  const id = numberToHex(chain.id);
  if ((await eth.request({ method: "eth_chainId" })) === id) return;
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: id }] });
  } catch (e) {
    if ((e as { code?: number }).code !== 4902) throw e;
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: id,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: [...chain.rpcUrls.default.http],
          blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : undefined,
        },
      ],
    });
  }
}

export async function getWallet(account: Address) {
  await ensureChain();
  return createWalletClient({ account, chain, transport: custom(window.ethereum!) });
}

/** Human-readable reason from a viem / wallet error, preferring the contract's revert string. */
export function errorText(e: unknown): string {
  const err = e as { shortMessage?: string; message?: string; walk?: (fn: (x: unknown) => boolean) => unknown };
  const revert = err.walk?.((x) => typeof (x as { reason?: unknown }).reason === "string") as
    | { reason: string }
    | undefined;
  return revert?.reason ?? err.shortMessage ?? err.message ?? String(e);
}

type Call = { address: Address; abi: Abi; functionName: string; args?: readonly unknown[]; value?: bigint };

/** Simulate, send, wait. Retries the simulation because public RPCs can lag a block behind. */
export async function sendTx(account: Address, call: Call) {
  const wallet = await getWallet(account);
  let request;
  for (let attempt = 1; ; attempt++) {
    try {
      ({ request } = await publicClient.simulateContract({ ...call, account }));
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  const hash = await wallet.writeContract(request as Parameters<typeof wallet.writeContract>[0]);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("Transaction reverted");
  return receipt;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<Address | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<Addresses | null>(null);
  const [addressesLoaded, setLoaded] = useState(false);

  const reloadAddresses = useCallback(async () => {
    const res = await fetch("/api/deployment", { cache: "no-store" });
    setAddresses((await res.json()).addresses);
    setLoaded(true);
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    try {
      if (!window.ethereum) throw new Error("No wallet found. Install MetaMask.");
      const [first] = await window.ethereum.request({ method: "eth_requestAccounts" });
      await ensureChain();
      setAccount(getAddress(first));
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    reloadAddresses().catch((e) => setError(errorText(e)));
    const eth = window.ethereum;
    if (!eth) return;
    const onAccounts = (list: Address[]) => setAccount(list[0] ? getAddress(list[0]) : null);
    eth.request({ method: "eth_accounts" }).then(onAccounts).catch(() => {});
    eth.on?.("accountsChanged", onAccounts);
    return () => eth.removeListener?.("accountsChanged", onAccounts);
  }, [reloadAddresses]);

  return (
    <Ctx.Provider value={{ account, connect, error, addresses, addressesLoaded, reloadAddresses }}>
      {children}
    </Ctx.Provider>
  );
}
