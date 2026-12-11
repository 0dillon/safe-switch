import { createPublicClient, http } from "viem";
import { baseSepolia, hardhat } from "viem/chains";

export const isLocalChain = process.env.NEXT_PUBLIC_CHAIN === "local";

/** Testnet only: Base Sepolia, or a throwaway local Hardhat node for development. */
export const chain = isLocalChain ? hardhat : baseSepolia;

export const publicClient = createPublicClient({ chain, transport: http(), pollingInterval: 1000 });

export const explorerTx = (hash: string) => (isLocalChain ? null : `https://sepolia.basescan.org/tx/${hash}`);
export const explorerAddress = (a: string) => (isLocalChain ? null : `https://sepolia.basescan.org/address/${a}`);
