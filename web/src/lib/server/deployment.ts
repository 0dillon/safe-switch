import { isAddress } from "viem";
import { isLocalChain } from "../chain";
import { DEPLOYED } from "../contracts";
import type { Addresses } from "../types";
import { readJson } from "./store";

export const deploymentFile = () => (isLocalChain ? "deployment.local.json" : "deployment.json");

/** Precedence: env vars, then the /deploy page, then addresses written by the Hardhat deploy script. */
export function getAddresses(): Addresses | null {
  const saved = readJson<Partial<Addresses>>(deploymentFile(), {});
  const committed: { safeSwitch: string; demoDeed: string } = isLocalChain ? { safeSwitch: "", demoDeed: "" } : DEPLOYED;
  const safeSwitch = process.env.NEXT_PUBLIC_SAFESWITCH_ADDRESS || saved.safeSwitch || committed.safeSwitch;
  const demoDeed = process.env.NEXT_PUBLIC_DEMODEED_ADDRESS || saved.demoDeed || committed.demoDeed;
  return isAddress(safeSwitch) && isAddress(demoDeed) ? { safeSwitch, demoDeed } : null;
}
