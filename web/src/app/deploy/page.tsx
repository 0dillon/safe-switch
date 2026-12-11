"use client";

import { useState } from "react";
import type { Abi, Address, Hex } from "viem";
import { Stage } from "@/components/Stage";
import { Notice, short } from "@/components/ui";
import { chain, publicClient } from "@/lib/chain";
import { demoDeedAbi, demoDeedBytecode, safeSwitchAbi, safeSwitchBytecode } from "@/lib/contracts";
import { errorText, getWallet, useWallet } from "@/lib/wallet";

/** One-time setup: deploy both contracts from your own wallet, so no private key is ever written to disk. */
export default function Deploy() {
  const { account, connect, addresses, addressesLoaded, reloadAddresses } = useWallet();
  const [step, setStep] = useState<string | null>(null);
  const [bridgeMsg, setBridgeMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function bridgeSepoliaToBase() {
    if (!account) return;
    setError(null);
    setBridgeMsg(null);
    try {
      const eth = (window as unknown as { ethereum?: { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> } }).ethereum;
      if (!eth) throw new Error("Open this page in Chrome/Edge with MetaMask installed.");
      setStep("Switching MetaMask to Sepolia…");
      try {
        await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0xaa36a7" }] });
      } catch {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: "0xaa36a7",
            chainName: "Sepolia",
            nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
            rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
            blockExplorerUrls: ["https://sepolia.etherscan.io"],
          }],
        });
      }
      const currentChain = String(await eth.request({ method: "eth_chainId" })).toLowerCase();
      if (currentChain !== "0xaa36a7") {
        throw new Error(`MetaMask is still on chain ${currentChain} instead of Sepolia (0xaa36a7).`);
      }
      setStep("Confirm 0.025 ETH bridge in MetaMask…");
      const hash = await eth.request({
        method: "eth_sendTransaction",
        params: [{ from: account, to: "0x49f53e41452C74589E85cA1677426Ba426459e85", value: "0x58d15e17628000" }],
      });
      setBridgeMsg(`Bridge tx sent (${String(hash).slice(0, 10)}…)! Wait ~60–90 seconds for 0.025 ETH to land on Base Sepolia, then click Deploy below.`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setStep(null);
    }
  }

  async function deploy() {
    if (!account) return;
    setError(null);
    try {
      const wallet = await getWallet(account);
      const one = async (name: string, abi: Abi, bytecode: Hex): Promise<Address> => {
        setStep(`Deploying ${name}: confirm in your wallet…`);
        const hash = await wallet.deployContract({ abi, bytecode, args: [] });
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success" || !receipt.contractAddress) throw new Error(`${name} deployment failed`);
        return receipt.contractAddress;
      };
      const safeSwitch = await one("SafeSwitch", safeSwitchAbi, safeSwitchBytecode);
      const demoDeed = await one("DemoDeed", demoDeedAbi, demoDeedBytecode);
      const res = await fetch("/api/deployment", { method: "POST", body: JSON.stringify({ safeSwitch, demoDeed }) });
      if (!res.ok) throw new Error(`${(await res.json()).error}. SafeSwitch ${safeSwitch}, DemoDeed ${demoDeed}`);
      await reloadAddresses();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setStep(null);
    }
  }

  return (
    <Stage>
    <div className="card mx-auto max-w-lg space-y-4">
      <h1 className="text-3xl">Deploy contracts to {chain.name}</h1>
      {addresses ? (
        <Notice tone="ok">
          <div>Deployed ✓</div>
          <div className="font-mono text-xs">SafeSwitch: {addresses.safeSwitch}</div>
          <div className="font-mono text-xs">DemoDeed: {addresses.demoDeed}</div>
          <a className="underline" href="/app">
            Go to your dashboard →
          </a>
        </Notice>
      ) : (
        <>
          <p className="text-sm text-neutral-600">Two transactions, paid with test ETH from your wallet.</p>
          {!account ? (
            <button className="btn-primary w-full" onClick={connect}>
              Connect Wallet
            </button>
          ) : (
            <div className="space-y-3">
              <button className="w-full border border-amber-400 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50" disabled={!!step} onClick={bridgeSepoliaToBase}>
                Step 1: Bridge 0.025 Sepolia ETH → Base Sepolia
              </button>
              <button className="btn-primary w-full" disabled={!!step || !addressesLoaded} onClick={deploy}>
                {step ?? `Deploy from ${short(account)}`}
              </button>
            </div>
          )}
        </>
      )}
      {bridgeMsg && <Notice tone="ok">{bridgeMsg}</Notice>}
      {error && <Notice>{error}</Notice>}
    </div>
    </Stage>
  );
}
